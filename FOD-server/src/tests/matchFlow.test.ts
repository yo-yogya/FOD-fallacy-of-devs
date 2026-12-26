/// <reference types="node" />
/**
 * matchFlow.test.ts — Integration test covering room lifecycle, role/task
 * assignment, async task judging, vote ejection, GameHistory + XP persistence,
 * and server-side XP cosmetic unlock checks against an isolated MongoMemoryServer.
 */
import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../models/User.model';
import { GameHistory } from '../models/GameHistory.model';
import * as gameService from '../services/game.service';
import { runTestCasesAsync } from '../services/taskRunner.service';
import { COSMETIC_CATALOG, findCosmeticItem } from '../config/cosmetics';
import { AuthRequest } from '../middleware/authMiddleware';
import { unlockAndEquipCosmetic } from '../controllers/user.controller';

async function runMatchFlowIntegrationTests() {
  const serverRoot = path.resolve(__dirname, '..', '..');
  const cachedBinDir = path.join(serverRoot, 'node_modules', '.cache', 'mongodb-memory-server');
  const binaryOpts = fs.existsSync(cachedBinDir) ? { downloadDir: cachedBinDir } : undefined;
  const mongo = await MongoMemoryServer.create({ binary: binaryOpts });

  try {
    await mongoose.connect(mongo.getUri());
    console.log('\n── Match Flow & Cosmetics Integration ─────────────────────────');

    // 1. Seed 4 players in MongoDB
    const seededUsers = await Promise.all(
      ['Alice', 'Bob', 'Charlie', 'Diana'].map((name, i) =>
        User.create({
          googleId: `test_user_${i + 1}`,
          email: `test_user_${i + 1}@example.com`,
          displayName: name,
          avatarUrl: '',
        })
      )
    );

    // 2. Create room and join 4 players
    const created = await gameService.createRoom('javascript', 'beginner', 8);
    assert.ok(created.roomCode && created.roomCode.length >= 4, 'room code generated');

    let latestGame = null;
    for (const u of seededUsers) {
      latestGame = await gameService.addPlayerToGame(
        created.roomCode,
        u.googleId,
        `sock_${u.googleId}`,
        u.displayName,
        u.avatarUrl
      );
    }
    assert.ok(latestGame && latestGame.players.length === 4, '4 players joined waiting room');

    // 3. Start match -> roles, tasks, protected ranges, shared code
    const started = gameService.startGame(created.roomCode);
    assert.ok(started, 'game started');
    assert.strictEqual(started.phase, 'role-reveal');

    const imposters = started.players.filter((p) => p.role === 'imposter');
    const coders = started.players.filter((p) => p.role === 'good-coder');
    assert.strictEqual(imposters.length, 1, 'exactly 1 imposter assigned');
    assert.strictEqual(coders.length, 3, '3 good coders assigned');
    assert.ok(started.tasks.length >= 3, 'tasks generated for good coders');
    assert.ok(started.sharedCode.length > 50, 'shared template populated');

    // Verify sanitizeGame strips task solutions and hides imposter role from good coders
    const sanitizedForCoder = gameService.sanitizeGame(started, coders[0].userId) as {
      players: Array<{ userId: string; role: string }>;
      tasks: Array<{ solutionCode?: string }>;
    };
    const leakedImposter = sanitizedForCoder.players.find((p) => p.userId === imposters[0].userId);
    assert.strictEqual(leakedImposter?.role, 'good-coder', 'imposter identity masked for good coder');
    assert.ok(sanitizedForCoder.tasks.every((t) => !('solutionCode' in t)), 'solutionCode stripped');

    // 4. Good coder solves a task via async isolated runner & advances progress
    const coderTask = started.tasks.find((t) => t.assignedTo === coders[0].userId && t.language === 'javascript');
    if (coderTask && coderTask.testCases.length > 0) {
      const verdict = await runTestCasesAsync('javascript', coderTask.solutionCode, coderTask.testCases);
      assert.strictEqual(verdict.allPassed, true, 'solution code passes assigned task test cases');
    }
    const progress = gameService.completeTask(created.roomCode, started.tasks[0]._id, coders[0].userId);
    assert.ok(progress && progress.sharedProgress > 0, 'completing task increases shared progress');
    console.log('  ✅ 4-player match room, role masking, and async task completion verified');

    // 5. Eject imposter -> ends game -> awards XP & creates GameHistory
    const eject = gameService.ejectPlayer(created.roomCode, imposters[0].userId);
    assert.strictEqual(eject.gameOver, true);
    assert.strictEqual(eject.winner, 'good-coders');

    await gameService.endGame(created.roomCode, 'good-coders');
    const historyDocs = await GameHistory.find({ roomCode: created.roomCode });
    assert.strictEqual(historyDocs.length, 1, 'GameHistory persisted');
    assert.strictEqual(historyDocs[0].winner, 'good-coders');

    const winnerDoc = await User.findOne({ googleId: coders[0].userId });
    assert.ok(winnerDoc && winnerDoc.stats.xp >= 150, `winner earned >=150 XP (got ${winnerDoc?.stats.xp})`);
    console.log('  ✅ ejection win condition, GameHistory, and winner XP persisted');

    // 6. Verify XP milestone cosmetic gating on controller
    const unlockItem = findCosmeticItem('skin-neon');
    assert.ok(unlockItem && COSMETIC_CATALOG.length >= 8, 'cosmetics catalog loaded');

    let resStatus = 200;
    let resBody: unknown = null;
    const mockRes = () => ({
      status(code: number) {
        resStatus = code;
        return this;
      },
      json(body: unknown) {
        resBody = body;
        return this;
      },
    });

    // Winner (>=150 XP) can unlock & equip skin-neon (150 XP)
    await unlockAndEquipCosmetic(
      { userDoc: winnerDoc!, body: { itemId: 'skin-neon' } } as unknown as AuthRequest,
      mockRes() as never
    );
    assert.strictEqual(resStatus, 200, 'winner can unlock 150 XP skin');
    const refreshedWinner = await User.findById(winnerDoc!._id);
    assert.strictEqual(refreshedWinner?.cosmetics.selectedSkin, 'skin-neon');
    assert.ok(refreshedWinner?.cosmetics.ownedSkins.includes('skin-neon'));

    // Low-XP imposter (<1000 XP) is blocked from equipping Gold Crown (1000 XP)
    const imposterDoc = await User.findOne({ googleId: imposters[0].userId });
    resStatus = 200;
    await unlockAndEquipCosmetic(
      { userDoc: imposterDoc!, body: { itemId: 'hat-crown' } } as unknown as AuthRequest,
      mockRes() as never
    );
    assert.strictEqual(resStatus, 403, 'insufficient XP cosmetic unlock rejected with 403');
    assert.ok(resBody && typeof resBody === 'object');
    console.log('  ✅ XP milestone cosmetic unlock & insufficient-XP 403 guard verified');

    // Reset room back to waiting cleanly
    const reset = gameService.resetGame(created.roomCode);
    assert.strictEqual(reset?.phase, 'waiting');
    console.log('Match flow integration tests passed ✅');
  } finally {
    await mongoose.disconnect().catch(() => {});
    await mongo.stop().catch(() => {});
  }
}

runMatchFlowIntegrationTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Match flow integration test failed:', err);
    process.exit(1);
  });
