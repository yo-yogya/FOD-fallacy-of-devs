import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.join(ROOT_DIR, 'FOD-server');
const CLIENT_DIR = ROOT_DIR;
const IS_WIN = process.platform === 'win32';
const SPAWN_BIN = IS_WIN ? (process.env.ComSpec || 'cmd.exe') : 'npm';

const args = new Set(process.argv.slice(2));
const setupOnly = args.has('--setup-only');
const buildOnly = args.has('--build');
const devMode = args.has('--dev');

function log(prefix, msg) {
  console.log(`[${prefix}] ${msg}`);
}

function npmArgs(cmdArgs) {
  return IS_WIN ? ['/d', '/c', 'npm', ...cmdArgs] : cmdArgs;
}

function runSync(cmdArgs, cwd, extraEnv = {}) {
  const result = spawnSync(SPAWN_BIN, npmArgs(cmdArgs), {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) {
    throw new Error(`Command failed (npm ${cmdArgs.join(' ')}) in ${cwd} with exit code ${result.status ?? 1}`);
  }
}

function parseEnv(content) {
  const map = new Map();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    map.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return map;
}

function ensureEnvFiles() {
  const serverEnvPath = path.join(SERVER_DIR, '.env');
  const serverExamplePath = path.join(SERVER_DIR, '.env.example');
  const clientEnvPath = path.join(CLIENT_DIR, '.env.local');
  const clientExamplePath = path.join(CLIENT_DIR, '.env.example');

  const PLACEHOLDER = 'change-me-use-openssl-rand-hex-32';
  let sharedSecret = '';

  for (const envFile of [serverEnvPath, clientEnvPath]) {
    if (fs.existsSync(envFile)) {
      const val = parseEnv(fs.readFileSync(envFile, 'utf8')).get('NEXTAUTH_SECRET');
      if (val && val !== PLACEHOLDER) {
        sharedSecret = val;
        break;
      }
    }
  }
  if (!sharedSecret) {
    sharedSecret = crypto.randomBytes(32).toString('hex');
  }

  let serverEnvCreated = false;
  let clientEnvCreated = false;

  if (!fs.existsSync(serverEnvPath)) {
    let content = fs.existsSync(serverExamplePath)
      ? fs.readFileSync(serverExamplePath, 'utf8')
      : [
          'PORT=4000',
          'NODE_ENV=development',
          'MONGODB_URI=mongodb://localhost:27017/codecrew',
          `NEXTAUTH_SECRET=${sharedSecret}`,
          'CLIENT_ORIGIN=http://localhost:3000',
          'MIN_PLAYERS=2',
        ].join('\n');

    content = content
      .replace(/^NEXTAUTH_SECRET=.*$/m, `NEXTAUTH_SECRET=${sharedSecret}`)
      .replace(/^MIN_PLAYERS=.*$/m, 'MIN_PLAYERS=2');
    fs.writeFileSync(serverEnvPath, content, 'utf8');
    serverEnvCreated = true;
    log('setup', 'Generated FOD-server/.env');
  }

  if (!fs.existsSync(clientEnvPath)) {
    let content = fs.existsSync(clientExamplePath)
      ? fs.readFileSync(clientExamplePath, 'utf8')
      : [
          'NEXTAUTH_URL=http://localhost:3000',
          `NEXTAUTH_SECRET=${sharedSecret}`,
          'NEXT_PUBLIC_API_URL=http://localhost:4000/api',
          'NEXT_PUBLIC_SOCKET_URL=http://localhost:4000',
          '# GOOGLE_CLIENT_ID=',
          '# GOOGLE_CLIENT_SECRET=',
        ].join('\n');

    content = content
      .replace(/^NEXTAUTH_SECRET=.*$/m, `NEXTAUTH_SECRET=${sharedSecret}`)
      .replace(/^GOOGLE_CLIENT_ID=\s*$/m, '# GOOGLE_CLIENT_ID=')
      .replace(/^GOOGLE_CLIENT_SECRET=\s*$/m, '# GOOGLE_CLIENT_SECRET=');
    fs.writeFileSync(clientEnvPath, content, 'utf8');
    clientEnvCreated = true;
    log('setup', 'Generated .env.local');
  }

  return { serverEnvCreated, clientEnvCreated };
}

function ensureDependencies() {
  const checks = [
    { dir: SERVER_DIR, name: 'FOD-server', marker: path.join(SERVER_DIR, 'node_modules', 'mongoose') },
    { dir: CLIENT_DIR, name: 'FOD frontend (root)', marker: path.join(CLIENT_DIR, 'node_modules', 'next') },
  ];
  for (const item of checks) {
    if (!fs.existsSync(item.marker)) {
      log('setup', `Installing dependencies in ${item.name}...`);
      runSync(['install', '--no-audit', '--no-fund'], item.dir);
    }
  }
}

function isSamePath(a, b) {
  const normA = path.resolve(a);
  const normB = path.resolve(b);
  return IS_WIN ? normA.toLowerCase() === normB.toLowerCase() : normA === normB;
}

function needsClientBuild() {
  const buildIdPath = path.join(CLIENT_DIR, '.next', 'BUILD_ID');
  const reqFilesPath = path.join(CLIENT_DIR, '.next', 'required-server-files.json');
  if (!fs.existsSync(buildIdPath) || !fs.existsSync(reqFilesPath)) return true;
  try {
    const reqFiles = JSON.parse(fs.readFileSync(reqFilesPath, 'utf8'));
    if (!reqFiles?.appDir) return true;
    if (!isSamePath(reqFiles.appDir, CLIENT_DIR)) {
      log('setup', `Detected moved folder (${reqFiles.appDir} -> ${CLIENT_DIR}); rebuilding frontend...`);
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

function ensureBuilds({ clientEnvCreated }) {
  const serverEntry = path.join(SERVER_DIR, 'dist', 'index.js');
  if (buildOnly || !fs.existsSync(serverEntry)) {
    log('build', 'Building FOD-server...');
    runSync(['run', 'build'], SERVER_DIR);
  }
  if (!devMode && (buildOnly || clientEnvCreated || needsClientBuild())) {
    log('build', 'Building FOD frontend...');
    runSync(['run', 'build'], CLIENT_DIR);
  }
}

function pipePrefixed(stream, prefix, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) target.write(`[${prefix}] ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) target.write(`[${prefix}] ${buffer}\n`);
  });
}

function terminateChild(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  try {
    child.kill('SIGINT');
  } catch {
    /* ignore */
  }
  if (IS_WIN) {
    setTimeout(() => {
      if (child.exitCode === null && child.pid) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      }
    }, 3000).unref();
  }
}

function startApps() {
  const serverPort = process.env.PORT || '4000';
  const clientPort = process.env.CLIENT_PORT || '3000';

  const nextBin = path.join(CLIENT_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');
  const serverEntry = path.join(SERVER_DIR, 'dist', 'index.js');

  log('fod', `Starting backend on port ${serverPort} and frontend on http://localhost:${clientPort}...`);

  const serverProc = devMode
    ? spawn(SPAWN_BIN, npmArgs(['run', 'dev']), {
        cwd: SERVER_DIR,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PORT: serverPort },
      })
    : spawn(process.execPath, [serverEntry], {
        cwd: SERVER_DIR,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PORT: serverPort },
      });

  const clientProc = spawn(process.execPath, [nextBin, devMode ? 'dev' : 'start', '-p', clientPort], {
    cwd: CLIENT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: clientPort },
  });

  pipePrefixed(serverProc.stdout, 'SERVER', process.stdout);
  pipePrefixed(serverProc.stderr, 'SERVER', process.stderr);
  pipePrefixed(clientProc.stdout, 'CLIENT', process.stdout);
  pipePrefixed(clientProc.stderr, 'CLIENT', process.stderr);

  let shuttingDown = false;
  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    terminateChild(serverProc);
    terminateChild(clientProc);
    setTimeout(() => process.exit(exitCode), 3500).unref();
  };

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));

  serverProc.on('exit', (code) => {
    if (!shuttingDown) {
      log('SERVER', `Exited unexpectedly (${code ?? 0})`);
      shutdown(code ?? 1);
    }
  });
  clientProc.on('exit', (code) => {
    if (!shuttingDown) {
      log('CLIENT', `Exited unexpectedly (${code ?? 0})`);
      shutdown(code ?? 1);
    }
  });
}

function main() {
  const { clientEnvCreated } = ensureEnvFiles();
  ensureDependencies();
  ensureBuilds({ clientEnvCreated });

  if (setupOnly || buildOnly) {
    log('fod', 'Portable setup complete. Run "npm start" to launch FOD locally.');
    return;
  }

  startApps();
}

main();
