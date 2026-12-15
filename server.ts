import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  enquiries,
  favorites,
  ownershipDocuments,
  properties,
  propertyReports,
  users,
} from './src/db/schema.ts';
import {
  consumeOtpChallenge,
  convertToAcres,
  createOtpChallenge,
  ensureMarketplaceSeeded,
  getPropertyDetail,
  listProperties,
  logActivity,
  upsertUserAccount,
} from './src/db/marketplace.ts';
import {
  hashOtpCode,
  optionalAuth,
  requireAuth,
  signOtpSessionToken,
  type AuthRequest,
} from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

async function getDbUserFromReq(req: AuthRequest) {
  if (!req.authUser) return null;
  const user = await upsertUserAccount({
    uid: req.authUser.uid,
    email: req.authUser.email,
    phone: req.authUser.phone,
    fullName: req.authUser.name,
  });
  return user;
}

const requireAdmin = async (req: AuthRequest, res: Response, next: () => void) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser || dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    res.status(500).json({ error: 'Unable to verify administrator access.' });
  }
};

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'LandHub API' });
});

// ---- Authentication & User Accounts ----
app.post('/api/auth/otp/request', async (req, res) => {
  try {
    const channel = req.body?.channel === 'phone' ? 'phone' : 'email';
    const rawIdentifier = String(req.body?.identifier ?? '').trim();

    if (!rawIdentifier || rawIdentifier.length < 5) {
      res.status(400).json({
        error:
          channel === 'phone'
            ? 'Please enter a valid 10-digit Indian mobile number.'
            : 'Please enter a valid email address.',
      });
      return;
    }

    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier)) {
      res.status(400).json({ error: 'Invalid email address format.' });
      return;
    }

    const normalizedIdentifier =
      channel === 'phone'
        ? rawIdentifier.replace(/[^\d+]/g, '')
        : rawIdentifier.toLowerCase();

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashOtpCode(normalizedIdentifier, code);

    await createOtpChallenge({
      identifier: normalizedIdentifier,
      channel,
      codeHash,
    });

    res.json({
      ok: true,
      channel,
      identifier: normalizedIdentifier,
      // Returned in preview mode when no external SMS/SMTP gateway is configured
      previewOtp: code,
      message: `A 6-digit OTP was generated for ${normalizedIdentifier}.`,
    });
  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ error: 'Unable to generate verification code.' });
  }
});

app.post('/api/auth/otp/verify', async (req, res) => {
  try {
    const channel = req.body?.channel === 'phone' ? 'phone' : 'email';
    const rawIdentifier = String(req.body?.identifier ?? '').trim();
    const code = String(req.body?.code ?? '').trim();
    const fullName = String(req.body?.fullName ?? '').trim();
    const requestedRole = req.body?.role === 'seller' ? 'seller' : 'buyer';

    const normalizedIdentifier =
      channel === 'phone'
        ? rawIdentifier.replace(/[^\d+]/g, '')
        : rawIdentifier.toLowerCase();

    if (!normalizedIdentifier || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid identifier and 6-digit OTP.' });
      return;
    }

    const codeHash = hashOtpCode(normalizedIdentifier, code);
    const verified = await consumeOtpChallenge({
      identifier: normalizedIdentifier,
      channel,
      codeHash,
    });

    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired OTP code.' });
      return;
    }

    const uidSlug = crypto
      .createHash('sha256')
      .update(`${channel}:${normalizedIdentifier}`)
      .digest('hex')
      .slice(0, 24);
    const uid = `otp_${channel}_${uidSlug}`;

    const user = await upsertUserAccount({
      uid,
      email: channel === 'email' ? normalizedIdentifier : '',
      phone: channel === 'phone' ? normalizedIdentifier : '',
      fullName:
        fullName ||
        (channel === 'email' ? normalizedIdentifier.split('@')[0] : `Member ${normalizedIdentifier.slice(-4)}`),
      role: requestedRole,
    });

    if (user.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended by administration.' });
      return;
    }

    const token = signOtpSessionToken({
      uid: user.uid,
      email: user.email,
      phone: user.phone,
      name: user.fullName,
    });

    res.json({ token, user });
  } catch (error) {
    console.error('OTP verify error:', error);
    res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getDbUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }
    res.json({ user });
  } catch (error) {
    console.error('Auth me error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const fullName = String(req.body?.fullName ?? dbUser.fullName).trim();
    const phone = String(req.body?.phone ?? dbUser.phone).trim();
    const city = String(req.body?.city ?? dbUser.city).trim();
    const requestedRole = req.body?.role;
    const nextRole =
      dbUser.role === 'admin'
        ? 'admin'
        : requestedRole === 'seller' || requestedRole === 'buyer'
          ? requestedRole
          : dbUser.role;

    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName || dbUser.fullName,
        phone,
        city,
        role: nextRole,
      })
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({ user: updated });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// ---- Server-Side Reverse Geocoding Proxy (avoids CORS & protects REST calls) ----
app.get('/api/geocode/reverse', async (req, res) => {
  const lat = Number(req.query['lat']);
  const lng = Number(req.query['lng']);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Valid lat and lng required.' });
    return;
  }

  const mapsKey =
    process.env['GOOGLE_MAPS_API_KEY'] || process.env['VITE_GOOGLE_MAPS_API_KEY'];
  if (!mapsKey) {
    res.json({ available: false });
    return;
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('latlng', `${lat},${lng}`);
    url.searchParams.set('key', mapsKey);

    const geoRes = await fetch(url.toString());
    if (!geoRes.ok) {
      res.json({ available: false });
      return;
    }
    const payload = (await geoRes.json()) as {
      status?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: Array<{ long_name: string; types: string[] }>;
      }>;
    };

    const first = payload.results?.[0];
    if (!first) {
      res.json({ available: false });
      return;
    }

    const comps = first.address_components ?? [];
    const pick = (type: string) =>
      comps.find((c) => c.types.includes(type))?.long_name ?? '';

    res.json({
      available: true,
      formattedAddress: first.formatted_address ?? '',
      state: pick('administrative_area_level_1'),
      district: pick('administrative_area_level_2') || pick('administrative_area_level_3'),
      city: pick('locality') || pick('administrative_area_level_3'),
      village: pick('sublocality_level_1') || pick('sublocality'),
    });
  } catch (err) {
    console.error('Reverse geocoding proxy error:', err);
    res.json({ available: false });
  }
});

// ---- Public Properties & Search ----
app.get('/api/properties', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = req.authUser ? await getDbUserFromReq(req) : null;
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : undefined;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : undefined;
    const minArea = req.query['minArea'] ? Number(req.query['minArea']) : undefined;
    const maxArea = req.query['maxArea'] ? Number(req.query['maxArea']) : undefined;

    const items = await listProperties(
      {
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
        state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
        minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
        maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
        minArea: Number.isFinite(minArea) ? minArea : undefined,
        maxArea: Number.isFinite(maxArea) ? maxArea : undefined,
        verification:
          typeof req.query['verification'] === 'string'
            ? req.query['verification']
            : undefined,
        sort: typeof req.query['sort'] === 'string' ? req.query['sort'] : undefined,
        featuredOnly: req.query['featured'] === 'true',
      },
      viewer?.id,
    );

    res.json({ properties: items });
  } catch (error) {
    console.error('GET /api/properties error:', error);
    res.status(500).json({ error: 'Failed to load property listings.' });
  }
});

app.get('/api/properties/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid property ID.' });
      return;
    }

    const viewer = req.authUser ? await getDbUserFromReq(req) : null;
    const detail = await getPropertyDetail(id, viewer);
    if (!detail) {
      res.status(404).json({ error: 'Property listing not found.' });
      return;
    }

    res.json({ property: detail });
  } catch (error) {
    console.error('GET /api/properties/:id error:', error);
    res.status(500).json({ error: 'Failed to load property details.' });
  }
});

// ---- Seller Property Creation & Management ----
app.post('/api/properties', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    if (dbUser.isSuspended) {
      res.status(403).json({ error: 'Suspended accounts cannot publish listings.' });
      return;
    }

    // Upgrade buyer to seller automatically when publishing land
    if (dbUser.role === 'buyer') {
      await db
        .update(users)
        .set({ role: 'seller' })
        .where(eq(users.id, dbUser.id));
    }

    const body = req.body ?? {};
    const title = String(body.title ?? '').trim();
    const description = String(body.description ?? '').trim();
    const category = String(body.category ?? 'Agricultural').trim();
    const state = String(body.state ?? '').trim();
    const district = String(body.district ?? '').trim();
    const city = String(body.city ?? '').trim();
    const village = String(body.village ?? '').trim();
    const address = String(body.address ?? '').trim();
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const areaValue = Number(body.areaValue);
    const areaUnit = ['Acres', 'Bigha', 'Sq. Yards'].includes(body.areaUnit)
      ? body.areaUnit
      : 'Acres';
    const expectedPriceInr = Number(body.expectedPriceInr);

    if (
      !title ||
      !description ||
      !state ||
      !district ||
      !city ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(areaValue) ||
      areaValue <= 0 ||
      !Number.isFinite(expectedPriceInr) ||
      expectedPriceInr <= 0
    ) {
      res.status(400).json({
        error: 'Please complete all required land details, location pin, area, and price.',
      });
      return;
    }

    const areaAcresNormalized = convertToAcres(areaValue, areaUnit);
    const computedPricePerAcre =
      Number(body.pricePerAcreInr) > 0
        ? Number(body.pricePerAcreInr)
        : Math.round(expectedPriceInr / Math.max(areaAcresNormalized, 0.01));

    const images = Array.isArray(body.images)
      ? body.images.filter((x: unknown) => typeof x === 'string' && x.length > 0).slice(0, 8)
      : [];
    const videos = Array.isArray(body.videos)
      ? body.videos.filter((x: unknown) => typeof x === 'string' && x.length > 0).slice(0, 2)
      : [];

    const docsInput = Array.isArray(body.documents)
      ? body.documents.filter(
          (d: unknown) =>
            typeof d === 'object' &&
            d !== null &&
            typeof (d as { fileName?: unknown }).fileName === 'string' &&
            typeof (d as { fileDataBase64?: unknown }).fileDataBase64 === 'string',
        )
      : [];

    // Enforce honest verification: never mark verified automatically on upload!
    const verificationStatus = docsInput.length > 0 ? 'documents_submitted' : 'unverified';
    const verificationNote =
      docsInput.length > 0
        ? 'Ownership documents submitted by seller; awaiting legal and admin verification.'
        : 'Unverified listing: Seller has not uploaded ownership documents for review.';

    const [created] = await db
      .insert(properties)
      .values({
        sellerId: dbUser.id,
        title,
        description,
        category,
        state,
        district,
        city,
        village,
        address: address || `${village ? village + ', ' : ''}${city}, ${district}, ${state}`,
        lat,
        lng,
        areaValue,
        areaUnit,
        areaAcresNormalized,
        expectedPriceInr,
        pricePerAcreInr: computedPricePerAcre,
        roadConnectivity: String(body.roadConnectivity ?? 'Village / Panchayat Approach Road').trim(),
        waterAvailability: String(body.waterAvailability ?? 'Borewell / Natural Water Table').trim(),
        electricityAvailability: String(body.electricityAvailability ?? 'Grid Supply Nearby').trim(),
        usageDetails: String(body.usageDetails ?? 'Suitable for stated land category').trim(),
        imagesJson: JSON.stringify(
          images.length > 0 ? images : ['/src/assets/images/hero_indian_farmland_1797334052966.jpg'],
        ),
        videosJson: JSON.stringify(videos),
        contactName: String(body.contactName ?? dbUser.fullName).trim(),
        contactPhone: String(body.contactPhone ?? dbUser.phone).trim(),
        contactEmail: String(body.contactEmail ?? dbUser.email).trim(),
        contactWhatsapp: String(body.contactWhatsapp ?? body.contactPhone ?? dbUser.phone)
          .replace(/[^\d]/g, ''),
        listingStatus: 'pending_review',
        verificationStatus,
        verificationNote,
        featured: false,
      })
      .returning();

    for (const d of docsInput.slice(0, 5)) {
      const doc = d as {
        documentType?: string;
        fileName: string;
        mimeType?: string;
        fileDataBase64: string;
      };
      await db.insert(ownershipDocuments).values({
        propertyId: created.id,
        sellerId: dbUser.id,
        documentType: String(doc.documentType ?? 'Sale Deed / Title Deed'),
        fileName: doc.fileName,
        mimeType: String(doc.mimeType ?? 'application/octet-stream'),
        fileDataBase64: doc.fileDataBase64,
        reviewStatus: 'pending',
        reviewRemarks: '',
      });
    }

    await logActivity({
      actorUid: dbUser.uid,
      actorName: dbUser.fullName,
      action: 'listing_submitted',
      targetType: 'property',
      targetId: created.id,
      summary: `Seller "${dbUser.fullName}" published "${created.title}" (${created.city}, ${created.state}) for moderation.`,
    });

    res.status(201).json({ property: created });
  } catch (error) {
    console.error('POST /api/properties error:', error);
    res.status(500).json({ error: 'Unable to publish property listing.' });
  }
});

app.get('/api/seller/listings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const rows = await db
      .select()
      .from(properties)
      .where(eq(properties.sellerId, dbUser.id))
      .orderBy(desc(properties.createdAt));

    const docs = await db
      .select({
        id: ownershipDocuments.id,
        propertyId: ownershipDocuments.propertyId,
        documentType: ownershipDocuments.documentType,
        fileName: ownershipDocuments.fileName,
        reviewStatus: ownershipDocuments.reviewStatus,
        reviewRemarks: ownershipDocuments.reviewRemarks,
        createdAt: ownershipDocuments.createdAt,
      })
      .from(ownershipDocuments)
      .where(eq(ownershipDocuments.sellerId, dbUser.id));

    res.json({
      listings: rows.map((r) => ({
        ...r,
        images: JSON.parse(r.imagesJson || '[]'),
        videos: JSON.parse(r.videosJson || '[]'),
        documents: docs.filter((d) => d.propertyId === r.id),
      })),
    });
  } catch (error) {
    console.error('GET /api/seller/listings error:', error);
    res.status(500).json({ error: 'Failed to load seller listings.' });
  }
});

app.delete('/api/properties/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const id = Number(req.params['id']);
    const existing = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
    const prop = existing[0];
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    if (prop.sellerId !== dbUser.id && dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Only the seller or admin can delete this listing.' });
      return;
    }

    await db.delete(properties).where(eq(properties.id, id));
    await logActivity({
      actorUid: dbUser.uid,
      actorName: dbUser.fullName,
      action: 'listing_deleted',
      targetType: 'property',
      targetId: id,
      summary: `Listing "${prop.title}" was deleted by ${dbUser.fullName}.`,
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/properties/:id error:', error);
    res.status(500).json({ error: 'Unable to delete property.' });
  }
});

// ---- Protected Ownership Documents ----
app.post('/api/properties/:id/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const propertyId = Number(req.params['id']);
    const existing = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);

    const prop = existing[0];
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    if (prop.sellerId !== dbUser.id && dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const documentType = String(req.body?.documentType ?? 'Sale Deed / Title Deed').trim();
    const fileName = String(req.body?.fileName ?? '').trim();
    const mimeType = String(req.body?.mimeType ?? 'application/octet-stream').trim();
    const fileDataBase64 = String(req.body?.fileDataBase64 ?? '').trim();

    if (!fileName || !fileDataBase64) {
      res.status(400).json({ error: 'Document file is required.' });
      return;
    }

    const [doc] = await db
      .insert(ownershipDocuments)
      .values({
        propertyId,
        sellerId: prop.sellerId,
        documentType,
        fileName,
        mimeType,
        fileDataBase64,
        reviewStatus: 'pending',
        reviewRemarks: '',
      })
      .returning({
        id: ownershipDocuments.id,
        propertyId: ownershipDocuments.propertyId,
        documentType: ownershipDocuments.documentType,
        fileName: ownershipDocuments.fileName,
        reviewStatus: ownershipDocuments.reviewStatus,
        createdAt: ownershipDocuments.createdAt,
      });

    if (prop.verificationStatus === 'unverified') {
      await db
        .update(properties)
        .set({
          verificationStatus: 'documents_submitted',
          verificationNote: 'Ownership documents submitted; awaiting review.',
        })
        .where(eq(properties.id, propertyId));
    }

    res.status(201).json({ document: doc });
  } catch (error) {
    console.error('Upload document error:', error);
    res.status(500).json({ error: 'Failed to upload ownership document.' });
  }
});

app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const id = Number(req.params['id']);
    const rows = await db
      .select()
      .from(ownershipDocuments)
      .where(eq(ownershipDocuments.id, id))
      .limit(1);

    const doc = rows[0];
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (doc.sellerId !== dbUser.id && dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Protected document: access restricted to owner and admin.' });
      return;
    }

    res.json({ document: doc });
  } catch (error) {
    console.error('GET /api/documents/:id error:', error);
    res.status(500).json({ error: 'Unable to retrieve document.' });
  }
});

// ---- Favourites ----
app.get('/api/favorites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const rows = await db
      .select({
        property: properties,
        sellerName: users.fullName,
      })
      .from(favorites)
      .innerJoin(properties, eq(favorites.propertyId, properties.id))
      .innerJoin(users, eq(properties.sellerId, users.id))
      .where(eq(favorites.userId, dbUser.id))
      .orderBy(desc(favorites.createdAt));

    res.json({
      favorites: rows.map((r) => ({
        ...r.property,
        images: JSON.parse(r.property.imagesJson || '[]'),
        videos: JSON.parse(r.property.videosJson || '[]'),
        seller: { id: r.property.sellerId, fullName: r.sellerName },
        isFavorite: true,
      })),
    });
  } catch (error) {
    console.error('GET /api/favorites error:', error);
    res.status(500).json({ error: 'Unable to fetch saved properties.' });
  }
});

app.post('/api/favorites/:propertyId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const propertyId = Number(req.params['propertyId']);
    const existing = await db
      .select()
      .from(favorites)
      .where(
        and(eq(favorites.userId, dbUser.id), eq(favorites.propertyId, propertyId)),
      )
      .limit(1);

    if (existing[0]) {
      await db.delete(favorites).where(eq(favorites.id, existing[0].id));
      res.json({ isFavorite: false });
      return;
    }

    await db.insert(favorites).values({ userId: dbUser.id, propertyId });
    res.json({ isFavorite: true });
  } catch (error) {
    console.error('POST /api/favorites error:', error);
    res.status(500).json({ error: 'Failed to update saved properties.' });
  }
});

// ---- Enquiries ----
app.post('/api/enquiries', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = req.authUser ? await getDbUserFromReq(req) : null;
    const propertyId = Number(req.body?.propertyId);
    const buyerName = String(req.body?.buyerName ?? viewer?.fullName ?? '').trim();
    const buyerPhone = String(req.body?.buyerPhone ?? viewer?.phone ?? '').trim();
    const buyerEmail = String(req.body?.buyerEmail ?? viewer?.email ?? '').trim();
    const message = String(req.body?.message ?? '').trim();

    if (!Number.isInteger(propertyId) || !buyerName || !buyerPhone || !buyerEmail || !message) {
      res.status(400).json({ error: 'Please provide your name, phone, email, and message.' });
      return;
    }

    const propRows = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);
    const prop = propRows[0];
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const [created] = await db
      .insert(enquiries)
      .values({
        propertyId,
        buyerId: viewer?.id ?? null,
        sellerId: prop.sellerId,
        buyerName,
        buyerPhone,
        buyerEmail,
        message,
        status: 'new',
      })
      .returning();

    await logActivity({
      actorUid: viewer?.uid ?? '',
      actorName: buyerName,
      action: 'enquiry_sent',
      targetType: 'enquiry',
      targetId: created.id,
      summary: `Enquiry from ${buyerName} for "${prop.title}".`,
    });

    res.status(201).json({ enquiry: created });
  } catch (error) {
    console.error('POST /api/enquiries error:', error);
    res.status(500).json({ error: 'Failed to submit enquiry.' });
  }
});

app.get('/api/enquiries/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const sent = await db
      .select({
        enquiry: enquiries,
        propertyTitle: properties.title,
        propertyCity: properties.city,
        propertyState: properties.state,
      })
      .from(enquiries)
      .innerJoin(properties, eq(enquiries.propertyId, properties.id))
      .where(eq(enquiries.buyerId, dbUser.id))
      .orderBy(desc(enquiries.createdAt));

    const received = await db
      .select({
        enquiry: enquiries,
        propertyTitle: properties.title,
        propertyCity: properties.city,
        propertyState: properties.state,
      })
      .from(enquiries)
      .innerJoin(properties, eq(enquiries.propertyId, properties.id))
      .where(eq(enquiries.sellerId, dbUser.id))
      .orderBy(desc(enquiries.createdAt));

    res.json({
      sent: sent.map((r) => ({
        ...r.enquiry,
        propertyTitle: r.propertyTitle,
        propertyLocation: `${r.propertyCity}, ${r.propertyState}`,
      })),
      received: received.map((r) => ({
        ...r.enquiry,
        propertyTitle: r.propertyTitle,
        propertyLocation: `${r.propertyCity}, ${r.propertyState}`,
      })),
    });
  } catch (error) {
    console.error('GET /api/enquiries/mine error:', error);
    res.status(500).json({ error: 'Failed to load enquiries.' });
  }
});

app.patch('/api/enquiries/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getDbUserFromReq(req);
    if (!dbUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const id = Number(req.params['id']);
    const status = String(req.body?.status ?? '');
    if (!['new', 'contacted', 'site_visit_scheduled', 'closed'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const existing = await db.select().from(enquiries).where(eq(enquiries.id, id)).limit(1);
    const enq = existing[0];
    if (!enq) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    if (enq.sellerId !== dbUser.id && dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const [updated] = await db
      .update(enquiries)
      .set({ status })
      .where(eq(enquiries.id, id))
      .returning();

    res.json({ enquiry: updated });
  } catch (error) {
    console.error('PATCH /api/enquiries/:id error:', error);
    res.status(500).json({ error: 'Failed to update enquiry status.' });
  }
});

// ---- Property Reporting ----
app.post('/api/reports', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = req.authUser ? await getDbUserFromReq(req) : null;
    const propertyId = Number(req.body?.propertyId);
    const reporterEmail = String(req.body?.reporterEmail ?? viewer?.email ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();
    const details = String(req.body?.details ?? '').trim();

    if (!Number.isInteger(propertyId) || !reporterEmail || !reason || !details) {
      res.status(400).json({ error: 'Please specify email, reason, and report details.' });
      return;
    }

    const [report] = await db
      .insert(propertyReports)
      .values({
        propertyId,
        reporterId: viewer?.id ?? null,
        reporterEmail,
        reason,
        details,
        status: 'open',
      })
      .returning();

    await logActivity({
      actorUid: viewer?.uid ?? '',
      actorName: reporterEmail,
      action: 'property_reported',
      targetType: 'report',
      targetId: report.id,
      summary: `Property #${propertyId} reported for "${reason}".`,
    });

    res.status(201).json({ report });
  } catch (error) {
    console.error('POST /api/reports error:', error);
    res.status(500).json({ error: 'Failed to submit listing report.' });
  }
});

// ---- Admin Moderation & Governance Console ----
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureMarketplaceSeeded();

    const allProperties = await db
      .select({
        property: properties,
        sellerName: users.fullName,
        sellerEmail: users.email,
      })
      .from(properties)
      .innerJoin(users, eq(properties.sellerId, users.id))
      .orderBy(desc(properties.createdAt));

    const allDocs = await db
      .select({
        id: ownershipDocuments.id,
        propertyId: ownershipDocuments.propertyId,
        sellerId: ownershipDocuments.sellerId,
        documentType: ownershipDocuments.documentType,
        fileName: ownershipDocuments.fileName,
        mimeType: ownershipDocuments.mimeType,
        reviewStatus: ownershipDocuments.reviewStatus,
        reviewRemarks: ownershipDocuments.reviewRemarks,
        createdAt: ownershipDocuments.createdAt,
      })
      .from(ownershipDocuments)
      .orderBy(desc(ownershipDocuments.createdAt));

    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));

    const allEnquiries = await db
      .select({
        enquiry: enquiries,
        propertyTitle: properties.title,
      })
      .from(enquiries)
      .innerJoin(properties, eq(enquiries.propertyId, properties.id))
      .orderBy(desc(enquiries.createdAt));

    const allReports = await db
      .select({
        report: propertyReports,
        propertyTitle: properties.title,
      })
      .from(propertyReports)
      .innerJoin(properties, eq(propertyReports.propertyId, properties.id))
      .orderBy(desc(propertyReports.createdAt));

    const logs = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(40);

    res.json({
      properties: allProperties.map((r) => ({
        ...r.property,
        images: JSON.parse(r.property.imagesJson || '[]'),
        sellerName: r.sellerName,
        sellerEmail: r.sellerEmail,
        documents: allDocs.filter((d) => d.propertyId === r.property.id),
      })),
      documents: allDocs,
      users: allUsers,
      enquiries: allEnquiries.map((r) => ({
        ...r.enquiry,
        propertyTitle: r.propertyTitle,
      })),
      reports: allReports.map((r) => ({
        ...r.report,
        propertyTitle: r.propertyTitle,
      })),
      activityLogs: logs,
    });
  } catch (error) {
    console.error('GET /api/admin/overview error:', error);
    res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

app.patch(
  '/api/admin/properties/:id/moderate',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const dbUser = await getDbUserFromReq(req);
      const id = Number(req.params['id']);
      const listingStatus = req.body?.listingStatus;
      const featured = req.body?.featured;
      const verificationNote = req.body?.verificationNote;

      const existing = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }

      const updates: Partial<typeof properties.$inferInsert> = { updatedAt: new Date() };
      if (['pending_review', 'approved', 'rejected', 'removed'].includes(listingStatus)) {
        updates.listingStatus = listingStatus;
      }
      if (typeof featured === 'boolean') {
        updates.featured = featured;
      }
      if (typeof verificationNote === 'string') {
        updates.verificationNote = verificationNote.trim();
      }

      const [updated] = await db
        .update(properties)
        .set(updates)
        .where(eq(properties.id, id))
        .returning();

      await logActivity({
        actorUid: dbUser?.uid ?? '',
        actorName: dbUser?.fullName ?? 'Admin',
        action: 'listing_moderated',
        targetType: 'property',
        targetId: id,
        summary: `Listing "${updated.title}" updated to status "${updated.listingStatus}".`,
      });

      res.json({ property: updated });
    } catch (error) {
      console.error('Admin moderate error:', error);
      res.status(500).json({ error: 'Failed to moderate listing.' });
    }
  },
);

app.patch(
  '/api/admin/documents/:id/review',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const dbUser = await getDbUserFromReq(req);
      const docId = Number(req.params['id']);
      const reviewStatus = req.body?.reviewStatus;
      const reviewRemarks = String(req.body?.reviewRemarks ?? '').trim();

      if (!['pending', 'verified', 'rejected'].includes(reviewStatus)) {
        res.status(400).json({ error: 'Invalid review status.' });
        return;
      }

      const [updatedDoc] = await db
        .update(ownershipDocuments)
        .set({ reviewStatus, reviewRemarks })
        .where(eq(ownershipDocuments.id, docId))
        .returning();

      if (!updatedDoc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      // Synchronize parent property verificationStatus strictly from actual document review
      const propDocs = await db
        .select()
        .from(ownershipDocuments)
        .where(eq(ownershipDocuments.propertyId, updatedDoc.propertyId));

      const hasVerified = propDocs.some((d) => d.reviewStatus === 'verified');
      const hasPending = propDocs.some((d) => d.reviewStatus === 'pending');

      const nextVerificationStatus = hasVerified
        ? 'verified'
        : hasPending
          ? 'documents_submitted'
          : 'unverified';

      const nextNote = hasVerified
        ? reviewRemarks || 'Ownership document checked by LandHub verification team.'
        : hasPending
          ? 'Document review in progress.'
          : reviewRemarks || 'Uploaded document could not be verified; listing marked unverified.';

      await db
        .update(properties)
        .set({
          verificationStatus: nextVerificationStatus,
          verificationNote: nextNote,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, updatedDoc.propertyId));

      await logActivity({
        actorUid: dbUser?.uid ?? '',
        actorName: dbUser?.fullName ?? 'Admin',
        action: 'document_reviewed',
        targetType: 'document',
        targetId: docId,
        summary: `Ownership document "${updatedDoc.fileName}" marked ${reviewStatus}.`,
      });

      res.json({ document: updatedDoc, verificationStatus: nextVerificationStatus });
    } catch (error) {
      console.error('Admin review document error:', error);
      res.status(500).json({ error: 'Failed to update document verification.' });
    }
  },
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const dbUser = await getDbUserFromReq(req);
      const id = Number(req.params['id']);
      const updates: Partial<typeof users.$inferInsert> = {};

      if (typeof req.body?.verifiedAccount === 'boolean') {
        updates.verifiedAccount = req.body.verifiedAccount;
      }
      if (typeof req.body?.isSuspended === 'boolean') {
        updates.isSuspended = req.body.isSuspended;
      }

      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await logActivity({
        actorUid: dbUser?.uid ?? '',
        actorName: dbUser?.fullName ?? 'Admin',
        action: 'user_updated',
        targetType: 'user',
        targetId: id,
        summary: `User "${updated.fullName}" updated (suspended=${updated.isSuspended}, verified=${updated.verifiedAccount}).`,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Admin update user error:', error);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  },
);

app.patch(
  '/api/admin/reports/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const dbUser = await getDbUserFromReq(req);
      const id = Number(req.params['id']);
      const status = String(req.body?.status ?? '');
      const removeListing = req.body?.removeListing === true;

      if (!['open', 'investigating', 'resolved', 'dismissed'].includes(status)) {
        res.status(400).json({ error: 'Invalid report status.' });
        return;
      }

      const [updated] = await db
        .update(propertyReports)
        .set({ status })
        .where(eq(propertyReports.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }

      if (removeListing) {
        await db
          .update(properties)
          .set({ listingStatus: 'removed', updatedAt: new Date() })
          .where(eq(properties.id, updated.propertyId));
      }

      await logActivity({
        actorUid: dbUser?.uid ?? '',
        actorName: dbUser?.fullName ?? 'Admin',
        action: 'report_updated',
        targetType: 'report',
        targetId: id,
        summary: `Report #${id} marked ${status}${removeListing ? ' and listing removed' : ''}.`,
      });

      res.json({ report: updated });
    } catch (error) {
      console.error('Admin report update error:', error);
      res.status(500).json({ error: 'Failed to update report.' });
    }
  },
);

// ---- Vite / Static Frontend Serving ----
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('LandHub server running on http://0.0.0.0:3000');
  });
}

startServer().catch((err) => {
  console.error('Failed to start LandHub server:', err);
  process.exit(1);
});
