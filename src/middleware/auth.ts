import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';

// Runtime fallback secret for OTP tokens if SESSION_SECRET is not set
const SERVER_SESSION_SECRET =
  process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedPrincipal {
  uid: string;
  email: string;
  phone: string;
  name: string;
  provider: 'firebase' | 'otp';
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedPrincipal;
}

export interface OtpTokenPayload {
  uid: string;
  email: string;
  phone: string;
  name: string;
  exp: number;
}

export function signOtpSessionToken(payload: Omit<OtpTokenPayload, 'exp'>): string {
  const fullPayload: OtpTokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `lh_otp.${encoded}.${sig}`;
}

export function verifyOtpSessionToken(token: string): OtpTokenPayload | null {
  if (!token.startsWith('lh_otp.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OtpTokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashOtpCode(identifier: string, code: string): string {
  return crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(`${identifier.toLowerCase()}::${code}`)
    .digest('hex');
}

async function resolvePrincipalFromHeader(authHeader?: string): Promise<AuthenticatedPrincipal | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  if (token.startsWith('lh_otp.')) {
    const otpPayload = verifyOtpSessionToken(token);
    if (!otpPayload) return null;
    return {
      uid: otpPayload.uid,
      email: otpPayload.email,
      phone: otpPayload.phone,
      name: otpPayload.name,
      provider: 'otp',
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? '',
      name: decoded.name ?? decoded.email?.split('@')[0] ?? 'LandHub User',
      provider: 'firebase',
    };
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const principal = await resolvePrincipalFromHeader(req.headers.authorization);
  if (!principal) {
    res.status(401).json({ error: 'Unauthorized: Valid sign-in required.' });
    return;
  }
  req.authUser = principal;
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const principal = await resolvePrincipalFromHeader(req.headers.authorization);
  if (principal) {
    req.authUser = principal;
  }
  next();
};
