import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  enquiries,
  favorites,
  otpChallenges,
  ownershipDocuments,
  properties,
  propertyReports,
  users,
} from './schema.ts';

const ADMIN_EMAIL = 'armansingh21234@gmail.com';

export function convertToAcres(areaValue: number, areaUnit: string): number {
  if (!Number.isFinite(areaValue) || areaValue <= 0) return 0;
  switch (areaUnit) {
    case 'Bigha':
      return Number((areaValue * 0.619).toFixed(3));
    case 'Sq. Yards':
      return Number((areaValue / 4840).toFixed(4));
    case 'Acres':
    default:
      return Number(areaValue.toFixed(3));
  }
}

export async function logActivity(params: {
  actorUid?: string;
  actorName?: string;
  action: string;
  targetType: string;
  targetId?: number | null;
  summary: string;
}) {
  try {
    await db.insert(activityLogs).values({
      actorUid: params.actorUid ?? '',
      actorName: params.actorName ?? 'System',
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      summary: params.summary,
    });
  } catch (err) {
    console.error('Failed to record activity log:', err);
  }
}

export async function upsertUserAccount(input: {
  uid: string;
  email?: string;
  phone?: string;
  fullName?: string;
  role?: 'buyer' | 'seller';
}) {
  try {
    const normalizedEmail = (input.email ?? '').trim().toLowerCase();
    const isAdminEmail = normalizedEmail === ADMIN_EMAIL;

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, input.uid))
      .limit(1);

    if (existing[0]) {
      const current = existing[0];
      const nextRole = isAdminEmail ? 'admin' : current.role;
      const [updated] = await db
        .update(users)
        .set({
          email: normalizedEmail || current.email,
          phone: input.phone?.trim() || current.phone,
          fullName: input.fullName?.trim() || current.fullName,
          role: nextRole,
          verifiedAccount: isAdminEmail ? true : current.verifiedAccount,
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated;
    }

    const assignedRole = isAdminEmail
      ? 'admin'
      : input.role === 'seller'
        ? 'seller'
        : 'buyer';

    const [created] = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: normalizedEmail,
        phone: input.phone?.trim() ?? '',
        fullName: input.fullName?.trim() || (normalizedEmail ? normalizedEmail.split('@')[0] : 'LandHub Member'),
        role: assignedRole,
        verifiedAccount: isAdminEmail,
      })
      .returning();

    await logActivity({
      actorUid: created.uid,
      actorName: created.fullName,
      action: 'user_registered',
      targetType: 'user',
      targetId: created.id,
      summary: `New ${created.role} account created (${created.fullName}).`,
    });

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Account sync failed. Please try again.', { cause: error });
  }
}

let seededChecked = false;

export async function ensureMarketplaceSeeded() {
  if (seededChecked) return;
  try {
    const existingCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(properties);

    if ((existingCount[0]?.count ?? 0) > 0) {
      seededChecked = true;
      return;
    }

    // Create baseline verified Indian landowner profiles for initial catalog
    const sellerSeeds = [
      {
        uid: 'seed_seller_punjab_1',
        email: 'harpreet.gill@landhub.example',
        phone: '+91 98140 22190',
        fullName: 'Harpreet Singh Gill',
        role: 'seller',
        city: 'Ludhiana',
        verifiedAccount: true,
      },
      {
        uid: 'seed_seller_coorg_2',
        email: 'kavita.bopanna@landhub.example',
        phone: '+91 94481 78320',
        fullName: 'Kavita Bopanna',
        role: 'seller',
        city: 'Madikeri',
        verifiedAccount: true,
      },
      {
        uid: 'seed_seller_maharashtra_3',
        email: 'deshmukh.estates@landhub.example',
        phone: '+91 98204 51090',
        fullName: 'Rajeshwar Deshmukh',
        role: 'seller',
        city: 'Pune',
        verifiedAccount: true,
      },
      {
        uid: 'seed_seller_himachal_4',
        email: 'thakur.orchards@landhub.example',
        phone: '+91 94180 65412',
        fullName: 'Vikramjit Thakur',
        role: 'seller',
        city: 'Shimla',
        verifiedAccount: false,
      },
    ];

    const insertedSellers: Array<typeof users.$inferSelect> = [];
    for (const s of sellerSeeds) {
      const [row] = await db
        .insert(users)
        .values(s)
        .onConflictDoUpdate({
          target: users.uid,
          set: { fullName: s.fullName },
        })
        .returning();
      insertedSellers.push(row);
    }

    const [sPunjab, sCoorg, sMaha, sHimachal] = insertedSellers;

    const propertySeeds = [
      {
        sellerId: sPunjab.id,
        title: 'Canal-Irrigated Prime Wheat & Paddy Farmland',
        description:
          'Level, fertile alluvial agricultural parcel with dual canal and submersible borewell irrigation along a 24-ft paved village link road. Single-family ancestral holding with clear Jamabandi and girdawari records.',
        category: 'Agricultural',
        state: 'Punjab',
        district: 'Ludhiana',
        city: 'Jagraon',
        village: 'Sidhwan Bet',
        address: 'Sidhwan Bet Link Road, Tehsil Jagraon, Ludhiana, Punjab',
        lat: 30.9462,
        lng: 75.4791,
        areaValue: 8.5,
        areaUnit: 'Acres',
        areaAcresNormalized: 8.5,
        expectedPriceInr: 23800000,
        pricePerAcreInr: 2800000,
        roadConnectivity: '24 ft Blacktop Panchayat Road, 3.2 km from NH-95',
        waterAvailability: 'Sirhind Canal Water Share + 2 Electric Tubewells (15 HP)',
        electricityAvailability: '3-Phase Agricultural Feeder (8 hrs assured) + Domestic Line',
        usageDetails: 'Multi-crop wheat, basmati paddy, and seasonal vegetable cultivation; eligible for agri-storage shed.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_agricultural_punjab_1797334052827.jpg',
          '/src/assets/images/hero_indian_farmland_1797334052966.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sPunjab.fullName,
        contactPhone: sPunjab.phone,
        contactEmail: sPunjab.email,
        contactWhatsapp: '919814022190',
        listingStatus: 'approved',
        verificationStatus: 'verified',
        verificationNote: 'Jamabandi & Mutation records reviewed by LandHub verification desk.',
        featured: true,
        viewsCount: 248,
      },
      {
        sellerId: sCoorg.id,
        title: 'Coffee Estate & Hill-View Residential Plot',
        description:
          'Elevated, well-drained residential estate plot overlooking misty Kodagu valleys and silver oak groves. Demarcated with stone boundary pillars and gated gravel approach road.',
        category: 'Residential Plot',
        state: 'Karnataka',
        district: 'Kodagu',
        city: 'Madikeri',
        village: 'Galibeedu',
        address: 'Galibeedu Estate Ridge, Madikeri, Kodagu, Karnataka',
        lat: 12.4631,
        lng: 75.7024,
        areaValue: 1.5,
        areaUnit: 'Acres',
        areaAcresNormalized: 1.5,
        expectedPriceInr: 13500000,
        pricePerAcreInr: 9000000,
        roadConnectivity: '20 ft Metal Approach Road, 7 km from Madikeri Town',
        waterAvailability: 'Natural Perennial Stream + Borewell Provision',
        electricityAvailability: 'CHESCOM 3-Phase Overhead Line at Plot Boundary',
        usageDetails: 'Converted residential villa & homestay land; non-agricultural conversion order available for inspection.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_residential_plot_coorg_1797334053084.jpg',
          '/src/assets/images/land_orchard_himachal_1797334054367.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sCoorg.fullName,
        contactPhone: sCoorg.phone,
        contactEmail: sCoorg.email,
        contactWhatsapp: '919448178320',
        listingStatus: 'approved',
        verificationStatus: 'verified',
        verificationNote: 'RTC Pahani & DC Conversion Order checked.',
        featured: true,
        viewsCount: 312,
      },
      {
        sellerId: sMaha.id,
        title: 'NH-48 Corner Commercial Logistics & Warehouse Parcel',
        description:
          'High-visibility corner commercial parcel fronting the Mumbai–Pune expressway service corridor near Khalapur. Ideal for Grade-A warehousing, cold chain logistics, or EV highway hub.',
        category: 'Commercial',
        state: 'Maharashtra',
        district: 'Raigad',
        city: 'Khalapur',
        village: 'Savaroli',
        address: 'NH-48 Service Corridor, Savaroli, Khalapur, Maharashtra',
        lat: 18.8285,
        lng: 73.2842,
        areaValue: 4.2,
        areaUnit: 'Acres',
        areaAcresNormalized: 4.2,
        expectedPriceInr: 92400000,
        pricePerAcreInr: 22000000,
        roadConnectivity: 'Direct 280 ft Frontage on 4-Lane Highway Service Road',
        waterAvailability: 'MIDC Industrial Water Main 150m away + Borewell',
        electricityAvailability: 'MSEDCL 11 kV HT Line Adjacent to Parcel',
        usageDetails: 'Non-Agricultural (NA) Commercial & Logistics Zone under Regional Plan.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_commercial_highway_1797334053783.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sMaha.fullName,
        contactPhone: sMaha.phone,
        contactEmail: sMaha.email,
        contactWhatsapp: '919820451090',
        listingStatus: 'approved',
        verificationStatus: 'verified',
        verificationNote: '7/12 Extract & NA Order verified against district records.',
        featured: true,
        viewsCount: 419,
      },
      {
        sellerId: sMaha.id,
        title: 'Coconut Grove Farmhouse Estate near Mandwa Jetty',
        description:
          'Expansive coastal farmhouse plot enclosed by laterite stone walls with mature coconut palms, manicured lawn, and an existing single-storey Konkan courtyard structure.',
        category: 'Farmhouse',
        state: 'Maharashtra',
        district: 'Raigad',
        city: 'Alibaug',
        village: 'Zirad',
        address: 'Zirad–Sasawane Lane, Alibaug, Raigad, Maharashtra',
        lat: 18.7458,
        lng: 72.8851,
        areaValue: 2.0,
        areaUnit: 'Acres',
        areaAcresNormalized: 2.0,
        expectedPriceInr: 58000000,
        pricePerAcreInr: 29000000,
        roadConnectivity: '18 ft Paved Zilla Parishad Road, 12 mins from Mandwa Ro-Ro Jetty',
        waterAvailability: '2 Sweet-Water Open Wells + Gram Panchayat Tap Connection',
        electricityAvailability: '24x7 MSEDCL 3-Phase Connection + Solar Backup',
        usageDetails: 'Agricultural farmhouse with sanctioned plinth; ideal for private retreat or boutique eco-stay.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_farmhouse_alibaug_1797334054059.jpg',
          '/src/assets/images/hero_indian_farmland_1797334052966.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sMaha.fullName,
        contactPhone: sMaha.phone,
        contactEmail: sMaha.email,
        contactWhatsapp: '919820451090',
        listingStatus: 'approved',
        verificationStatus: 'documents_submitted',
        verificationNote: '7/12 Extract and Sale Deed uploaded; legal review in progress.',
        featured: false,
        viewsCount: 189,
      },
      {
        sellerId: sHimachal.id,
        title: 'Terraced Apple Orchard & Pine Valley Slope',
        description:
          'Productive terraced orchard land at 6,200 ft elevation with mature Royal Delicious and Gala apple trees, south-east sun exposure, and unobstructed Himalayan valley views.',
        category: 'Orchard & Estate',
        state: 'Himachal Pradesh',
        district: 'Shimla',
        city: 'Kotgarh',
        village: 'Thanedhar',
        address: 'Thanedhar Ridge Road, Tehsil Kumarsain, Shimla, Himachal Pradesh',
        lat: 31.3095,
        lng: 77.4547,
        areaValue: 6.0,
        areaUnit: 'Bigha',
        areaAcresNormalized: 3.714,
        expectedPriceInr: 18500000,
        pricePerAcreInr: 4981152,
        roadConnectivity: '14 ft Concrete Link Road up to Lower Terrace',
        waterAvailability: 'Gravity-Fed Spring Irrigation Tank (40,000 L Capacity)',
        electricityAvailability: 'HPSEB Single & 3-Phase Line Available on Site',
        usageDetails: 'Horticulture & Himachal Section-118 compliant agricultural estate; buyers should check HP tenancy rules.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_orchard_himachal_1797334054367.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sHimachal.fullName,
        contactPhone: sHimachal.phone,
        contactEmail: sHimachal.email,
        contactWhatsapp: '919418065412',
        listingStatus: 'approved',
        verificationStatus: 'unverified',
        verificationNote: 'Unverified listing: Seller has not yet submitted Jamabandi documents for review.',
        featured: false,
        viewsCount: 164,
      },
      {
        sellerId: sCoorg.id,
        title: 'Shadnagar Pharma-Corridor Plotting & Agro Parcel',
        description:
          'Contiguous red-soil parcel 6 km off NH-44 Hyderabad–Bengaluru highway near Shadnagar. Clear boundary fencing with neem avenue plantation.',
        category: 'Residential Plot',
        state: 'Telangana',
        district: 'Rangareddy',
        city: 'Shadnagar',
        village: 'Farooqnagar',
        address: 'Chatanpally–Farooqnagar Road, Shadnagar, Telangana',
        lat: 17.0715,
        lng: 78.2094,
        areaValue: 3630,
        areaUnit: 'Sq. Yards',
        areaAcresNormalized: 0.75,
        expectedPriceInr: 10800000,
        pricePerAcreInr: 14400000,
        roadConnectivity: '30 ft BT Road, 6 km from Shadnagar Railway Station',
        waterAvailability: '1 Functional 450-ft Borewell + Drip Manifold',
        electricityAvailability: 'TSSPDCL Transformer within 100m',
        usageDetails: 'HMDA perimeter residential / weekend farm-plot investment parcel.',
        imagesJson: JSON.stringify([
          '/src/assets/images/hero_indian_farmland_1797334052966.jpg',
          '/src/assets/images/land_residential_plot_coorg_1797334053084.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sCoorg.fullName,
        contactPhone: sCoorg.phone,
        contactEmail: sCoorg.email,
        contactWhatsapp: '919448178320',
        listingStatus: 'approved',
        verificationStatus: 'documents_submitted',
        verificationNote: 'Dharani Passbook uploaded; awaiting final encumbrance check.',
        featured: false,
        viewsCount: 142,
      },
      {
        sellerId: sPunjab.id,
        title: 'Organic Vineyard & Drip-Irrigated Agro Land, Nashik',
        description:
          'Well-maintained fertile black-basalt agricultural land near Dindori wine belt with established trellised drip network and packhouse shed.',
        category: 'Agricultural',
        state: 'Maharashtra',
        district: 'Nashik',
        city: 'Dindori',
        village: 'Vani',
        address: 'Vani–Dindori Agro Belt, Nashik, Maharashtra',
        lat: 20.2054,
        lng: 73.8407,
        areaValue: 5.0,
        areaUnit: 'Acres',
        areaAcresNormalized: 5.0,
        expectedPriceInr: 19500000,
        pricePerAcreInr: 3900000,
        roadConnectivity: '20 ft Tar Road, 4 km from State Highway 17',
        waterAvailability: '25 Lakh Litre Farm Pond + 2 Borewells',
        electricityAvailability: 'Dedicated 3-Phase Agro Connection',
        usageDetails: 'Horticulture, table grapes, floriculture, or agri-tourism farm.',
        imagesJson: JSON.stringify([
          '/src/assets/images/land_agricultural_punjab_1797334052827.jpg',
        ]),
        videosJson: JSON.stringify([]),
        contactName: sPunjab.fullName,
        contactPhone: sPunjab.phone,
        contactEmail: sPunjab.email,
        contactWhatsapp: '919814022190',
        listingStatus: 'approved',
        verificationStatus: 'unverified',
        verificationNote: 'Unverified listing: Buyer must independently verify 7/12 & mutation extracts.',
        featured: false,
        viewsCount: 98,
      },
    ];

    for (const p of propertySeeds) {
      const [insertedProp] = await db.insert(properties).values(p).returning();
      if (p.verificationStatus === 'verified') {
        await db.insert(ownershipDocuments).values({
          propertyId: insertedProp.id,
          sellerId: p.sellerId,
          documentType: 'Sale Deed / Title Deed',
          fileName: `${p.state.toLowerCase()}_title_record_summary.txt`,
          mimeType: 'text/plain',
          fileDataBase64: Buffer.from(
            `Protected Title & Land Record Summary for "${p.title}" (${p.district}, ${p.state}). Verified against seller-supplied extract.`,
            'utf8',
          ).toString('base64'),
          reviewStatus: 'verified',
          reviewRemarks: p.verificationNote,
        });
      }
    }

    seededChecked = true;
  } catch (error) {
    console.error('Marketplace seed check failed:', error);
  }
}

export interface PropertyFilterParams {
  q?: string;
  category?: string;
  state?: string;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  verification?: string;
  sort?: string;
  featuredOnly?: boolean;
  includeAllStatuses?: boolean;
}

export async function listProperties(filters: PropertyFilterParams, viewerUserId?: number | null) {
  try {
    await ensureMarketplaceSeeded();

    const conditions = [];
    if (!filters.includeAllStatuses) {
      conditions.push(eq(properties.listingStatus, 'approved'));
    }

    if (filters.q && filters.q.trim()) {
      const pattern = `%${filters.q.trim()}%`;
      conditions.push(
        or(
          ilike(properties.title, pattern),
          ilike(properties.state, pattern),
          ilike(properties.district, pattern),
          ilike(properties.city, pattern),
          ilike(properties.village, pattern),
          ilike(properties.address, pattern),
          ilike(properties.category, pattern),
        )!,
      );
    }

    if (filters.category && filters.category !== 'All') {
      conditions.push(eq(properties.category, filters.category));
    }

    if (filters.state && filters.state !== 'All') {
      conditions.push(ilike(properties.state, `%${filters.state}%`));
    }

    if (typeof filters.minPrice === 'number' && filters.minPrice > 0) {
      conditions.push(gte(properties.expectedPriceInr, filters.minPrice));
    }
    if (typeof filters.maxPrice === 'number' && filters.maxPrice > 0) {
      conditions.push(lte(properties.expectedPriceInr, filters.maxPrice));
    }
    if (typeof filters.minArea === 'number' && filters.minArea > 0) {
      conditions.push(gte(properties.areaAcresNormalized, filters.minArea));
    }
    if (typeof filters.maxArea === 'number' && filters.maxArea > 0) {
      conditions.push(lte(properties.areaAcresNormalized, filters.maxArea));
    }
    if (filters.verification && filters.verification !== 'all') {
      conditions.push(eq(properties.verificationStatus, filters.verification));
    }
    if (filters.featuredOnly) {
      conditions.push(eq(properties.featured, true));
    }

    let orderExpr = desc(properties.createdAt);
    if (filters.sort === 'price_asc') {
      orderExpr = properties.expectedPriceInr as unknown as typeof orderExpr;
    } else if (filters.sort === 'price_desc') {
      orderExpr = desc(properties.expectedPriceInr);
    } else if (filters.sort === 'area_desc') {
      orderExpr = desc(properties.areaAcresNormalized);
    }

    const rows = await db
      .select({
        property: properties,
        sellerName: users.fullName,
        sellerCity: users.city,
        sellerVerifiedAccount: users.verifiedAccount,
      })
      .from(properties)
      .innerJoin(users, eq(properties.sellerId, users.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(orderExpr);

    let favSet = new Set<number>();
    if (viewerUserId) {
      const favRows = await db
        .select({ propertyId: favorites.propertyId })
        .from(favorites)
        .where(eq(favorites.userId, viewerUserId));
      favSet = new Set(favRows.map((f) => f.propertyId));
    }

    return rows.map((r) => ({
      ...r.property,
      images: safeParseJsonArray(r.property.imagesJson),
      videos: safeParseJsonArray(r.property.videosJson),
      seller: {
        id: r.property.sellerId,
        fullName: r.sellerName,
        city: r.sellerCity,
        verifiedAccount: r.sellerVerifiedAccount,
      },
      isFavorite: favSet.has(r.property.id),
    }));
  } catch (error) {
    console.error('Failed to list properties:', error);
    throw new Error('Unable to load land listings right now.', { cause: error });
  }
}

export async function getPropertyDetail(propertyId: number, viewerUser?: typeof users.$inferSelect | null) {
  try {
    await ensureMarketplaceSeeded();
    const rows = await db
      .select({
        property: properties,
        sellerName: users.fullName,
        sellerCity: users.city,
        sellerVerifiedAccount: users.verifiedAccount,
        sellerJoinedAt: users.createdAt,
      })
      .from(properties)
      .innerJoin(users, eq(properties.sellerId, users.id))
      .where(eq(properties.id, propertyId))
      .limit(1);

    const match = rows[0];
    if (!match) return null;

    const isOwnerOrAdmin =
      Boolean(viewerUser) &&
      (viewerUser!.id === match.property.sellerId || viewerUser!.role === 'admin');

    if (match.property.listingStatus !== 'approved' && !isOwnerOrAdmin) {
      return null;
    }

    // Increment views on public read
    await db
      .update(properties)
      .set({ viewsCount: match.property.viewsCount + 1 })
      .where(eq(properties.id, propertyId));

    // Safe document metadata only (never expose fileDataBase64 on public endpoint!)
    const docs = await db
      .select({
        id: ownershipDocuments.id,
        documentType: ownershipDocuments.documentType,
        fileName: ownershipDocuments.fileName,
        reviewStatus: ownershipDocuments.reviewStatus,
        reviewRemarks: ownershipDocuments.reviewRemarks,
        createdAt: ownershipDocuments.createdAt,
      })
      .from(ownershipDocuments)
      .where(eq(ownershipDocuments.propertyId, propertyId));

    let isFavorite = false;
    if (viewerUser) {
      const fav = await db
        .select()
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, viewerUser.id),
            eq(favorites.propertyId, propertyId),
          ),
        )
        .limit(1);
      isFavorite = Boolean(fav[0]);
    }

    return {
      ...match.property,
      viewsCount: match.property.viewsCount + 1,
      images: safeParseJsonArray(match.property.imagesJson),
      videos: safeParseJsonArray(match.property.videosJson),
      seller: {
        id: match.property.sellerId,
        fullName: match.sellerName,
        city: match.sellerCity,
        verifiedAccount: match.sellerVerifiedAccount,
        joinedAt: match.sellerJoinedAt,
      },
      documentsSummary: docs,
      isFavorite,
    };
  } catch (error) {
    console.error('Failed to get property detail:', error);
    throw new Error('Unable to load property details.', { cause: error });
  }
}

function safeParseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function createOtpChallenge(params: {
  identifier: string;
  channel: 'email' | 'phone';
  codeHash: string;
}) {
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await db.insert(otpChallenges).values({
    identifier: params.identifier.toLowerCase(),
    channel: params.channel,
    codeHash: params.codeHash,
    expiresAt,
    consumed: false,
  });
}

export async function consumeOtpChallenge(params: {
  identifier: string;
  channel: 'email' | 'phone';
  codeHash: string;
}): Promise<boolean> {
  const rows = await db
    .select()
    .from(otpChallenges)
    .where(
      and(
        eq(otpChallenges.identifier, params.identifier.toLowerCase()),
        eq(otpChallenges.channel, params.channel),
        eq(otpChallenges.consumed, false),
      ),
    )
    .orderBy(desc(otpChallenges.createdAt))
    .limit(1);

  const challenge = rows[0];
  if (!challenge) return false;
  if (challenge.expiresAt.getTime() < Date.now()) return false;
  if (challenge.codeHash !== params.codeHash) return false;

  await db
    .update(otpChallenges)
    .set({ consumed: true })
    .where(eq(otpChallenges.id, challenge.id));
  return true;
}
