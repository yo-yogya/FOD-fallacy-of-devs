import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/socketAuth';
import * as gameService from '../../services/game.service';
import * as votingService from '../../services/voting.service';
import { env } from '../../config/env';
import { randomUUID } from 'crypto';

const MEETING_COOLDOWN_MS = 60000;
const lastMeetingTime = new Map<string, number>();

// Keyed by roomCode so clearMeetingState(roomCode) can cancel everything cleanly
const discussionTimers = new Map<string, ReturnType<typeof setTimeout>>();
const votingTimers = new Map<string, ReturnType<typeof setTimeout>>();
const resultsTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function clearMeetingState(roomCode: string): void {
  lastMeetingTime.delete(roomCode);
  const d = discussionTimers.get(roomCode);
  if (d) {
    clearTimeout(d);
    discussionTimers.delete(roomCode);
  }
  const v = votingTimers.get(roomCode);
  if (v) {
    clearTimeout(v);
    votingTimers.delete(roomCode);
  }
  const r = resultsTimers.get(roomCode);
  if (r) {
    clearTimeout(r);
    resultsTimers.delete(roomCode);
  }
}

export function checkEarlyVoteCompletion(io: Server, roomCode: string, meetingId?: string): void {
  const g = gameService.getLiveGame(roomCode);
  if (!g || g.phase !== 'voting') return;

  const mtg = meetingId
    ? g.meetings.find((m) => m._id === meetingId)
    : g.meetings[g.meetings.length - 1];
  if (!mtg || mtg.phase === 'results') return;

  const alivePlayerIds = new Set(g.players.filter((p) => p.isAlive).map((p) => p.userId));
  const aliveVotes = mtg.votes.filter((v) => alivePlayerIds.has(v.voterId));
  if (alivePlayerIds.size > 0 && aliveVotes.length >= alivePlayerIds.size) {
    const timer = votingTimers.get(roomCode);
    if (timer !== undefined) {
      clearTimeout(timer);
      votingTimers.delete(roomCode);
    }
    const rTimer = setTimeout(() => {
      resultsTimers.delete(roomCode);
      void resolveVoting(io, roomCode, mtg._id);
    }, 500);
    resultsTimers.set(roomCode, rTimer);
  }
}

export function registerMeetingHandlers(io: Server, socket: AuthenticatedSocket): void {
  socket.on('meeting:call', ({ roomCode }: { roomCode: string }) => {
    const game = gameService.getLiveGame(roomCode);
    if (!game) return;
    if (game.phase !== 'in-progress') return;

    const player = game.players.find((p) => p.userId === socket.userId);
    if (!player || !player.isAlive) return;

    const lastAt = lastMeetingTime.get(roomCode) ?? 0;
    const cooldownRemaining = MEETING_COOLDOWN_MS - (Date.now() - lastAt);
    if (cooldownRemaining > 0) {
      socket.emit('meeting:cooldown', { remainingMs: cooldownRemaining });
      return;
    }

    lastMeetingTime.set(roomCode, Date.now());

    // Use per-room settings if set, otherwise fall back to env defaults
    const discussionMs = game.settings?.discussionTimeMs ?? env.MEETING_DISCUSSION_MS;
    const votingMs = game.settings?.votingTimeMs ?? env.MEETING_VOTING_MS;

    const meetingId = randomUUID();
    const meeting = {
      _id: meetingId,
      calledBy: socket.userId,
      calledAt: new Date(),
      phase: 'discussion' as const,
      discussionDurationMs: discussionMs,
      votingDurationMs: votingMs,
      votes: [],
      ejectedPlayer: null,
      wasImposter: null,
    };

    game.meetings.push(meeting);
    gameService.setGamePhase(roomCode, 'meeting');

    io.to(roomCode).emit('meeting:start', {
      meetingId,
      calledBy: socket.userId,
      calledByName: socket.displayName,
      phase: 'discussion',
      cooldownMs: MEETING_COOLDOWN_MS,
      discussionMs,
      votingMs,
    });

    const oldDisc = discussionTimers.get(roomCode);
    if (oldDisc) clearTimeout(oldDisc);

    // Discussion → voting
    const discTimer = setTimeout(() => {
      discussionTimers.delete(roomCode);
      const currentGame = gameService.getLiveGame(roomCode);
      if (!currentGame || currentGame.phase !== 'meeting') return;

      const mtg = currentGame.meetings.find((m) => m._id === meetingId);
      if (!mtg || mtg.phase !== 'discussion') return;
      mtg.phase = 'voting';

      gameService.setGamePhase(roomCode, 'voting');
      io.to(roomCode).emit('meeting:phase-change', { meetingId, phase: 'voting' });

      // Schedule results — cancelled early if all players vote
      const timer = setTimeout(() => {
        votingTimers.delete(roomCode);
        void resolveVoting(io, roomCode, meetingId);
      }, votingMs);

      votingTimers.set(roomCode, timer);
    }, discussionMs);

    discussionTimers.set(roomCode, discTimer);
  });

  socket.on(
    'meeting:vote',
    ({ roomCode, meetingId, targetId }: { roomCode: string; meetingId: string; targetId: string }) => {
      const g = gameService.getLiveGame(roomCode);
      if (!g || g.phase !== 'voting') return;

      const added = votingService.addVote(roomCode, meetingId, socket.userId, targetId);
      if (!added) return;

      io.to(roomCode).emit('meeting:vote-cast', { voterId: socket.userId, hasVoted: true });
      checkEarlyVoteCompletion(io, roomCode, meetingId);
    }
  );
}

async function resolveVoting(io: Server, roomCode: string, meetingId: string): Promise<void> {
  const g = gameService.getLiveGame(roomCode);
  if (!g || g.phase === 'results') return;

  const mtg = g.meetings.find((m) => m._id === meetingId);
  if (!mtg || mtg.phase === 'results') return;
  mtg.phase = 'results';

  const { ejectedUserId, tally, wasTie } = votingService.tallyVotes(roomCode, meetingId);

  let winner: 'good-coders' | 'imposters' | null = null;
  let gameOver = false;
  let ejectedInfo: { userId: string; displayName: string; role: string; wasImposter: boolean } | null = null;

  if (ejectedUserId && !wasTie) {
    const ejected = gameService.ejectPlayer(roomCode, ejectedUserId);
    gameOver = ejected.gameOver;
    winner = ejected.winner;

    if (ejected.ejected) {
      const ejectedPlayer = ejected.ejected;
      ejectedInfo = {
        userId: ejectedUserId,
        displayName: ejectedPlayer.displayName,
        role: ejectedPlayer.role,
        wasImposter: ejectedPlayer.role === 'imposter',
      };

      mtg.ejectedPlayer = ejectedUserId;
      mtg.wasImposter = ejectedPlayer.role === 'imposter';
    }
  }

  io.to(roomCode).emit('meeting:results', { meetingId, tally, ejected: ejectedInfo, wasTie });

  const oldRes = resultsTimers.get(roomCode);
  if (oldRes) clearTimeout(oldRes);

  const resTimer = setTimeout(async () => {
    resultsTimers.delete(roomCode);
    const latest = gameService.getLiveGame(roomCode);
    if (!latest || latest.phase === 'results') return;

    if (gameOver && winner) {
      try { await gameService.endGame(roomCode, winner); } catch (err) { console.error('endGame error:', err); }
      io.to(roomCode).emit('game:end', { winner });
    } else {
      gameService.setGamePhase(roomCode, 'in-progress');
      io.to(roomCode).emit('game:phase-change', { phase: 'in-progress' });
      io.to(roomCode).emit('meeting:end', { meetingId });
    }
  }, 5000);
  resultsTimers.set(roomCode, resTimer);
}
