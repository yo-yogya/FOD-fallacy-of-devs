import React from 'react';
import Navbar from './Navbar';
import Footer from './Footer';

interface LegalPageLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
}

export default function LegalPageLayout({
  children,
  title,
  subtitle,
  badge = 'LEGAL',
}: LegalPageLayoutProps) {
  return (
    <div style={{ background: '#161e2d', minHeight: '100vh' }}>
      <Navbar />
      <main style={{ maxWidth: 900, margin: '0 auto', padding: '100px 24px 80px' }}>
        {/* Page header */}
        <div style={{ marginBottom: 48 }}>
          <div
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 8,
              color: '#a3ea2a',
              border: '2px solid #a3ea2a',
              padding: '4px 10px',
              display: 'inline-block',
              marginBottom: 16,
              letterSpacing: '0.15em',
              background: 'rgba(163, 234, 42, 0.08)',
            }}
          >
            {badge}
          </div>
          <h1
            style={{
              fontFamily: "'Press Start 2P', monospace",
              fontSize: 'clamp(14px, 2vw, 22px)',
              color: '#f8fafc',
              lineHeight: 1.6,
              marginBottom: 12,
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              style={{
                fontFamily: "'Space Mono', monospace",
                fontSize: 14,
                color: '#cbd5e1',
                lineHeight: 1.7,
              }}
            >
              {subtitle}
            </p>
          )}
        </div>

        {/* Content card */}
        <div
          style={{
            background: '#1b263b',
            border: '3px solid #334155',
            boxShadow: '4px 4px 0 #080d17',
            padding: '40px 48px',
          }}
        >
          <div className="legal-content">{children}</div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
