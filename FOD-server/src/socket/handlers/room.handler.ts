import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/socketAuth';
import * as gameService from '../../services/game.service';
import { endGame } from '../../services/game.service';
import * as sessionManager from '../../services/sessionManager.service';
import { Game } from '../../models/Game.model';
import { User } from '../../models/User.model';
import { clearYDoc, getOrCreateYDoc, encodeRoomYDocState } from './editor.handler';
import { clearMeetingState, checkEarlyVoteCompletion } from './meeting.handler';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

// Reconnect grace window: when a socket drops for any reason other than an
// explicit `room:leave`, we hold off on marking the player eliminated for a
// short while. If they rejoin (refresh, wifi blip, tab reload) within this
// window the disconnect never surfaces as a leave event and they step right
// back into their seat. If the window expires, the normal leave/end-game
// logic runs.
const RECONNECT_GRACE_MS = 5000;
type PendingLeave = { timer: ReturnType<typeof setTimeout>; socket: AuthenticatedSocket; roomCode: string };
// Keyed by `${roomCode}:${userId}` so a single user can have at most one
// pending leave across all their past sockets (reconnection would replace it).
const pendingLeaves = new Map<string, PendingLeave>();
const roomLaunchTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
const roomGameIntervals = new Map<string, ReturnType<typeof setInterval>>();

function clearRoomTimers(roomCode: string): void {
  const lt = roomLaunchTimeouts.get(roomCode);
  if (lt) {
    clearTimeout(lt);
    roomLaunchTimeouts.delete(roomCode);
  }
  const gi = roomGameIntervals.get(roomCode);
  if (gi) {
    clearInterval(gi);
    roomGameIntervals.delete(roomCode);
  }
}

function pendingKey(roomCode: string, userId: string): string {
  return `${roomCode}:${userId}`;
}

function clearPendingLeave(roomCode: string, userId: string): boolean {
  const key = pendingKey(roomCode, userId);
  const existing = pendingLeaves.get(key);
  if (!existing) return false;
  clearTimeout(existing.timer);
  pendingLeaves.delete(key);
  return true;
}

// Single chokepoint for "player leaving" — explicit `room:leave` and the tail
// end of the grace window both route through here so the chat message + state
// updates fire exactly once per socket.
async function announceAndHandleLeave(
  io: Server,
  socket: AuthenticatedSocket,
  roomCode: string
): Promise<void> {
  if (socket.data.leaveAnnounced) return;
  socket.data.leaveAnnounced = true;

  if (sessionManager.consumeTakeoverFlag(socket.id)) {
    logger.info(`${socket.displayName} socket ${socket.id} superseded by newer session — no leave broadcast`);
    return;
  }

  const game = gameService.getLiveGame(roomCode);
  const leaver = game?.players.find((p) => p.socketId === socket.id);

  if (game && !leaver) {
    const stillConnected = game.players.find((p) => p.userId === socket.userId && p.isConnected);
    if (stillConnected) {
      logger.info(`${socket.displayName} socket ${socket.id} orphaned (seat held by newer socket) — no leave broadcast`);
      return;
    }
  }

  // While still in waiting lobby, remove the leaving player so slots free up
  // and admin privileges pass cleanly to the next connected player.
  if (game && game.phase === 'waiting') {
    const updated = await gameService.removePlayerFromWaitingRoom(roomCode, socket.userId);
    io.to(roomCode).emit('room:player-left', { userId: socket.userId });
    if (updated) {
      io.to(roomCode).emit('room:state', gameService.sanitizeGame(updated));
    }
    logger.info(`${socket.displayName} left waiting room ${roomCode}`);
    return;
  }

  gameService.markPlayerDisconnected(roomCode, socket.id);

  io.to(roomCode).emit('room:player-left', { userId: socket.userId });
  io.to(roomCode).emit('chat:system', {
    type: 'leave',
    message: `${socket.displayName} left the game`,
    timestamp: Date.now(),
  });
  logger.info(`${socket.displayName} left room ${roomCode}`);

  // End-game check: applies during any active gameplay phase
  const isActivePhase =
    game &&
    (game.phase === 'role-reveal' ||
      game.phase === 'in-progress' ||
      game.phase === 'meeting' ||
      game.phase === 'voting');
  if (!isActivePhase || !leaver) return;

  const result = gameService.handlePlayerLeave(roomCode, socket.userId);
  if (!result) return;

  io.to(roomCode).emit('task:progress-update', { sharedProgress: result.sharedProgress });

  if (result.gameOver && result.winner) {
    clearRoomTimers(roomCode);
    clearMeetingState(roomCode);
    try { await endGame(roomCode, result.winner); } catch (err) { logger.error('endGame on leave failed', err as Error); }
    io.to(roomCode).emit('chat:system', {
      type: 'system',
      message: result.winner === 'good-coders'
        ? 'The imposter left or tasks reached 100% — good coders win!'
        : 'Too few good coders remain — imposters win!',
      timestamp: Date.now(),
    });
    io.to(roomCode).emit('game:end', { winner: result.winner });
  } else if (game.phase === 'voting') {
    checkEarlyVoteCompletion(io, roomCode);
  }
}

export function registerRoomHandlers(io: Server, socket: AuthenticatedSocket): void {
  socket.on('room:join', async ({ roomCode }: { roomCode: string }) => {
    const cancelled = clearPendingLeave(roomCode, socket.userId);

    const existingGame = await gameService.getOrLoadGame(roomCode);
    if (!existingGame) {
      socket.emit('room:error', { message: 'Room not found' });
      return;
    }

    const alreadyInRoom = existingGame.players.some((p) => p.userId === socket.userId);
    if (existingGame.phase !== 'waiting' && !alreadyInRoom) {
      socket.emit('room:error', { message: 'Game is already in progress' });
      return;
    }

    const userDoc = await User.findOne({ googleId: socket.userId }).select('cosmetics').lean().catch(() => null);
    const cosmetics = userDoc?.cosmetics
      ? { selectedSkin: userDoc.cosmetics.selectedSkin, selectedHat: userDoc.cosmetics.selectedHat }
      : { selectedSkin: 'default', selectedHat: 'none' };

    const game = await gameService.addPlayerToGame(
      roomCode,
      socket.userId,
      socket.id,
      socket.displayName,
      socket.avatarUrl,
      cosmetics
    );

    if (!game) {
      socket.emit('room:error', { message: 'Room not found or full' });
      return;
    }

    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.data.leaveAnnounced = false;

    // Broadcast sanitized state to all other players (roles hidden during active match)
    socket.to(roomCode).emit('room:state', gameService.sanitizeGame(game));
    // Unicast state to the joining/reconnecting socket with their own role preserved
    socket.emit('room:state', gameService.sanitizeGame(game, socket.userId));

    const me = game.players.find((p) => p.userId === socket.userId);
    if (me && game.phase !== 'waiting' && game.phase !== 'results') {
      socket.emit('game:role-reveal', { role: me.role, color: me.color });

      if (game.phase === 'meeting' || game.phase === 'voting') {
        const activeMtg = game.meetings[game.meetings.length - 1];
        if (activeMtg && activeMtg.phase !== 'results') {
          const caller = game.players.find((p) => p.userId === activeMtg.calledBy);
          socket.emit('meeting:start', {
            meetingId: activeMtg._id,
            calledBy: activeMtg.calledBy,
            calledByName: caller?.displayName ?? 'Player',
            phase: activeMtg.phase,
            discussionMs: activeMtg.discussionDurationMs,
            votingMs: activeMtg.votingDurationMs,
          });
          if (game.phase === 'voting') {
            socket.emit('meeting:phase-change', { meetingId: activeMtg._id, phase: 'voting' });
          }
        }
      }
    }

    if (cancelled) {
      io.to(roomCode).emit('chat:system', {
        type: 'system',
        message: `${socket.displayName} reconnected.`,
        timestamp: Date.now(),
      });
      logger.info(`${socket.displayName} reconnected to room ${roomCode} inside grace window`);
    } else {
      logger.info(`${socket.displayName} joined room ${roomCode}`);
    }
  });

  socket.on('room:leave', async ({ roomCode }: { roomCode: string }) => {
    clearPendingLeave(roomCode, socket.userId);
    await announceAndHandleLeave(io, socket, roomCode);
    socket.leave(roomCode);
  });

  socket.on('room:player-ready', ({ roomCode }: { roomCode: string }) => {
    const game = gameService.getLiveGame(roomCode);
    if (!game || game.phase !== 'waiting') return;

    const allReady = gameService.setPlayerReady(roomCode, socket.userId);
    io.to(roomCode).emit('room:ready-update', { userId: socket.userId, readyToStart: true });

    if (allReady) {
      const connectedCount = game.players.filter((p) => p.isConnected).length;
      if (connectedCount >= env.MIN_PLAYERS) {
        void launchGame(io, roomCode);
      }
    }
  });

  // Admin settings update
  socket.on('room:update-settings', ({
    roomCode,
    settings,
  }: {
    roomCode: string;
    settings: Partial<{ imposterCount: number; tasksPerPlayer: number; impostorCooldownMs: number; discussionTimeMs: number; votingTimeMs: number }>;
  }) => {
    const game = gameService.getLiveGame(roomCode);
    if (!game || game.phase !== 'waiting') return;
    const admin = game.players.find((p) => p.isConnected);
    if (admin?.userId !== socket.userId) return;
    const updated = gameService.updateGameSettings(roomCode, settings);
    if (!updated) return;
    io.to(roomCode).emit('room:settings-updated', { settings: updated });
  });

  // Admin force-start: first connected player can start regardless of ready state
  socket.on('room:force-start', ({ roomCode }: { roomCode: string }) => {
    const game = gameService.getLiveGame(roomCode);
    if (!game || game.phase !== 'waiting') return;

    const admin = game.players.find((p) => p.isConnected);
    if (admin?.userId !== socket.userId) {
      socket.emit('room:error', { message: 'Only the room admin can force-start' });
      return;
    }

    const connectedCount = game.players.filter((p) => p.isConnected).length;
    if (connectedCount < env.MIN_PLAYERS) {
      socket.emit('room:error', { message: `Need at least ${env.MIN_PLAYERS} players to start` });
      return;
    }

    void launchGame(io, roomCode);
    logger.info(`${socket.displayName} force-started room ${roomCode}`);
  });

  // Play Again: reset room back to waiting
  socket.on('room:reset', async ({ roomCode }: { roomCode: string }) => {
    clearRoomTimers(roomCode);
    clearMeetingState(roomCode);
    const game = gameService.resetGame(roomCode);
    if (!game) return;
    await clearYDoc(roomCode);
    await Game.findByIdAndUpdate(game._id, {
      phase: 'waiting',
      players: game.players,
      tasks: [],
      mainTestCases: [],
      meetings: [],
      sharedCode: '',
      sharedProgress: 0,
      editorVersion: 0,
      winner: null,
      endedAt: null,
      timer: game.timer,
      imposterActions: game.imposterActions,
    }).catch((err) => logger.error('Failed to persist resetGame', err));
    // Unicast only — don't broadcast to players still on the results screen
    socket.emit('room:state', gameService.sanitizeGame(game, socket.userId));
    logger.info(`${socket.displayName} reset room ${roomCode}`);
  });

  socket.on('disconnect', () => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) return;

    if (sessionManager.isTakeoverSocket(socket.id)) {
      void announceAndHandleLeave(io, socket, roomCode);
      return;
    }

    gameService.markPlayerDisconnected(roomCode, socket.id);
    io.to(roomCode).emit('room:player-disconnected', { userId: socket.userId });

    const key = pendingKey(roomCode, socket.userId);
    const existing = pendingLeaves.get(key);
    if (existing) clearTimeout(existing.timer);

    const timer = setTimeout(async () => {
      pendingLeaves.delete(key);
      const game = gameService.getLiveGame(roomCode);
      const player = game?.players.find((p) => p.userId === socket.userId);
      if (player?.isConnected) {
        logger.info(`${socket.displayName} reconnected before grace elapsed — no leave broadcast`);
        return;
      }
      await announceAndHandleLeave(io, socket, roomCode);
    }, RECONNECT_GRACE_MS);

    pendingLeaves.set(key, { timer, socket, roomCode });
    logger.info(`${socket.displayName} disconnected from ${roomCode} — grace window ${RECONNECT_GRACE_MS}ms`);
  });
}

async function launchGame(io: Server, roomCode: string): Promise<void> {
  clearRoomTimers(roomCode);
  clearMeetingState(roomCode);
  await clearYDoc(roomCode);

  const started = gameService.startGame(roomCode);
  if (!started) return;

  await getOrCreateYDoc(roomCode, started.sharedCode ?? '');

  io.to(roomCode).emit('chat:clear', { reason: 'new-game' });
  io.to(roomCode).emit('chat:system', {
    type: 'system',
    message: 'A new game has started.',
    timestamp: Date.now(),
  });

  io.to(roomCode).emit('game:phase-change', { phase: 'role-reveal' });

  started.players.forEach((player) => {
    const playerSocket = io.sockets.sockets.get(player.socketId);
    if (playerSocket) {
      playerSocket.emit('game:role-reveal', { role: player.role, color: player.color });
    }
  });

  const launchTimeout = setTimeout(async () => {
    roomLaunchTimeouts.delete(roomCode);
    const currentGame = gameService.getLiveGame(roomCode);
    if (!currentGame || currentGame.phase !== 'role-reveal') return;

    gameService.setGamePhase(roomCode, 'in-progress');
    const gameObj = gameService.sanitizeGame(currentGame) as any;
    if (gameObj && currentGame) {
      gameObj.settings = {
        imposterCount: currentGame.settings.imposterCount,
        tasksPerPlayer: currentGame.settings.tasksPerPlayer,
        impostorCooldownMs: currentGame.settings.impostorCooldownMs,
        discussionTimeMs: currentGame.settings.discussionTimeMs,
        votingTimeMs: currentGame.settings.votingTimeMs,
      };
    }
    io.to(roomCode).emit('game:phase-change', {
      phase: 'in-progress',
      game: gameObj,
    });

    const stateBuffer = await encodeRoomYDocState(roomCode, currentGame?.sharedCode ?? '');
    io.to(roomCode).emit('editor:ydoc-sync', { update: stateBuffer });
    logger.info(`[launchGame ${roomCode}] Pushed initial Y.Doc state to room`);

    startGameTimer(io, roomCode);
  }, 3000);
  roomLaunchTimeouts.set(roomCode, launchTimeout);
}

function startGameTimer(io: Server, roomCode: string): void {
  const existing = roomGameIntervals.get(roomCode);
  if (existing) clearInterval(existing);

  let lastTickAt = Date.now();

  const interval = setInterval(async () => {
    const now = Date.now();
    const elapsed = now - lastTickAt;
    lastTickAt = now;

    const phase = gameService.getGamePhase(roomCode);
    if (!phase || phase === 'results' || phase === 'waiting') {
      clearInterval(interval);
      roomGameIntervals.delete(roomCode);
      return;
    }
    // Pause match clock while in emergency meetings / voting
    if (phase === 'meeting' || phase === 'voting') return;

    const game = gameService.getLiveGame(roomCode);
    if (!game) return;

    const remaining = Math.max(0, game.timer.remainingMs - elapsed);
    game.timer.remainingMs = remaining;

    io.to(roomCode).emit('game:timer-tick', { remainingMs: remaining });

    if (remaining <= 0) {
      clearInterval(interval);
      roomGameIntervals.delete(roomCode);
      clearMeetingState(roomCode);
      try { await gameService.endGame(roomCode, 'imposters'); } catch (err) { logger.error('endGame timer expiry failed', err as Error); }
      io.to(roomCode).emit('game:end', { winner: 'imposters' });
    }
  }, 1000);

  roomGameIntervals.set(roomCode, interval);
}
