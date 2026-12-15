import React, { useState } from 'react';
import { KeyRound, Mail, Phone, ShieldCheck, X } from 'lucide-react';
import { setOtpSessionToken, signInWithGoogle } from '../lib/firebase.ts';
import type { UserAccount } from '../types.ts';

interface AuthModalProps {
  open: boolean;
  defaultRole?: 'buyer' | 'seller';
  onClose: () => void;
  onAuthenticated: (user: UserAccount) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  defaultRole = 'buyer',
  onClose,
  onAuthenticated,
}) => {
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [role, setRole] = useState<'buyer' | 'seller'>(defaultRole);
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not sign in with Google.');
      }
      if (data.user.role !== 'admin' && data.user.role !== role) {
        await fetch('/api/auth/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ role }),
        });
        data.user.role = role;
      }
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, identifier }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to send OTP.');
      }
      setPreviewOtp(data.previewOtp || null);
      setOtpStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          identifier,
          code: otpCode,
          fullName,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid OTP code.');
      }
      setOtpSessionToken(data.token);
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md rounded-xl border border-emerald-950/15 bg-white p-6 md:p-7 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-lg text-emerald-950/60 hover:bg-emerald-950/5"
          aria-label="Close sign in dialog"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="text-2xl font-semibold text-emerald-950">
          Sign in to LandHub
        </h2>
        <p className="mt-1 text-sm text-emerald-950/65">
          Register or sign in as a Buyer or Seller using Google, Email OTP, or Mobile OTP.
        </p>

        {/* Account Type Selector */}
        <div className="mt-5">
          <span className="block text-xs font-medium text-emerald-950/70">
            I want to use LandHub as a
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg bg-emerald-950/5 p-1">
            {(['buyer', 'seller'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded-md py-2 text-xs font-semibold capitalize transition-colors ${
                  role === r
                    ? 'bg-white text-emerald-950 shadow-xs'
                    : 'text-emerald-950/65 hover:text-emerald-950'
                }`}
              >
                {r === 'buyer' ? 'Buyer Account' : 'Seller Account'}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={loading}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-lg border border-emerald-950/20 bg-white py-2.5 text-sm font-medium text-emerald-950 hover:bg-emerald-50/50 disabled:opacity-60"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-800" />
          <span>Continue with Google</span>
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-emerald-950/10" />
          <span className="text-xs text-emerald-950/50">or verify with OTP</span>
          <div className="h-px flex-1 bg-emerald-950/10" />
        </div>

        {/* Channel Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-emerald-950/5 p-1">
          <button
            type="button"
            onClick={() => {
              setChannel('email');
              setOtpStep('request');
              setIdentifier('');
              setPreviewOtp(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
              channel === 'email'
                ? 'bg-white text-emerald-950 shadow-xs'
                : 'text-emerald-950/65'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email OTP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setChannel('phone');
              setOtpStep('request');
              setIdentifier('');
              setPreviewOtp(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
              channel === 'phone'
                ? 'bg-white text-emerald-950 shadow-xs'
                : 'text-emerald-950/65'
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            <span>Mobile OTP</span>
          </button>
        </div>

        {otpStep === 'request' ? (
          <form onSubmit={handleRequestOtp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                Full Name (for new registration)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Kulkarni"
                className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                {channel === 'email' ? 'Email Address' : 'Indian Mobile Number'}
              </label>
              <input
                type={channel === 'email' ? 'email' : 'tel'}
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={channel === 'email' ? 'name@example.com' : '+91 98765 43210'}
                className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-950 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              {loading ? 'Sending OTP...' : 'Send 6-Digit OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            {previewOtp && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                Verification code for <strong>{identifier}</strong>:{' '}
                <span className="font-mono text-sm font-bold tracking-wider">
                  {previewOtp}
                </span>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                Enter 6-Digit OTP
              </label>
              <div className="relative mt-1">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-emerald-950/40" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="w-full rounded-lg border border-emerald-950/15 py-2 pl-9 pr-3.5 font-mono text-sm tracking-widest outline-none focus:border-amber-600"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setOtpStep('request');
                  setOtpCode('');
                }}
                className="rounded-lg border border-emerald-950/15 px-4 py-2.5 text-xs font-medium text-emerald-950 hover:bg-emerald-950/5"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 rounded-lg bg-emerald-950 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
