'use client';
import { useEffect, useRef } from 'react';
import { AppSocket } from '@/lib/socket';
import { useGameStore } from '@/store/gameStore';
import { useEditorStore } from '@/store/editorStore';
import { useChatStore } from '@/store/chatStore';
import { useMeetingStore } from '@/store/meetingStore';
import type { GameState, MainTestCaseState, PlayerState } from '@/types/game';

export function useGameEvents(socket: AppSocket | null, roomCode: string) {
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!socket || !roomCode) return;

    const gameStore = useGameStore.getState();
    const editorStore = useEditorStore.getState();
    const chatStore = useChatStore.getState();
    const meetingStore = useMeetingStore.getState();

    // Clear stale room/chat/meeting state whenever joining a different room.
    if (gameStore.game && gameStore.game.roomCode !== roomCode) {
      gameStore.reset();
      chatStore.clear();
      meetingStore.endMeeting();
    } else {
      gameStore.setRoomError(null);
    }
    socket.emit('room:join', { roomCode });

    const onRoomState = (game: GameState) => {
      useGameStore.getState().setGame(game);
      const connectedUserIds = new Set(game.players.filter((p) => p.isConnected).map((p) => p.userId));
      const currentCursors = useEditorStore.getState().cursors;
      currentCursors.forEach((_, cUserId) => {
        if (!connectedUserIds.has(cUserId)) {
          useEditorStore.getState().removeCursor(cUserId);
        }
      });

      if (game.phase === 'waiting' || game.phase === 'role-reveal') {
        useEditorStore.getState().setInitialCode(
          game.sharedCode ?? '',
          game.editorVersion ?? 0,
          game.protectedRanges ?? []
        );
      }
    };

    const onRoomError = ({ message }: { message: string }) => {
      useGameStore.getState().setRoomError(message);
    };

    const onPlayerJoined = (player: Partial<PlayerState> & { userId: string }) => {
      useGameStore.getState().addPlayer(player);
    };

    const onPlayerLeft = ({ userId }: { userId: string }) => {
      useGameStore.getState().removePlayer(userId);
      useEditorStore.getState().removeCursor(userId);
    };

    const onPlayerDisconnected = ({ userId }: { userId: string }) => {
      useGameStore.getState().removePlayer(userId);
      useEditorStore.getState().removeCursor(userId);
    };

    const onReadyUpdate = ({ userId }: { userId: string }) => {
      useGameStore.getState().setPlayerReady(userId);
    };

    const onSettingsUpdated = ({ settings }: { settings: GameState['settings'] }) => {
      useGameStore.getState().setSettings(settings);
    };

    const onRoleReveal = ({ role, color }: { role: string; color: string }) => {
      useGameStore.getState().setMyRole(role as 'good-coder' | 'imposter', color);
    };

    const onPhaseChange = ({ phase, game }: { phase: string; game?: GameState }) => {
      useGameStore.getState().updatePhase(phase as GameState['phase']);
      if (game) {
        useGameStore.getState().setGame(game);
      }
      if (phase === 'in-progress') {
        socket.emit('editor:request-state', { roomCode });
      }
    };

    const onTimerTick = ({ remainingMs }: { remainingMs: number }) => {
      useGameStore.getState().updateTimer(remainingMs);
    };

    const onGameEnd = ({ winner, game }: { winner: 'good-coders' | 'imposters'; game?: GameState }) => {
      if (lockTimerRef.current) {
        clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
      const store = useGameStore.getState();
      store.setLocked(false);
      if (game) {
        store.setGame(game);
      }
      store.setWinner(winner);
      store.updatePhase('results');
      useMeetingStore.getState().endMeeting();
    };

    const onCursorUpdate = (cursor: { userId: string; line: number; column: number; color: string; displayName: string }) => {
      useEditorStore.getState().updateCursor(cursor);
    };

    const onTestResults = ({ testCases }: { testCases: MainTestCaseState[] }) => {
      useGameStore.getState().updateTestCases(testCases);
    };

    const onProtectedViolation = ({ message }: { message: string }) => {
      useChatStore.getState().addSystemMessage({ type: 'system', message: `🔒 ${message}`, timestamp: Date.now() });
    };

    const onTaskCompleted = ({ taskId, completedBy, sharedProgress }: { taskId: string; completedBy: string; sharedProgress: number }) => {
      useGameStore.getState().completeTask(taskId, completedBy);
      useGameStore.getState().updateProgress(sharedProgress);
    };

    const onProgressUpdate = ({ sharedProgress }: { sharedProgress: number }) => {
      useGameStore.getState().updateProgress(sharedProgress);
    };

    const onKeyboardLocked = ({ durationMs }: { durationMs: number }) => {
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
      useGameStore.getState().setLocked(true);
      lockTimerRef.current = setTimeout(() => {
        lockTimerRef.current = null;
        useGameStore.getState().setLocked(false);
      }, durationMs);
    };

    const onChatMessage = (msg: { messageId: string; userId: string; displayName: string; message: string; color: string; timestamp: number }) => {
      useChatStore.getState().addMessage(msg);
    };

    const onChatClear = () => {
      useChatStore.getState().clear();
    };

    const onChatSystem = (msg: { type: 'leave' | 'join' | 'system'; message: string; timestamp: number }) => {
      useChatStore.getState().addSystemMessage(msg);
    };

    const onMeetingStart = ({ meetingId, calledBy, calledByName, discussionMs, votingMs }: {
      meetingId: string; calledBy: string; calledByName: string; discussionMs?: number; votingMs?: number;
    }) => {
      if (lockTimerRef.current) {
        clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
      useGameStore.getState().setLocked(false);
      useMeetingStore.getState().startMeeting({
        meetingId,
        calledBy,
        calledByName,
        discussionMs: discussionMs ?? 60000,
        votingMs: votingMs ?? 30000,
      });
      useGameStore.getState().updatePhase('meeting');
    };

    const onMeetingPhaseChange = ({ phase }: { phase: string }) => {
      useMeetingStore.getState().setPhase(phase as 'discussion' | 'voting' | 'results');
      if (phase === 'voting') useGameStore.getState().updatePhase('voting');
    };

    const onMeetingVoteCast = ({ voterId }: { voterId: string }) => {
      useMeetingStore.getState().markVoted(voterId);
    };

    const onMeetingResults = ({ tally, ejected, wasTie }: {
      tally: Record<string, number>;
      ejected: { userId: string; displayName: string; role: string; wasImposter: boolean } | null;
      wasTie: boolean;
    }) => {
      useMeetingStore.getState().setResults({ tally, ejected, wasTie });
      if (ejected) useGameStore.getState().markPlayerAlive(ejected.userId, false);
    };

    const onMeetingEnd = () => {
      useMeetingStore.getState().endMeeting();
      useGameStore.getState().updatePhase('in-progress');
    };

    socket.on('room:state', onRoomState);
    socket.on('room:error', onRoomError);
    socket.on('room:player-joined', onPlayerJoined);
    socket.on('room:player-left', onPlayerLeft);
    socket.on('room:player-disconnected', onPlayerDisconnected);
    socket.on('room:ready-update', onReadyUpdate);
    socket.on('room:settings-updated', onSettingsUpdated);
    socket.on('game:role-reveal', onRoleReveal);
    socket.on('game:phase-change', onPhaseChange);
    socket.on('game:timer-tick', onTimerTick);
    socket.on('game:end', onGameEnd);
    socket.on('editor:cursor-update', onCursorUpdate);
    socket.on('editor:test-results', onTestResults);
    socket.on('editor:protected-violation', onProtectedViolation);
    socket.on('task:completed', onTaskCompleted);
    socket.on('task:progress-update', onProgressUpdate);
    socket.on('imposter:keyboard-locked', onKeyboardLocked);
    socket.on('chat:message', onChatMessage);
    socket.on('chat:clear', onChatClear);
    socket.on('chat:system', onChatSystem);
    socket.on('meeting:start', onMeetingStart);
    socket.on('meeting:phase-change', onMeetingPhaseChange);
    socket.on('meeting:vote-cast', onMeetingVoteCast);
    socket.on('meeting:results', onMeetingResults);
    socket.on('meeting:end', onMeetingEnd);

    // Silence unused-variable lint while keeping store imports exercised
    void editorStore;
    void chatStore;
    void meetingStore;

    return () => {
      if (lockTimerRef.current) {
        clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
      const latestGame = useGameStore.getState().game;
      if (latestGame?.roomCode === roomCode && latestGame.phase === 'waiting') {
        socket.emit('room:leave', { roomCode });
        useGameStore.getState().reset();
      }
      socket.off('room:state', onRoomState);
      socket.off('room:error', onRoomError);
      socket.off('room:player-joined', onPlayerJoined);
      socket.off('room:player-left', onPlayerLeft);
      socket.off('room:player-disconnected', onPlayerDisconnected);
      socket.off('room:ready-update', onReadyUpdate);
      socket.off('room:settings-updated', onSettingsUpdated);
      socket.off('game:role-reveal', onRoleReveal);
      socket.off('game:phase-change', onPhaseChange);
      socket.off('game:timer-tick', onTimerTick);
      socket.off('game:end', onGameEnd);
      socket.off('editor:cursor-update', onCursorUpdate);
      socket.off('editor:test-results', onTestResults);
      socket.off('editor:protected-violation', onProtectedViolation);
      socket.off('task:completed', onTaskCompleted);
      socket.off('task:progress-update', onProgressUpdate);
      socket.off('imposter:keyboard-locked', onKeyboardLocked);
      socket.off('chat:message', onChatMessage);
      socket.off('chat:clear', onChatClear);
      socket.off('chat:system', onChatSystem);
      socket.off('meeting:start', onMeetingStart);
      socket.off('meeting:phase-change', onMeetingPhaseChange);
      socket.off('meeting:vote-cast', onMeetingVoteCast);
      socket.off('meeting:results', onMeetingResults);
      socket.off('meeting:end', onMeetingEnd);
    };
  }, [socket, roomCode]);
}
