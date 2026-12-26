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

  useEffect(() => {
    const active = useGameStore.getState().game;
    if (active && active.roomCode !== roomId) {
      reset();
    }
  }, [roomId, reset]);

  useGameEvents(socket, roomId);

  const activeGame = game?.roomCode === roomId ? game : null;
  const userId = (session?.user as { id?: string })?.id ?? '';

  // Navigate to game when phase changes into an active match
  useEffect(() => {
    if (
      activeGame?.phase === 'role-reveal' ||
      activeGame?.phase === 'in-progress' ||
      activeGame?.phase === 'meeting' ||
      activeGame?.phase === 'voting'
    ) {
      router.push(`/game/${roomId}`);
    }
  }, [activeGame?.phase, roomId, router]);

  const handleReady = () => {
    socket?.emit('room:player-ready', { roomCode: roomId });
  };

  const handleForceStart = () => {
    socket?.emit('room:force-start', { roomCode: roomId });
  };

  const handleSettingsChange = (key: string, value: number) => {
    socket?.emit('room:update-settings', { roomCode: roomId, settings: { [key]: value } });
  };

  const handleLeaveRoom = () => {
    if (socket && activeGame?.phase === 'waiting') {
      socket.emit('room:leave', { roomCode: roomId });
    }
    reset();
    router.push('/play');
  };

  const me = activeGame?.players.find((p) => p.userId === userId);
  const isReady = !!me?.readyToStart;
  // First connected player in the list is admin
  const isAdmin = !!activeGame && activeGame.players.find((p) => p.isConnected)?.userId === userId;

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

  if (roomError && !activeGame) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center p-4">
        <div className="game-panel p-6 max-w-sm w-full text-center space-y-4">
          <p className="pixel-font text-xs" style={{ color: '#fb7185' }}>ROOM ERROR</p>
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

  if (!activeGame) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center">
        <LoadingSpinner size={40} />
      </div>
    );
  }

  return (
    <main className="pixel-bg min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-6 py-3 bg-[#212c42] border-b-[3px] border-[#334155]">
        <button
          onClick={handleLeaveRoom}
          className="pixel-btn pixel-btn-light py-1 px-3"
          style={{ fontSize: '9px' }}
        >
          ← LEAVE ROOM
        </button>
        <span className="pixel-font text-xs" style={{ color: 'var(--text-muted)' }}>
          LOBBY: <span style={{ color: 'var(--accent-blue)' }}>{roomId}</span>
        </span>
      </header>
      <div className="flex-1 flex items-start justify-center p-4 md:p-6 md:items-center overflow-y-auto">
        <WaitingRoom
          game={activeGame}
          myUserId={userId}
          roomError={roomError}
          onReady={handleReady}
          onForceStart={handleForceStart}
          onSettingsChange={handleSettingsChange}
          isReady={isReady}
          isAdmin={isAdmin}
        />
      </div>
    </main>
  );
}
