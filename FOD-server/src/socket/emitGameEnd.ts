import { Server } from 'socket.io';
import * as gameService from '../services/game.service';
import { clearMeetingState } from './handlers/meeting.handler';
import { logger } from '../utils/logger';

/**
 * Persists match end state (XP, stats, GameHistory), clears any active meeting
 * state, and broadcasts the unmasked `results`-phase game snapshot so every
 * client renders true roles, task counts, XP, and win/loss state.
 */
export async function endAndBroadcastGame(
  io: Server,
  roomCode: string,
  winner: 'good-coders' | 'imposters',
  context: string
): Promise<void> {
  clearMeetingState(roomCode);
  try {
    await gameService.endGame(roomCode, winner);
  } catch (err) {
    logger.error(`endGame failed (${context})`, err as Error);
  }
  const finalized = gameService.getLiveGame(roomCode);
  const game = finalized ? gameService.sanitizeGame(finalized) : undefined;
  io.to(roomCode).emit('game:end', { winner, game });
}
