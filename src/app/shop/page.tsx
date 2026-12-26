'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/Badge';
import { api } from '@/lib/api';
import { COSMETIC_CATALOG, CosmeticItem } from '@/lib/cosmetics';
import { UserProfile } from '@/types/user';

export default function ShopPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const token = (session as { accessToken?: string } | null)?.accessToken;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!token) {
      setProfile(null);
      return;
    }
    api.get<UserProfile>('/users/me', token).then(setProfile).catch(() => {});
  }, [token]);

  async function handleEquip(item: CosmeticItem) {
    if (!token) {
      router.push('/login?callbackUrl=/shop');
      return;
    }
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await api.patch<{
        cosmetics: UserProfile['cosmetics'];
        stats: UserProfile['stats'];
      }>('/users/cosmetics', { itemId: item.id }, token);
      setProfile((prev) => (prev ? { ...prev, cosmetics: res.cosmetics, stats: res.stats } : prev));
      setFeedback({ ok: true, text: `Equipped ${item.name}!` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not unlock cosmetic.',
      });
    } finally {
      setBusyId(null);
    }
  }

  const currentXp = profile?.stats?.xp ?? 0;
  const currentLevel = profile?.stats?.level ?? 1;

  return (
    <main className="pixel-bg min-h-screen py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <button
            onClick={() => router.back()}
            className="text-sm flex items-center gap-1 hover:underline"
            style={{ color: 'var(--text-muted)' }}
          >
            ← Back
          </button>
          {profile ? (
            <div className="flex items-center gap-3">
              <Badge variant="green">Lv {currentLevel} · {currentXp} XP</Badge>
              <Link
                href="/profile"
                className="pixel-btn pixel-btn-light py-1 px-3"
                style={{ fontSize: '9px' }}
              >
                PROFILE
              </Link>
            </div>
          ) : (
            <Link
              href="/login?callbackUrl=/shop"
              className="pixel-btn pixel-btn-blue py-1 px-3"
              style={{ fontSize: '9px' }}
            >
              SIGN IN TO UNLOCK
            </Link>
          )}
        </div>

        <div className="mb-8">
          <h1 className="text-3xl font-black gradient-text">Armory &amp; Cosmetics</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Unlock milestone skins and emblems as you earn XP in matches — zero XP spent, purely cosmetic.
          </p>
        </div>

        {feedback && (
          <div
            className="mb-6 px-4 py-3 text-xs font-mono"
            style={{
              background: feedback.ok ? 'rgba(163, 234, 42, 0.12)' : 'rgba(235, 0, 55, 0.12)',
              border: `2px solid ${feedback.ok ? '#a3ea2a' : '#fb7185'}`,
              color: feedback.ok ? '#a3ea2a' : '#fda4af',
            }}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {COSMETIC_CATALOG.map((item, i) => {
            const isSkin = item.slot === 'skin';
            const ownedList = isSkin
              ? (profile?.cosmetics?.ownedSkins ?? ['default'])
              : (profile?.cosmetics?.ownedHats ?? ['none']);
            const selectedId = isSkin
              ? (profile?.cosmetics?.selectedSkin ?? 'default')
              : (profile?.cosmetics?.selectedHat ?? 'none');
            const isEquipped = Boolean(profile) && selectedId === item.id;
            const isUnlocked = Boolean(profile) && (item.requiredXp === 0 || ownedList.includes(item.id) || currentXp >= item.requiredXp);
            const xpMissing = Math.max(0, item.requiredXp - currentXp);
            const isBusy = busyId === item.id;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="game-panel p-4 flex flex-col justify-between text-center"
                style={{ borderColor: isEquipped ? '#a3ea2a' : undefined }}
              >
                <div>
                  <p className="text-4xl mb-3">{item.icon}</p>
                  <p className="font-semibold text-sm mb-1">{item.name}</p>
                  <Badge variant={isSkin ? 'blue' : 'gray'} className="mb-2">{item.category}</Badge>
                  <p className="text-xs mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {item.description}
                  </p>
                </div>

                {status !== 'authenticated' || !profile ? (
                  <button
                    onClick={() => router.push('/login?callbackUrl=/shop')}
                    className="pixel-btn pixel-btn-light w-full py-2"
                    style={{ fontSize: '9px' }}
                  >
                    {item.requiredXp === 0 ? 'Starter' : `${item.requiredXp} XP`}
                  </button>
                ) : isEquipped ? (
                  <div
                    className="w-full py-2 text-xs font-bold"
                    style={{
                      background: 'rgba(163, 234, 42, 0.14)',
                      color: '#a3ea2a',
                      border: '2px solid #a3ea2a',
                    }}
                  >
                    ✓ EQUIPPED
                  </div>
                ) : isUnlocked ? (
                  <button
                    onClick={() => void handleEquip(item)}
                    disabled={isBusy}
                    className="pixel-btn pixel-btn-blue w-full py-2"
                    style={{ fontSize: '9px', opacity: isBusy ? 0.65 : 1 }}
                  >
                    {isBusy ? 'SAVING...' : ownedList.includes(item.id) || item.requiredXp === 0 ? 'EQUIP' : 'UNLOCK & EQUIP'}
                  </button>
                ) : (
                  <div
                    className="w-full py-2 text-xs font-mono"
                    style={{
                      background: 'var(--bg-hover)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    🔒 {item.requiredXp} XP ({xpMissing} more)
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        <p className="text-center text-xs mt-10 font-mono" style={{ color: 'var(--text-muted)' }}>
          FOD is 100% free to play — milestone cosmetics never grant gameplay advantages.
        </p>
      </div>
    </main>
  );
}
