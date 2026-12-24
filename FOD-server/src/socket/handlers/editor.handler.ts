import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/socketAuth';
import * as gameService from '../../services/game.service';
import { isSyntacticallyComplete } from '../../utils/syntaxValidator';
import { logger } from '../../utils/logger';
import * as Y from 'yjs';
import Redis from 'ioredis';

const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL) : null;

const roomDocs = new Map<string, Y.Doc>();

// Tracks which rooms have had at least one genuine human edit since game start.
// The judge is gated on this flag to prevent auto-passing test cases when the
// server bootstraps clients (editor:request-state → client Y.Doc sync →
// server receives the initial-state update, which is NOT a human edit).
const codeEditedRooms = new Set<string>();

function toExactArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

export async function getOrCreateYDoc(roomCode: string, initialCode: string): Promise<Y.Doc> {
  if (!roomDocs.has(roomCode)) {
    const ydoc = new Y.Doc();
    let restored = false;
    if (redis) {
      try {
        const saved = await redis.getBuffer(`game:${roomCode}:ydoc`);
        if (saved && saved.length > 0) {
          Y.applyUpdate(ydoc, new Uint8Array(saved), 'redis');
          restored = true;
        }
      } catch (e) {
        logger.error(`Failed to load Y.Doc from Redis for ${roomCode}`, e);
      }
    }
    if (!restored && initialCode) {
      const ytext = ydoc.getText('monaco');
      ytext.insert(0, initialCode);
    }
    roomDocs.set(roomCode, ydoc);
  }
  return roomDocs.get(roomCode)!;
}

// Encode the current Y.Doc state for a room as an ArrayBuffer suitable for
// emitting via editor:ydoc-sync. Used by room.handler.ts to push the initial
// template to all clients without importing the yjs namespace directly.
export async function encodeRoomYDocState(roomCode: string, fallbackCode: string): Promise<ArrayBuffer> {
  const ydoc = await getOrCreateYDoc(roomCode, fallbackCode);
  const stateVector = Y.encodeStateAsUpdate(ydoc);
  return toExactArrayBuffer(stateVector);
}

export function clearTestCheckTimer(roomCode: string): void {
  const timer = testCheckTimers.get(roomCode);
  if (timer) {
    clearTimeout(timer);
    testCheckTimers.delete(roomCode);
  }
}

export async function clearYDoc(roomCode: string): Promise<void> {
  clearTestCheckTimer(roomCode);
  const existing = roomDocs.get(roomCode);
  if (existing) {
    existing.destroy();
    roomDocs.delete(roomCode);
  }
  // Clear the human-edit gate so the new game starts clean.
  codeEditedRooms.delete(roomCode);
  // Also purge the Redis snapshot so a new game never inherits stale Yjs state.
  if (redis) {
    try {
      await redis.del(`game:${roomCode}:ydoc`);
    } catch (e) {
      logger.error(`Failed to delete Y.Doc from Redis for ${roomCode}`, e);
    }
  }
}

/**
 * Apply an imposter sabotage mutation directly to the authoritative Y.Doc,
 * broadcast the incremental Yjs CRDT update to all clients, and schedule
 * test re-evaluation so Main Code Tests stay accurate.
 */
export async function applyMutationToYDoc<T extends { rangeOffset: number; rangeLength: number; text: string }>(
  io: Server,
  roomCode: string,
  fallbackCode: string,
  pickFn: (currentCode: string) => T | null
): Promise<{ applied: boolean; mutation: T | null }> {
  const ydoc = await getOrCreateYDoc(roomCode, fallbackCode);
  const ytext = ydoc.getText('monaco');
  const currentCode = ytext.toString();
  const mutation = pickFn(currentCode);
  if (!mutation) return { applied: false, mutation: null };
  if (
    mutation.rangeOffset < 0 ||
    mutation.rangeOffset + mutation.rangeLength > currentCode.length
  ) {
    return { applied: false, mutation: null };
  }

  let deltaUpdate: Uint8Array | null = null;
  const capture = (update: Uint8Array, origin: unknown) => {
    if (origin === 'imposter') deltaUpdate = update;
  };
  ydoc.on('update', capture);
  try {
    ydoc.transact(() => {
      if (mutation.rangeLength > 0) ytext.delete(mutation.rangeOffset, mutation.rangeLength);
      if (mutation.text.length > 0) ytext.insert(mutation.rangeOffset, mutation.text);
    }, 'imposter');
  } finally {
    ydoc.off('update', capture);
  }

  const newCode = ytext.toString();
  if (redis) {
    try {
      const stateVector = Y.encodeStateAsUpdate(ydoc);
      redis.set(`game:${roomCode}:ydoc`, Buffer.from(stateVector));
    } catch (e) {
      logger.error(`Failed to save Y.Doc to Redis for ${roomCode}`, e);
    }
  }

  if (deltaUpdate) {
    io.to(roomCode).emit('editor:ydoc-sync', { update: toExactArrayBuffer(deltaUpdate) });
  }

  const liveGame = gameService.getLiveGame(roomCode);
  if (liveGame) {
    gameService.forceSetSharedCode(roomCode, newCode);
    codeEditedRooms.add(roomCode);
    scheduleTestCaseCheck(io, roomCode);
  }

  return { applied: true, mutation };
}

// Per-room debounce timers for test case checking.
// We only fire the test suite once the user has been idle for 3s AND the
// code parses cleanly. Mid-typing bursts never trigger an evaluation, so
// the judge only runs against complete, settled code.
const testCheckTimers = new Map<string, ReturnType<typeof setTimeout>>();
const TEST_CHECK_DEBOUNCE_MS = 3000;

function scheduleTestCaseCheck(io: Server, roomCode: string): void {
  if (testCheckTimers.has(roomCode)) clearTimeout(testCheckTimers.get(roomCode)!);
  testCheckTimers.set(
    roomCode,
    setTimeout(async () => {
      testCheckTimers.delete(roomCode);
      const game = gameService.getLiveGame(roomCode);
      if (!game || game.phase !== 'in-progress') return;

      // Gate: do not run the judge against code that is still being typed.
      // Mid-edit fragments (dangling brackets, half-finished lines) must be
      // ignored so the judge only sees a stable, parse-clean program.
      if (!isSyntacticallyComplete(game.language, game.sharedCode)) {
        logger.debug(`[editor ${roomCode}] skip judge — code not syntactically complete (len=${game.sharedCode.length})`);
        return;
      }

      // Judge always reads the *current* live code; no snapshot is captured ahead
      // of time so stale buffers can't leak into a later check.
      const checkResult = gameService.checkMainTestCases(roomCode, game.sharedCode);
      logger.debug(
        `[editor ${roomCode}] judge fired len=${game.sharedCode.length} ` +
        `passed=${checkResult.testCases.filter((t) => t.passed).length}/${checkResult.testCases.length} ` +
        `changed=${checkResult.changed} allPassed=${checkResult.allPassed}`
      );

      if (checkResult.changed) {
        io.to(roomCode).emit('editor:test-results', { testCases: checkResult.testCases });
      }
      if (checkResult.allPassed) {
        try { await gameService.endGame(roomCode, 'good-coders'); } catch { /* db error, still emit */ }
        io.to(roomCode).emit('game:end', { winner: 'good-coders' });
      }
    }, TEST_CHECK_DEBOUNCE_MS)
  );
}

const DEMO_ACCOUNTS = ['demo1@fod.com', 'demo2@fod.com', 'demo3@fod.com', 'demo4@fod.com'];

export function registerEditorHandlers(io: Server, socket: AuthenticatedSocket): void {
  socket.on(
    'editor:ydoc-sync',
    async ({ roomCode, update }: { roomCode: string; update: ArrayBuffer }) => {

      const liveGame = gameService.getLiveGame(roomCode);
      const sender = liveGame?.players.find((p) => p.userId === socket.userId);
      if (!liveGame || liveGame.phase !== 'in-progress') return;
      if (!sender?.isAlive) return;
      if (!update) return;

      const ydoc = await getOrCreateYDoc(roomCode, liveGame?.sharedCode || '');
      
      const uint8Update = new Uint8Array(update);
      Y.applyUpdate(ydoc, uint8Update, 'client');

      // Mark that a real human has touched this room's code. The judge is
      // gated on this flag — bootstrap syncs (editor:request-state responses)
      // must not trigger evaluation against unmodified template code.
      codeEditedRooms.add(roomCode);

      if (redis) {
        try {
          const stateVector = Y.encodeStateAsUpdate(ydoc);
          // Fire and forget so we don't block the socket
          redis.set(`game:${roomCode}:ydoc`, Buffer.from(stateVector));
        } catch (e) {
          logger.error(`Failed to save Y.Doc to Redis for ${roomCode}`, e);
        }
      }

      if (liveGame) {
        liveGame.sharedCode = ydoc.getText('monaco').toString();
        gameService.forceSetSharedCode(roomCode, liveGame.sharedCode);
      }

      socket.to(roomCode).emit('editor:ydoc-sync', { update });

      // Only run the test-case judge if a real human edit has been received.
      // This prevents auto-passing on game start when clients request initial state.
      if (codeEditedRooms.has(roomCode)) {
        scheduleTestCaseCheck(io, roomCode);
      }
    }
  );

  // Bootstrap a newly (re)connected client by sending the full server Y.Doc
  // state vector. The client emits this once after creating its local Y.Doc so
  // it receives the authoritative document without having to wait for a delta.
  socket.on(
    'editor:request-state',
    async ({ roomCode }: { roomCode: string }) => {
      const liveGame = gameService.getLiveGame(roomCode);
      // Respond during role-reveal AND in-progress — both phases have a seeded Y.Doc.
      // Returning early for role-reveal caused blank editors: the CodeEditor mounts
      // during role-reveal, emits this once, gets dropped, and never retries because
      // roomCode doesn't change when the phase transitions to in-progress.
      if (!liveGame || (liveGame.phase !== 'in-progress' && liveGame.phase !== 'role-reveal' && liveGame.phase !== 'meeting' && liveGame.phase !== 'voting')) return;
      const ydoc = await getOrCreateYDoc(roomCode, liveGame.sharedCode || '');
      const stateVector = Y.encodeStateAsUpdate(ydoc);
      socket.emit('editor:ydoc-sync', { update: toExactArrayBuffer(stateVector) });
    }
  );

  socket.on(
    'editor:cursor-move',
    ({ roomCode, line, column }: { roomCode: string; line: number; column: number }) => {
      gameService.updatePlayerCursor(roomCode, socket.id, line, column);
      const game = gameService.getLiveGame(roomCode);
      const player = game?.players.find((p) => p.userId === socket.userId);

      socket.to(roomCode).emit('editor:cursor-update', {
        userId: socket.userId,
        line,
        column,
        color: player?.color ?? '#ffffff',
        displayName: socket.displayName,
      });
    }
  );
}
