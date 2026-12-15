import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// In-memory session token for Email/Phone OTP authentication (never stored in localStorage)
let otpSessionToken: string | null = null;

export function setOtpSessionToken(token: string | null): void {
  otpSessionToken = token;
}

export function getOtpSessionToken(): string | null {
  return otpSessionToken;
}

export const signInWithGoogle = async () => {
  otpSessionToken = null;
  return signInWithPopup(auth, googleAuthProvider);
};

export const logOut = async () => {
  otpSessionToken = null;
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function getActiveBearerToken(): Promise<string | null> {
  if (otpSessionToken) {
    return otpSessionToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) {
    return user.getIdToken();
  }
  return null;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getActiveBearerToken();
  if (!token) {
    throw new Error('Please sign in to continue.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function optionalAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getActiveBearerToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
