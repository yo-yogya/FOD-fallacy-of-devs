'use client';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { AppSocket } from '@/lib/socket';

const COOLDOWN_MS = 60000;

interface Props {
  onCall: () => void;
  disabled?: boolean;
  socket?: AppSocket | null;
}

export function EmergencyButton({ onCall, disabled, socket }: Props) {
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  // Sync cooldown with server meeting events
  useEffect(() => {
    if (!socket) return;
    const onCooldown = ({ remainingMs }: { remainingMs: number }) => {
      setCooldownRemaining(Math.max(0, remainingMs));
    };
    const onMeetingStart = ({ cooldownMs }: { cooldownMs?: number }) => {
      setCooldownRemaining(cooldownMs ?? COOLDOWN_MS);
    };
    socket.on('meeting:cooldown', onCooldown);
    socket.on('meeting:start', onMeetingStart);
    return () => {
      socket.off('meeting:cooldown', onCooldown);
      socket.off('meeting:start', onMeetingStart);
    };
  }, [socket]);

  // Count down the local cooldown every second
  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const t = setTimeout(() => setCooldownRemaining((c) => Math.max(0, c - 1000)), 1000);
    return () => clearTimeout(t);
  }, [cooldownRemaining]);

  const onCooldown = cooldownRemaining > 0;
  const isDisabled = onCooldown || !!disabled;
  const secsLeft = Math.ceil(cooldownRemaining / 1000);

  const handle = () => {
    if (isDisabled) return;
    onCall();
    setCooldownRemaining(COOLDOWN_MS);
  };

  return (
    <motion.button
      whileHover={!isDisabled ? { opacity: 0.9 } : {}}
      whileTap={!isDisabled ? { scale: 0.98 } : {}}
      onClick={handle}
      disabled={isDisabled}
      className="flex items-center gap-2 px-3.5 py-1.5 rounded-full font-bold text-xs transition-all tracking-wide"
      style={{
        background: isDisabled ? 'var(--bg-hover)' : 'rgba(235, 0, 55, 0.16)',
        border: `1px solid ${isDisabled ? '#334155' : 'rgba(235, 0, 55, 0.45)'}`,
        color: isDisabled ? 'var(--text-muted)' : '#fda4af',
        boxShadow: 'none',
        textShadow: 'none',
      }}
    >
      <span className="text-sm">🚨</span>
      <span suppressHydrationWarning>{onCooldown ? `Meeting (${secsLeft}s)` : 'Emergency Meeting'}</span>
    </motion.button>
  );
}
