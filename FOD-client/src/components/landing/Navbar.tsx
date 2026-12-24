'use client';
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { useCinematic } from './CinematicProvider';

const navLinks = [
  { label: 'HOW IT WORKS', href: '/#how-it-works' },
  { label: 'DEMO', href: '/#live-demo' },
  { label: 'FAQ', href: '/#faq' },
  { label: 'BLOG', href: '/blog' },
  { label: 'DEVLOG', href: '/devlog' },
  { label: 'ABOUT', href: '/about' },
  { label: 'CONTACT', href: '/contact' },
];

type AuthBadge = {
  label: 'GUEST' | 'GOOGLE' | 'EMAIL';
  color: string;
  bg: string;
  border: string;
};

function resolveSessionUser(user?: {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  provider?: string;
}) {
  if (!user) return null;
  const id = user.id ?? '';
  const email = user.email?.trim() ?? '';
  const provider = user.provider ?? '';
  const isGuest = provider === 'guest' || id.startsWith('guest_') || email.endsWith('@guest.fod.com');
  const isEmail = !isGuest && (provider === 'credentials' || (!provider && id.startsWith('email:')));

  const badge: AuthBadge = isGuest
    ? { label: 'GUEST', color: '#facc15', bg: 'rgba(250, 204, 21, 0.14)', border: 'rgba(250, 204, 21, 0.45)' }
    : isEmail
      ? { label: 'EMAIL', color: '#a3ea2a', bg: 'rgba(163, 234, 42, 0.14)', border: 'rgba(163, 234, 42, 0.45)' }
      : { label: 'GOOGLE', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.45)' };

  const emailName = email && !email.endsWith('@guest.fod.com') ? email.split('@')[0] : '';
  const displayName = (user.name ?? '').trim() || emailName || 'Player';
  const subLabel = isGuest ? 'Guest Session' : email || 'Signed In';

  return {
    displayName,
    subLabel,
    badge,
    image: user.image ?? null,
  };
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const { triggerCinematic } = useCinematic();
  const { data: session, status } = useSession();

  const identity = status === 'authenticated'
    ? resolveSessionUser(
        session?.user as {
          id?: string;
          name?: string | null;
          email?: string | null;
          image?: string | null;
          provider?: string;
        }
      )
    : null;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [accountOpen]);

  return (
    <>
      <style>{`
        @media (max-width: 900px) {
          .nav-links-desktop { display: none !important; }
          .nav-auth-desktop { display: none !important; }
          .hamburger-btn { display: flex !important; }
        }
      `}</style>

      <nav
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 1000,
          background: '#212c42',
          borderBottom: '3px solid #334155',
          boxShadow: scrolled ? '0 4px 16px rgba(0, 0, 0, 0.45)' : 'none',
          transition: 'box-shadow 0.2s',
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: '0 auto',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 64,
            gap: 16,
          }}
        >
          {/* LOGO */}
          <Link
            href="/"
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 13,
              color: '#f8fafc',
              textDecoration: 'none',
              letterSpacing: '0.05em',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexShrink: 0,
            }}
          >
            <span style={{ color: '#a3ea2a' }}>&gt;</span>
            FOD
          </Link>

          {/* CENTER LINKS (desktop) */}
          <div
            className="nav-links-desktop"
            style={{
              display: 'flex',
              gap: 24,
              alignItems: 'center',
            }}
          >
            {navLinks.map((l) => (
              <a
                key={l.label}
                href={l.href}
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 8,
                  color: '#cbd5e1',
                  textDecoration: 'none',
                  letterSpacing: '0.1em',
                  transition: 'color 0.2s',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => {
                  (e.target as HTMLElement).style.color = '#a3ea2a';
                }}
                onMouseLeave={(e) => {
                  (e.target as HTMLElement).style.color = '#cbd5e1';
                }}
              >
                {l.label}
              </a>
            ))}
          </div>

          {/* RIGHT BUTTONS */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0 }}>
            {status === 'loading' ? (
              <span
                className="nav-auth-desktop"
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#94a3b8',
                  background: '#161e2d',
                  padding: '8px 14px',
                  border: '2px solid #334155',
                }}
              >
                ...
              </span>
            ) : identity ? (
              <div ref={accountMenuRef} className="nav-auth-desktop" style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setAccountOpen((open) => !open)}
                  aria-expanded={accountOpen}
                  aria-label="Account menu"
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 12,
                    color: '#f8fafc',
                    background: '#161e2d',
                    padding: '6px 12px',
                    border: `2px solid ${accountOpen ? '#a3ea2a' : '#475569'}`,
                    boxShadow: '2px 2px 0 #080d17',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    maxWidth: 240,
                    transition: 'border-color 0.15s, background 0.15s',
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#a3ea2a',
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: 700,
                    }}
                  >
                    {identity.displayName}
                  </span>
                  <span
                    style={{
                      fontFamily: "'Press Start 2P', monospace",
                      fontSize: 6,
                      color: identity.badge.color,
                      background: identity.badge.bg,
                      border: `1px solid ${identity.badge.border}`,
                      padding: '2px 5px',
                      flexShrink: 0,
                    }}
                  >
                    {identity.badge.label}
                  </span>
                  <span style={{ color: '#94a3b8', fontSize: 10, flexShrink: 0 }}>
                    {accountOpen ? '▴' : '▾'}
                  </span>
                </button>

                {accountOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: 248,
                      background: '#1b263b',
                      border: '2px solid #a3ea2a',
                      boxShadow: '4px 4px 0 #080d17',
                      padding: 12,
                      zIndex: 1100,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        borderBottom: '1px solid #2b3954',
                        paddingBottom: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 12,
                            fontWeight: 700,
                            color: '#f8fafc',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {identity.displayName}
                        </span>
                        <span
                          style={{
                            fontFamily: "'Press Start 2P', monospace",
                            fontSize: 6,
                            color: identity.badge.color,
                            background: identity.badge.bg,
                            border: `1px solid ${identity.badge.border}`,
                            padding: '2px 5px',
                            flexShrink: 0,
                          }}
                        >
                          {identity.badge.label}
                        </span>
                      </div>
                      <div
                        style={{
                          fontFamily: "'Space Mono', monospace",
                          fontSize: 11,
                          color: '#94a3b8',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {identity.subLabel}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        triggerCinematic('/lobby');
                      }}
                      style={{
                        fontFamily: "'Press Start 2P', monospace",
                        fontSize: 7,
                        color: '#f8fafc',
                        background: '#212c42',
                        border: '1px solid #334155',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      &gt; LOBBY
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        triggerCinematic('/profile');
                      }}
                      style={{
                        fontFamily: "'Press Start 2P', monospace",
                        fontSize: 7,
                        color: '#f8fafc',
                        background: '#212c42',
                        border: '1px solid #334155',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      &gt; PROFILE
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        triggerCinematic('/login');
                      }}
                      style={{
                        fontFamily: "'Press Start 2P', monospace",
                        fontSize: 7,
                        color: '#cbd5e1',
                        background: '#161e2d',
                        border: '1px solid #334155',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      &gt; SWITCH ACCOUNT
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        void signOut({ callbackUrl: '/' });
                      }}
                      style={{
                        fontFamily: "'Press Start 2P', monospace",
                        fontSize: 7,
                        color: '#fda4af',
                        background: 'rgba(235, 0, 55, 0.14)',
                        border: '1px solid rgba(235, 0, 55, 0.45)',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      ✕ LOGOUT
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => triggerCinematic('/login')}
                className="nav-auth-desktop"
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 8,
                  color: '#f8fafc',
                  background: '#161e2d',
                  textDecoration: 'none',
                  padding: '8px 16px',
                  border: '2px solid #475569',
                  transition: 'all 0.15s',
                  display: 'inline-flex',
                  alignItems: 'center',
                  boxShadow: '2px 2px 0 #080d17',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.background = '#2b3954';
                  el.style.borderColor = '#a3ea2a';
                  el.style.color = '#a3ea2a';
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.background = '#161e2d';
                  el.style.borderColor = '#475569';
                  el.style.color = '#f8fafc';
                }}
              >
                LOGIN
              </button>
            )}

            <button
              onClick={() => triggerCinematic('/lobby')}
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: 8,
                padding: '8px 18px',
                background: '#a3ea2a',
                color: '#0b111e',
                border: '2px solid #6ea313',
                boxShadow: '3px 3px 0 #4d7c0f',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'transform 0.08s, box-shadow 0.08s',
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLElement;
                el.style.transform = 'translate(-1px, -1px)';
                el.style.boxShadow = '4px 4px 0 #4d7c0f';
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLElement;
                el.style.transform = 'translate(0, 0)';
                el.style.boxShadow = '3px 3px 0 #4d7c0f';
              }}
            >
              ▶ PLAY NOW
            </button>

            {/* Mobile hamburger */}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="hamburger-btn"
              style={{
                display: 'none',
                background: '#161e2d',
                border: '2px solid #475569',
                color: '#f8fafc',
                padding: '6px 10px',
                cursor: 'pointer',
                fontFamily: 'monospace',
                fontSize: 16,
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '2px 2px 0 #080d17',
              }}
              aria-label="Toggle menu"
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <div
            style={{
              background: '#1b263b',
              borderTop: '2px solid #334155',
              padding: '16px 24px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
            }}
          >
            {identity && (
              <div
                style={{
                  background: '#161e2d',
                  border: '2px solid #334155',
                  padding: '10px 12px',
                  marginBottom: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#f8fafc',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {identity.displayName}
                  </div>
                  <div
                    style={{
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 10,
                      color: '#94a3b8',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {identity.subLabel}
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 6,
                    color: identity.badge.color,
                    background: identity.badge.bg,
                    border: `1px solid ${identity.badge.border}`,
                    padding: '3px 6px',
                    flexShrink: 0,
                  }}
                >
                  {identity.badge.label}
                </span>
              </div>
            )}

            {navLinks.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 9,
                  color: '#f8fafc',
                  textDecoration: 'none',
                  padding: '14px 0',
                  borderBottom: '1px solid #2b3954',
                  display: 'block',
                  transition: 'color 0.15s',
                }}
                onMouseEnter={(e) => {
                  (e.target as HTMLElement).style.color = '#a3ea2a';
                }}
                onMouseLeave={(e) => {
                  (e.target as HTMLElement).style.color = '#f8fafc';
                }}
              >
                &gt; {l.label}
              </a>
            ))}
            <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
              {identity ? (
                <>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      triggerCinematic('/profile');
                    }}
                    style={{
                      fontFamily: "'Press Start 2P', monospace",
                      fontSize: 8,
                      color: '#f8fafc',
                      background: '#212c42',
                      padding: '10px 14px',
                      border: '2px solid #475569',
                      boxShadow: '2px 2px 0 #080d17',
                      cursor: 'pointer',
                    }}
                  >
                    PROFILE
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      void signOut({ callbackUrl: '/' });
                    }}
                    style={{
                      fontFamily: "'Press Start 2P', monospace",
                      fontSize: 8,
                      color: '#fda4af',
                      background: 'rgba(235, 0, 55, 0.14)',
                      padding: '10px 14px',
                      border: '2px solid #eb0037',
                      boxShadow: '2px 2px 0 #080d17',
                      cursor: 'pointer',
                    }}
                  >
                    LOGOUT
                  </button>
                </>
              ) : (
                <button
                  onClick={() => { setMenuOpen(false); triggerCinematic('/login'); }}
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 8,
                    color: '#f8fafc',
                    background: '#212c42',
                    textDecoration: 'none',
                    padding: '10px 16px',
                    border: '2px solid #475569',
                    boxShadow: '2px 2px 0 #080d17',
                    cursor: 'pointer',
                  }}
                >
                  LOGIN
                </button>
              )}
              <button
                onClick={() => { setMenuOpen(false); triggerCinematic('/lobby'); }}
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 8,
                  color: '#0b111e',
                  textDecoration: 'none',
                  padding: '10px 16px',
                  background: '#a3ea2a',
                  border: '2px solid #6ea313',
                  boxShadow: '2px 2px 0 #4d7c0f',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                ▶ PLAY NOW
              </button>
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
