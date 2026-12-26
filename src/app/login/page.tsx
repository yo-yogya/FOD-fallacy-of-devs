'use client';
import { signIn, getProviders } from 'next-auth/react';
import { motion } from 'framer-motion';
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useServerWarmup } from '@/hooks/useServerWarmup';
import { Eye, EyeOff } from 'lucide-react';

type Tab = 'guest' | 'google' | 'email';
type EmailMode = 'signin' | 'signup';

// Human-readable copy for the various reasons the session can be terminated.
// Keyed by the `?reason=` value the server/useSocket pushes on force-logout.
const REASON_COPY: Record<string, string> = {
  'signed-in-elsewhere': 'You were signed in on another device. Sign in again to continue.',
};

const AUTH_ERROR_COPY: Record<string, string> = {
  OAuthSignin: 'Could not start Google Sign-In. Verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.',
  OAuthCallback: 'Google authentication failed during callback. Check your OAuth redirect URI.',
  AccessDenied: 'Google Sign-In was cancelled or denied.',
  Configuration: 'Google OAuth is not configured on the server yet.',
};

function getSafeCallbackUrl(raw: string): string {
  if (!raw) return '/';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(raw);
      if (parsed.origin === window.location.origin) {
        return `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      /* ignore malformed callbackUrl */
    }
  }
  return '/';
}

function LoginContent() {
  const searchParams = useSearchParams();
  const reason = searchParams?.get('reason') ?? '';
  const authErrorParam = searchParams?.get('error') ?? '';
  const rawCallback = searchParams?.get('callbackUrl') ?? '';
  const reasonMessage = reason
    ? (REASON_COPY[reason] ?? 'Your session ended. Sign in again to continue.')
    : authErrorParam
      ? (AUTH_ERROR_COPY[authErrorParam] ?? 'Authentication failed. Please try again.')
      : '';
  const [tab, setTab] = useState<Tab>('guest');
  const [mode, setMode] = useState<EmailMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null);
  const [isLocalHost, setIsLocalHost] = useState(false);
  const serverWarmup = useServerWarmup();

  useEffect(() => {
    setIsLocalHost(/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname));
  }, []);

  useEffect(() => {
    getProviders()
      .then((providers) => {
        setGoogleEnabled(Boolean(providers?.google));
      })
      .catch(() => setGoogleEnabled(false));
  }, []);

  async function handleGoogleSignIn() {
    if (googleEnabled === false) return;
    setLoading(true);
    setError('');
    try {
      const callbackUrl = getSafeCallbackUrl(rawCallback);
      await signIn('google', { callbackUrl });
    } catch {
      setError('Google Sign-in failed. Please try again.');
      setLoading(false);
    }
  }

  async function handleGuestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!displayName.trim()) {
      setError('Please enter a display name');
      setLoading(false);
      return;
    }

    try {
      const result = await signIn('guest', {
        displayName: displayName.trim(),
        redirect: false,
      });
      if (result?.error) {
        setError('Failed to join as guest');
        setLoading(false);
      } else {
        window.location.href = getSafeCallbackUrl(rawCallback);
      }
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (mode === 'signup' && !trimmedName) {
      setError('Please enter a display name');
      return;
    }

    setLoading(true);

    try {
      if (mode === 'signup') {
        await api.post('/auth/signup', {
          email: trimmedEmail,
          password,
          displayName: trimmedName,
        });
      }
      const result = await signIn('credentials', {
        email: trimmedEmail,
        password,
        redirect: false,
      });
      if (result?.error) {
        setError('Invalid email or password');
        setLoading(false);
      } else {
        window.location.href = getSafeCallbackUrl(rawCallback);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen pixel-bg flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        {/* Title */}
        <div className="text-center mb-8">
          <h1 className="pixel-font text-xl mb-1" style={{ color: 'var(--text-primary)', lineHeight: 2 }}>
            FO<span style={{ color: 'var(--accent-blue)' }}>D</span>
          </h1>
          <p className="pixel-font mb-3" style={{ fontSize: 8, color: 'var(--accent-blue)', letterSpacing: '0.15em' }}>
            FALLACY OF DEVS
          </p>
          <p className="text-xs" style={{ color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>
            Code together. Find the imposter.
          </p>
        </div>

        <div className="game-panel p-8">
          <p className="pixel-font mb-6 text-center" style={{ fontSize: 9, color: 'var(--text-secondary)' }}>
            SIGN IN TO PLAY
          </p>

          {serverWarmup === 'waking' && (
            <div
              className="mb-4 px-3 py-2 text-xs text-center font-mono"
              style={{
                background: 'rgba(250, 204, 21, 0.1)',
                border: '1px solid rgba(250, 204, 21, 0.35)',
                color: '#facc15',
              }}
            >
              Waking game server — first request may take a few seconds...
            </div>
          )}

          {reasonMessage && (
            <div
              className="mb-4 px-3 py-2 rounded text-xs"
              style={{
                background: 'rgba(239,125,14,0.12)',
                border: '1px solid rgba(239,125,14,0.35)',
                color: 'var(--text-primary)',
                fontFamily: 'Space Mono, monospace',
              }}
            >
              {reasonMessage}
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-2 mb-6">
            {(['guest', 'google', 'email'] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(''); }}
                className="pixel-btn flex-1 py-2"
                style={{
                  fontSize: '9px',
                  background: tab === t ? 'var(--accent-blue)' : 'transparent',
                  color: tab === t ? '#0b111e' : 'var(--text-muted)',
                  borderColor: tab === t ? 'var(--accent-blue)' : 'var(--border)',
                }}
              >
                {t === 'guest' ? 'GUEST' : t === 'google' ? 'GOOGLE' : 'EMAIL'}
              </button>
            ))}
          </div>

          {tab === 'guest' && (
            <form onSubmit={handleGuestSubmit} className="space-y-3">
              <input
                className="pixel-input w-full"
                style={{ fontSize: '11px', textAlign: 'center' }}
                type="text"
                placeholder="Enter Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={20}
                required
                autoFocus
              />

              {error && (
                <p className="text-xs text-rose-400 font-mono text-center">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading || !displayName.trim()}
                className="pixel-btn pixel-btn-blue w-full py-4 flex justify-center"
                style={{ fontSize: '11px', opacity: loading || !displayName.trim() ? 0.7 : 1 }}
              >
                {loading ? 'JOINING...' : 'PLAY AS GUEST'}
              </button>
            </form>
          )}

          {tab === 'google' && (
            <div className="space-y-3">
              <button
                onClick={handleGoogleSignIn}
                disabled={loading || googleEnabled === false}
                className="pixel-btn w-full py-4 flex items-center justify-center gap-3"
                style={{
                  fontSize: '11px',
                  background: loading || googleEnabled === false ? 'var(--bg-secondary)' : '#fff',
                  color: loading || googleEnabled === false ? 'var(--text-muted)' : '#1c1917',
                  borderColor: 'var(--border)',
                  cursor: loading || googleEnabled === false ? 'not-allowed' : 'pointer',
                  opacity: loading || googleEnabled === false ? 0.65 : 1,
                }}
              >
                {!loading && (
                  <svg width="18" height="18" viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                )}
                {loading
                  ? 'SIGNING IN...'
                  : googleEnabled === false
                    ? 'GOOGLE OAUTH NOT CONFIGURED'
                    : 'CONTINUE WITH GOOGLE'}
              </button>

              {googleEnabled === false && (
                <div
                  className="p-3 text-xs space-y-1"
                  style={{
                    background: '#0d1321',
                    border: '1px solid #334155',
                    color: 'var(--text-secondary)',
                    fontFamily: 'Space Mono, monospace',
                  }}
                >
                  <p className="font-bold" style={{ color: '#facc15' }}>
                    Google Sign-In is not enabled yet
                  </p>
                  <p style={{ color: 'var(--text-muted)' }}>
                    {isLocalHost ? (
                      <>
                        Add <code style={{ color: '#a3ea2a' }}>GOOGLE_CLIENT_ID</code> and{' '}
                        <code style={{ color: '#a3ea2a' }}>GOOGLE_CLIENT_SECRET</code> to{' '}
                        <code style={{ color: '#a3ea2a' }}>.env.local</code> with callback URI{' '}
                        <code style={{ color: '#38bdf8' }}>http://localhost:3000/api/auth/callback/google</code>, then restart the app.
                      </>
                    ) : (
                      'Google OAuth credentials are not configured on this deployment. Sign in with Guest or Email instead.'
                    )}
                  </p>
                </div>
              )}

              {error && (
                <p className="text-xs text-rose-400 font-mono text-center">{error}</p>
              )}
            </div>
          )}

          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === 'signup' && (
                <input
                  className="pixel-input w-full"
                  style={{ fontSize: '11px' }}
                  type="text"
                  placeholder="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              )}
              <input
                className="pixel-input w-full"
                style={{ fontSize: '11px' }}
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <div className="relative w-full">
                <input
                  className="pixel-input w-full pr-10"
                  style={{ fontSize: '11px' }}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 focus:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>

              {error && (
                <p className="text-xs text-rose-400 font-mono">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="pixel-btn pixel-btn-blue w-full py-3"
                style={{ fontSize: '11px', opacity: loading ? 0.7 : 1 }}
              >
                {loading ? '...' : mode === 'signup' ? 'CREATE ACCOUNT' : 'SIGN IN'}
              </button>

              <p className="text-center text-xs" style={{ color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>
                {mode === 'signup' ? 'Already have an account? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(''); }}
                  className="underline hover:opacity-70"
                  style={{ color: 'var(--accent-blue)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 'inherit', fontFamily: 'inherit' }}
                >
                  {mode === 'signup' ? 'Sign in' : 'Sign up'}
                </button>
              </p>
            </form>
          )}
        </div>
      </motion.div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
