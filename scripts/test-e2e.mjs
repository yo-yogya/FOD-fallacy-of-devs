import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(ROOT, 'package.json'));
const { io } = require('socket.io-client');
const jwt = require('jsonwebtoken');

function readEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

function waitForBoot(proc, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    let clientReady = false;
    let serverReady = false;
    const logs = [];
    const timer = setTimeout(() => {
      reject(new Error('Boot timeout:\n' + logs.slice(-20).join('\n')));
    }, timeoutMs);

    const onData = (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (!line) continue;
        logs.push(line);
        if (line.includes('Ready in')) clientReady = true;
        if (line.includes('Server running on port 4000')) serverReady = true;
        if (clientReady && serverReady) {
          clearTimeout(timer);
          resolve();
        }
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server.mjs exited early (${code}):\n` + logs.slice(-20).join('\n')));
    });
  });
}

async function main() {
  // Ensure envs & builds exist before launching
  const setupRes = spawn(process.execPath, ['server.mjs', '--setup-only'], { cwd: ROOT, stdio: 'inherit' });
  await new Promise((resolve, reject) => {
    setupRes.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`setup failed: ${code}`))));
  });

  const serverEnv = readEnv(path.join(ROOT, 'FOD-server', '.env'));
  const secret = process.env.NEXTAUTH_SECRET || serverEnv.NEXTAUTH_SECRET;
  assert.ok(secret, 'NEXTAUTH_SECRET missing');

  const proc = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const sockets = [];
  try {
    await waitForBoot(proc);

    const makeToken = (idx) => jwt.sign(
      { sub: `e2e_sock_p${idx}`, name: `E2E_Player_${idx}`, email: `e2e_sock_p${idx}@guest.fod.com`, picture: '' },
      secret,
      { algorithm: 'HS256', expiresIn: '5m' }
    );
    const t1 = makeToken(1);

    const createRes = await fetch('http://localhost:4000/api/games/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1}` },
      body: JSON.stringify({ language: 'javascript', skillLevel: 'beginner', maxPlayers: 8 }),
    });
    assert.strictEqual(createRes.status, 200);
    const { roomCode } = await createRes.json();
    assert.ok(roomCode);

    const eqStarter = await fetch('http://localhost:4000/api/users/cosmetics', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1}` },
      body: JSON.stringify({ itemId: 'default' }),
    });
    assert.strictEqual(eqStarter.status, 200);

    const s1 = io('http://localhost:4000', { auth: { token: t1 }, transports: ['websocket'] });
    sockets.push(s1);
    await new Promise((res, rej) => { s1.once('connect', res); s1.once('connect_error', rej); });

    const firstState = await new Promise((resolve) => {
      s1.once('room:state', resolve);
      s1.emit('room:join', { roomCode });
    });
    const minPlayers = Math.max(2, firstState.minPlayers || 2);

    const roles = new Map();
    s1.on('game:role-reveal', (d) => roles.set('p1', d.role));

    const waitAllJoined = new Promise((resolve) => {
      const check = (g) => {
        if (g.players?.filter((p) => p.isConnected).length === minPlayers) {
          s1.off('room:state', check);
          resolve(g);
        }
      };
      s1.on('room:state', check);
    });

    for (let i = 2; i <= minPlayers; i++) {
      const si = io('http://localhost:4000', { auth: { token: makeToken(i) }, transports: ['websocket'] });
      sockets.push(si);
      await new Promise((res, rej) => { si.once('connect', res); si.once('connect_error', rej); });
      si.on('game:role-reveal', (d) => roles.set(`p${i}`, d.role));
      si.emit('room:join', { roomCode });
    }

    const roomState = await waitAllJoined;
    assert.ok(roomState.players.every((p) => p.cosmetics?.selectedSkin), 'cosmetics propagated in room:state');

    // Speed up meeting timers for deterministic E2E vote/endGame check
    await new Promise((resolve) => {
      s1.once('room:settings-updated', resolve);
      s1.emit('room:update-settings', { roomCode, settings: { discussionTimeMs: 500, votingTimeMs: 10000 } });
    });

    const waitInProgress = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Match start timeout')), 15000);
      s1.on('game:phase-change', ({ phase }) => {
        if (phase === 'in-progress') {
          clearTimeout(t);
          resolve();
        }
      });
    });

    for (const s of sockets) s.emit('room:player-ready', { roomCode });
    await waitInProgress;
    assert.strictEqual(roles.size, minPlayers);

    // Verify GET /api/games/results/:roomCode returns 404 before endGame (and doesn't hit /:roomCode)
    const preResultRes = await fetch(`http://localhost:4000/api/games/results/${roomCode}`, {
      headers: { Authorization: `Bearer ${t1}` },
    });
    assert.strictEqual(preResultRes.status, 404);

    const s2 = sockets[1];
    const waitMeeting = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Meeting start timeout')), 8000);
      s2.once('meeting:start', (m) => { clearTimeout(t); resolve(m); });
    });
    const waitVoting = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Voting phase timeout')), 8000);
      s1.once('meeting:phase-change', ({ phase }) => {
        if (phase === 'voting') { clearTimeout(t); resolve(); }
      });
    });
    s1.emit('meeting:call', { roomCode });
    const mtg = await waitMeeting;
    assert.ok(mtg.meetingId);

    const waitChat = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Chat relay timeout')), 5000);
      s2.once('chat:message', (msg) => {
        if (msg.message === 'E2E_HELLO') { clearTimeout(t); resolve(msg); }
      });
    });
    s1.emit('chat:send', { roomCode, message: 'E2E_HELLO' });
    await waitChat;

    await waitVoting;

    const imposterKey = [...roles.entries()].find(([, r]) => r === 'imposter')?.[0];
    assert.ok(imposterKey, 'Imposter identified');
    const imposterId = `e2e_sock_p${imposterKey.slice(1)}`;

    const waitGameEnd = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('game:end timeout')), 12000);
      s1.once('game:end', (payload) => { clearTimeout(t); resolve(payload); });
    });
    for (const s of sockets) {
      s.emit('meeting:vote', { roomCode, meetingId: mtg.meetingId, targetId: imposterId });
    }
    const endPayload = await waitGameEnd;
    assert.strictEqual(endPayload.winner, 'good-coders');
    assert.ok(endPayload.game, 'game:end includes unmasked finalized game payload');
    const revealedImposter = endPayload.game.players.find((p) => p.userId === imposterId);
    assert.strictEqual(revealedImposter?.role, 'imposter', 'imposter true role revealed on game:end');

    // Verify GET /api/games/results/:roomCode and GET /api/games/:roomCode both succeed
    const postHistoryRes = await fetch(`http://localhost:4000/api/games/results/${roomCode}`, {
      headers: { Authorization: `Bearer ${t1}` },
    });
    assert.strictEqual(postHistoryRes.status, 200, '/api/games/results/:roomCode returns 200');
    const postGameRes = await fetch(`http://localhost:4000/api/games/${roomCode}`, {
      headers: { Authorization: `Bearer ${t1}` },
    });
    assert.strictEqual(postGameRes.status, 200, '/api/games/:roomCode returns 200');

    console.log('ALL_E2E_CHECKS_PASSED');
  } finally {
    for (const s of sockets) {
      try { s.disconnect(); } catch {}
    }
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
