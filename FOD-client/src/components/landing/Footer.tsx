'use client';
import React from 'react';
import Link from 'next/link';
import { useCinematic } from './CinematicProvider';

const FOOTER_LINKS: Record<string, { label: string; href: string }[]> = {
  PRODUCT: [
    { label: 'About', href: '/about' },
    { label: 'How To Play', href: '/#how-it-works' },
    { label: 'Blog', href: '/blog' },
    { label: 'Contact', href: '/contact' },
  ],
  LEGAL: [
    { label: 'Privacy Policy', href: '/privacy-policy' },
    { label: 'Terms of Service', href: '/terms-of-service' },
    { label: 'Cookie Policy', href: '/cookie-policy' },
  ],
  PLAY: [
    { label: 'PLAY NOW', href: '/lobby' },
    { label: 'Login', href: '/login' },
  ],
};

export default function Footer() {
  const { triggerCinematic } = useCinematic();

  return (
    <>
      <style>{`
        @media (max-width: 900px) {
          .footer-grid { grid-template-columns: 1fr 1fr !important; }
        }
        @media (max-width: 520px) {
          .footer-grid { grid-template-columns: 1fr !important; }
          .footer-bottom { flex-direction: column !important; align-items: flex-start !important; }
        }
      `}</style>

      <footer
        style={{
          background: '#111827',
          borderTop: '3px solid #a3ea2a',
          padding: '60px 0 32px',
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: '0 auto',
            padding: '0 24px',
          }}
        >
          {/* Top grid */}
          <div
            className="footer-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: '2fr 1fr 1fr 1fr',
              gap: 48,
              marginBottom: 48,
              paddingBottom: 48,
              borderBottom: '1px solid rgba(229,224,213,0.1)',
            }}
          >
            {/* Brand column */}
            <div>
              <Link
                href="/"
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 15,
                  color: '#f8fafc',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 20,
                }}
              >
                <span style={{ color: '#a3ea2a' }}>&gt;</span>
                FOD
              </Link>

              <p
                style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 12,
                  color: '#94a3b8',
                  lineHeight: 2,
                  marginBottom: 24,
                  maxWidth: 280,
                }}
              >
                Fallacy Of Devs — Multiplayer social deduction coding game. Code together. Find the imposter. Trust no one.
              </p>

              {/* Real contact link only — placeholder social links removed */}
              <Link
                href="/contact"
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#a3ea2a',
                  border: '2px solid #a3ea2a',
                  padding: '6px 12px',
                  textDecoration: 'none',
                  boxShadow: '2px 2px 0 rgba(163, 234, 42, 0.35)',
                  display: 'inline-block',
                }}
              >
                CONTACT US
              </Link>
            </div>

            {/* Link columns */}
            {Object.entries(FOOTER_LINKS).map(([section, links]) => (
              <div key={section}>
                <div
                  style={{
                    fontFamily: "'Press Start 2P', monospace",
                    fontSize: 8,
                    color: '#a3ea2a',
                    marginBottom: 20,
                    letterSpacing: '0.15em',
                  }}
                >
                  {section}
                </div>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: 12, listStyle: 'none', padding: 0, margin: 0 }}>
                  {links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith('/lobby') || link.href.startsWith('/login') ? (
                        <button
                          onClick={() => triggerCinematic(link.href)}
                          style={{
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 12,
                            color: '#94a3b8',
                            textDecoration: 'none',
                            transition: 'color 0.2s',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLElement).style.color = '#f8fafc';
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLElement).style.color = '#94a3b8';
                          }}
                        >
                          {link.label}
                        </button>
                      ) : (
                        <Link
                          href={link.href}
                          style={{
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 12,
                            color: '#94a3b8',
                            textDecoration: 'none',
                            transition: 'color 0.2s',
                            display: 'block',
                          }}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLElement).style.color = '#f8fafc';
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLElement).style.color = '#94a3b8';
                          }}
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Bottom row */}
          <div
            className="footer-bottom"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div
              style={{
                fontFamily: "'Press Start 2P', monospace",
                fontSize: 7,
                color: '#64748b',
                letterSpacing: '0.06em',
              }}
            >
              © 2026 FOD (FALLACY OF DEVS). ALL RIGHTS RESERVED.
            </div>

            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#64748b',
                }}
              >
                v0.3.0 · PRE-LAUNCH
              </span>
              <span
                style={{
                  fontFamily: "'Press Start 2P', monospace",
                  fontSize: 7,
                  color: '#a3ea2a',
                  border: '2px solid #a3ea2a',
                  padding: '4px 10px',
                  boxShadow: '2px 2px 0 rgba(163, 234, 42, 0.28)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                ■ IN ACTIVE DEVELOPMENT
              </span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
