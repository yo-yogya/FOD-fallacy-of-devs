'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import { WinnerBanner } from '@/components/results/WinnerBanner';
import { PlayerStatCard } from '@/components/results/PlayerStatCard';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api } from '@/lib/api';
import { GameState } from '@/types/game';

interface Props {
  params: { roomId: string };
}

export default function ResultsPage({ params }: Props) {
  const { roomId } = params;
  const { data: session, status } = useSession();
  const router = useRouter();
  const { game, myRole, reset, setGame } = useGameStore();
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sessionUser = session as ({ accessToken?: string; user?: { id?: string } } | null);
  const token = sessionUser?.accessToken;
  const myUserId = sessionUser?.user?.id ?? '';

  useEffect(() => {
    const existing = useGameStore.getState().game;
    if (existing && existing.roomCode === roomId && existing.winner) return;
    if (status === 'loading') return;
    if (!token) {
      setFetchError('Sign in to view match results.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFetchError(null);

    api
      .get<GameState>(`/games/${roomId}`, token)
      .then((fetched) => {
        if (cancelled) return;
        setLoading(false);
        if (fetched && fetched.winner) {
          setGame(fetched);
        } else {
          setFetchError('This match has not finished or has been reset for a new round.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setFetchError(err instanceof Error ? err.message : 'Results not found');
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, status, token, setGame]);

  if (loading) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center">
        <LoadingSpinner size={40} />
      </div>
    );
  }

  if (fetchError && (!game || !game.winner)) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center p-4">
        <div className="game-panel p-6 max-w-sm w-full text-center space-y-4">
          <p className="pixel-font text-xs" style={{ color: '#fb7185' }}>RESULTS UNAVAILABLE</p>
          <p className="text-sm font-mono" style={{ color: 'var(--text-secondary)' }}>{fetchError}</p>
          <Button size="md" className="w-full" onClick={() => { reset(); router.push('/lobby'); }}>
            ← Back to Lobby
          </Button>
        </div>
      </div>
    );
  }

  if (!game || !game.winner) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center">
        <LoadingSpinner size={40} />
      </div>
    );
  }

  const resolvedRole = myRole ?? game.players.find((p) => p.userId === myUserId)?.role ?? null;

  const handlePlayAgain = () => {
    reset();
    router.push('/lobby');
  };

  return (
    <main className="pixel-bg min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <WinnerBanner winner={game.winner} myRole={resolvedRole} />

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="space-y-3 mt-8"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider mb-4" style={{ color: 'var(--text-muted)' }}>
            Player Results
          </h2>
          {game.players.map((player, i) => {
            const isWinner =
              (game.winner === 'good-coders' && player.role === 'good-coder') ||
              (game.winner === 'imposters' && player.role === 'imposter');
            const xp = 50 + player.tasksCompleted.length * 15 + (isWinner ? 100 : 0);
            return (
              <PlayerStatCard
                key={player.userId}
                player={player}
                isWinner={isWinner}
                tasksCompleted={player.tasksCompleted.length}
                xpEarned={xp}
                index={i}
              />
            );
          })}
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="flex gap-3 mt-8"
        >
          <Button size="lg" className="flex-1" onClick={handlePlayAgain}>
            Play Again
          </Button>
          <Button size="lg" variant="secondary" onClick={() => router.push('/lobby')}>
            Lobby
          </Button>
        </motion.div>
      </div>
    </main>
  );
}
