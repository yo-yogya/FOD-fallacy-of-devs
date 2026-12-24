import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/socketAuth';
import * as gameService from '../../services/game.service';
import * as imposterService from '../../services/imposter.service';
import { pickBugMutation, pickShadowMutation } from '../../utils/bugMutator';
import { applyMutationToYDoc } from './editor.handler';
import { logger } from '../../utils/logger';

export function registerImposterHandlers(io: Server, socket: AuthenticatedSocket): void {
  // Inject Bug — server picks a believable mutation against the live Y.Doc
  // and broadcasts it via editor:ydoc-sync so every client receives it cleanly.
  socket.on(
    'imposter:inject-bug',
    async ({ roomCode }: { roomCode: string }) => {
      const game = gameService.getLiveGame(roomCode);
      if (!game || game.phase !== 'in-progress') return;
      const player = game.players.find((p) => p.userId === socket.userId);
      if (!player || player.role !== 'imposter' || !player.isAlive) return;

      const { allowed, remainingMs } = imposterService.checkCooldown(roomCode, 'bug');
      if (!allowed) {
        socket.emit('imposter:cooldown-update', { action: 'bug', remainingMs });
        return;
      }

      const { applied, mutation } = await applyMutationToYDoc(
        io,
        roomCode,
        game.sharedCode ?? '',
        (code) => pickBugMutation(game.language, code)
      );

      if (applied && mutation) {
        gameService.recordBugInjected(roomCode, socket.userId);
        io.to(roomCode).emit('imposter:bug-injected', { affectedLine: mutation.affectedLine });
        logger.debug(`[imposter ${roomCode}] inject-bug ${mutation.description} @line=${mutation.affectedLine}`);
      }

      imposterService.recordAction(roomCode, 'bug');
      const sharedCooldownMs = game.settings?.impostorCooldownMs ?? 45000;
      socket.emit('imposter:cooldown-update', {
        action: 'bug', remainingMs: 0, startCooldown: true, cooldownMs: sharedCooldownMs,
        applied,
      });
    }
  );

  socket.on(
    'imposter:blur-screen',
    ({ roomCode, targetUserId }: { roomCode: string; targetUserId: string }) => {
      const game = gameService.getLiveGame(roomCode);
      if (!game || game.phase !== 'in-progress') return;
      const player = game.players.find((p) => p.userId === socket.userId);
      if (!player || player.role !== 'imposter' || !player.isAlive) return;

      const { allowed, remainingMs } = imposterService.checkCooldown(roomCode, 'blur');
      if (!allowed) {
        socket.emit('imposter:cooldown-update', { action: 'blur', remainingMs });
        return;
      }

      const targetPlayer = game.players.find((p) => p.userId === targetUserId);
      // Never waste cooldown or blur another imposter / eliminated player
      if (!targetPlayer || !targetPlayer.isAlive || targetPlayer.role === 'imposter') return;

      imposterService.recordAction(roomCode, 'blur');
      const targetSocket = io.sockets.sockets.get(targetPlayer.socketId);
      targetSocket?.emit('imposter:screen-blurred', { durationMs: 8000 });

      const sharedCooldownMs = game.settings?.impostorCooldownMs ?? 45000;
      socket.emit('imposter:cooldown-update', {
        action: 'blur', remainingMs: 0, startCooldown: true, cooldownMs: sharedCooldownMs,
      });
    }
  );

  // Variable Shadow — inserts a single line that re-binds an existing variable
  // to None/null right after its assignment, applied through Yjs.
  socket.on(
    'imposter:variable-shadow',
    async ({ roomCode }: { roomCode: string }) => {
      const game = gameService.getLiveGame(roomCode);
      if (!game || game.phase !== 'in-progress') return;
      const player = game.players.find((p) => p.userId === socket.userId);
      if (!player || player.role !== 'imposter' || !player.isAlive) return;

      const { allowed, remainingMs } = imposterService.checkCooldown(roomCode, 'hint');
      if (!allowed) {
        socket.emit('imposter:cooldown-update', { action: 'hint', remainingMs });
        return;
      }

      const { applied, mutation } = await applyMutationToYDoc(
        io,
        roomCode,
        game.sharedCode ?? '',
        (code) => pickShadowMutation(game.language, code)
      );

      if (applied && mutation) {
        gameService.recordBugInjected(roomCode, socket.userId);
        io.to(roomCode).emit('imposter:bug-injected', { affectedLine: mutation.affectedLine });
        logger.debug(`[imposter ${roomCode}] variable-shadow ${mutation.description} @line=${mutation.affectedLine}`);
      }

      imposterService.recordAction(roomCode, 'hint');
      const sharedCooldownMs = game.settings?.impostorCooldownMs ?? 45000;
      socket.emit('imposter:cooldown-update', {
        action: 'hint', remainingMs: 0, startCooldown: true, cooldownMs: sharedCooldownMs,
        applied,
      });
    }
  );

  // Lock a player's keyboard for 15 seconds
  socket.on(
    'imposter:lock-keyboard',
    ({ roomCode, targetUserId }: { roomCode: string; targetUserId: string }) => {
      const game = gameService.getLiveGame(roomCode);
      if (!game || game.phase !== 'in-progress') return;
      const player = game.players.find((p) => p.userId === socket.userId);
      if (!player || player.role !== 'imposter' || !player.isAlive) return;

      const { allowed, remainingMs } = imposterService.checkCooldown(roomCode, 'lock');
      if (!allowed) {
        socket.emit('imposter:cooldown-update', { action: 'lock', remainingMs });
        return;
      }

      const targetPlayer = game.players.find((p) => p.userId === targetUserId);
      // Never waste cooldown or lock another imposter / eliminated player
      if (!targetPlayer || !targetPlayer.isAlive || targetPlayer.role === 'imposter') return;

      imposterService.recordAction(roomCode, 'lock');
      const targetSocket = io.sockets.sockets.get(targetPlayer.socketId);
      targetSocket?.emit('imposter:keyboard-locked', { durationMs: 15000 });

      const sharedCooldownMs = game.settings?.impostorCooldownMs ?? 45000;
      socket.emit('imposter:cooldown-update', {
        action: 'lock', remainingMs: 0, startCooldown: true, cooldownMs: sharedCooldownMs,
      });
    }
  );
}
