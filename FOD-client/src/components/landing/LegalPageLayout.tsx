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
          <style>{`
            .legal-content h2 {
              font-family: 'Press Start 2P', monospace;
              font-size: 11px;
              color: #f8fafc;
              margin: 32px 0 14px;
              line-height: 1.7;
              padding-bottom: 8px;
              border-bottom: 2px solid #2b3954;
            }
            .legal-content h2:first-child { margin-top: 0; }
            .legal-content p {
              font-family: 'Space Mono', monospace;
              font-size: 13px;
              color: #cbd5e1;
              line-height: 1.9;
              margin-bottom: 16px;
            }
            .legal-content ul {
              margin: 0 0 16px 24px;
            }
            .legal-content li {
              font-family: 'Space Mono', monospace;
              font-size: 13px;
              color: #cbd5e1;
              line-height: 1.9;
              margin-bottom: 6px;
            }
            .legal-content strong { color: #f8fafc; font-weight: 700; }
            .legal-content a { color: #a3ea2a; text-decoration: underline; }
            .legal-content a:hover { color: #bef264; }
            .legal-content table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
              font-family: 'Space Mono', monospace;
              font-size: 12px;
            }
            .legal-content th {
              background: #212c42;
              color: #a3ea2a;
              padding: 10px 14px;
              text-align: left;
              font-family: 'Press Start 2P', monospace;
              font-size: 7px;
            }
            .legal-content td {
              padding: 10px 14px;
              color: #cbd5e1;
              border-bottom: 1px solid #2b3954;
            }
            .legal-content tr:nth-child(even) td { background: rgba(163, 234, 42, 0.04); }
          `}</style>
          <div className="legal-content">{children}</div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
