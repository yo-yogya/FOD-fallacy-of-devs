'use client';
import { useEffect, useState } from 'react';

type WarmupStatus = 'checking' | 'ready' | 'waking';

/**
 * Sends a non-blocking /health ping on mount so sleeping Render free-tier backends
 * begin waking before the user submits login, room creation, or matchmaking actions.
 */
export function useServerWarmup() {
  const [status, setStatus] = useState<WarmupStatus>('checking');

  useEffect(() => {
    let active = true;
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
    const healthUrl = `${apiBase.replace(/\/api\/?$/, '')}/health`;

    const slowTimer = setTimeout(() => {
      if (active) setStatus((prev) => (prev === 'checking' ? 'waking' : prev));
    }, 1500);

    const controller = new AbortController();
    fetch(healthUrl, { method: 'GET', signal: controller.signal })
      .then(() => {
        if (active) setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus((prev) => (prev === 'ready' ? 'ready' : 'waking'));
      })
      .finally(() => {
        clearTimeout(slowTimer);
      });

    return () => {
      active = false;
      clearTimeout(slowTimer);
      controller.abort();
    };
  }, []);

  return status;
}
