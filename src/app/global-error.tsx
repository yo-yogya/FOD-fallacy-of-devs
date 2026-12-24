'use client';
import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <html>
      <body style={{ margin: 0, background: '#161e2d', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', color: '#f8fafc', fontFamily: 'monospace' }}>
          <p style={{ color: '#eb0037', marginBottom: 12 }}>CRITICAL ERROR</p>
          <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 20 }}>{error.message}</p>
          <button onClick={reset} style={{ border: '2px solid #a3ea2a', background: '#212c42', color: '#a3ea2a', padding: '8px 20px', cursor: 'pointer', fontFamily: 'monospace' }}>
            RELOAD
          </button>
        </div>
      </body>
    </html>
  );
}
