import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'FOD (Fallacy Of Devs) — Multiplayer Social Deduction Coding Game';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Sitewide default Open Graph / Twitter card image (raster PNG, generated at the edge).
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          backgroundColor: '#161e2d',
          backgroundImage:
            'linear-gradient(rgba(163,234,42,0.08) 2px, transparent 2px), linear-gradient(90deg, rgba(163,234,42,0.08) 2px, transparent 2px)',
          backgroundSize: '48px 48px',
          padding: '72px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: 4,
            color: '#a3ea2a',
            marginBottom: 28,
          }}
        >
          {'>'} FOD · FALLACY OF DEVS
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1.05,
            color: '#f8fafc',
          }}
        >
          One of your teammates
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1.05,
            color: '#f8fafc',
          }}
        >
          is&nbsp;<span style={{ color: '#eb0037' }}>lying.</span>
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 34,
            color: '#cbd5e1',
            marginTop: 36,
          }}
        >
          A multiplayer social deduction coding game · 4–8 players
        </div>
      </div>
    ),
    { ...size }
  );
}
