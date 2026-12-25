'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { WaitingRoom } from '@/components/lobby/WaitingRoom';
import { useSocket } from '@/hooks/useSocket';
import { useGameStore } from '@/store/gameStore';
import { useGameEvents } from '@/hooks/useGame';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { DirectJoinModal } from '@/components/game/DirectJoinModal';

interface Props {
  params: { roomId: string };
}

export default function WaitingRoomPage({ params }: Props) {
  const { roomId } = params;
  const { data: session, status } = useSession();
  const router = useRouter();
  const socket = useSocket();
  const { game, roomError, reset } = useGameStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useGameEvents(socket, roomId);

  const userId = (session?.user as { id?: string })?.id ?? '';

  // Navigate to game when phase changes into an active match
  useEffect(() => {
    if (
      game?.phase === 'role-reveal' ||
      game?.phase === 'in-progress' ||
      game?.phase === 'meeting' ||
      game?.phase === 'voting'
    ) {
      router.push(`/game/${roomId}`);
    }
  }, [game?.phase, roomId, router]);

  const handleReady = () => {
    socket?.emit('room:player-ready', { roomCode: roomId });
  };

  const handleForceStart = () => {
    socket?.emit('room:force-start', { roomCode: roomId });
  };

  const handleSettingsChange = (key: string, value: number) => {
    socket?.emit('room:update-settings', { roomCode: roomId, settings: { [key]: value } });
  };

  const me = game?.players.find((p) => p.userId === userId);
  const isReady = !!me?.readyToStart;
  // First connected player in the list is admin
  const isAdmin = !!game && game.players.find((p) => p.isConnected)?.userId === userId;

  if (!mounted || status === 'loading') {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center">
        <LoadingSpinner size={40} />
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <div className="pixel-bg min-h-screen">
        <DirectJoinModal />
      </div>
    );
  }

  if (roomError && !game) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center p-4">
        <div className="game-panel p-6 max-w-sm w-full text-center space-y-4">
          <p className="pixel-font text-xs" style={{ color: '#b91c1c' }}>ROOM ERROR</p>
          <p className="text-sm font-mono" style={{ color: 'var(--text-secondary)' }}>{roomError}</p>
          <button
            onClick={() => { reset(); router.push('/play'); }}
            className="pixel-btn pixel-btn-blue w-full py-3"
            style={{ fontSize: '10px' }}
          >
            ← BACK TO PLAY
          </button>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center">
        <LoadingSpinner size={40} />
      </div>
    );
  }

  return (
    <main className="pixel-bg min-h-screen flex items-start justify-center p-4 md:p-6 md:items-center overflow-y-auto">
      <WaitingRoom
        game={game}
        myUserId={userId}
        onReady={handleReady}
        onForceStart={handleForceStart}
        onSettingsChange={handleSettingsChange}
        isReady={isReady}
        isAdmin={isAdmin}
      />
    </main>
  );
}
