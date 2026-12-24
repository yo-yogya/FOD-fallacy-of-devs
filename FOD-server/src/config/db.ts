import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { env } from './env';
import { logger } from '../utils/logger';

let memoryServer: { getUri: () => string; stop: () => Promise<boolean> } | null = null;

const MONGOOSE_OPTIONS: mongoose.ConnectOptions = {
  serverSelectionTimeoutMS: 4_000,
  connectTimeoutMS: 4_000,
  socketTimeoutMS: 60_000,
  maxPoolSize: 10,
  retryWrites: true,
};

async function startLocalPersistentMongo(): Promise<string> {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const serverRoot = path.resolve(__dirname, '..', '..');
  const localDbPath = path.join(serverRoot, '.mongodb-local');
  const cachedBinDir = path.join(serverRoot, 'node_modules', '.cache', 'mongodb-memory-server');
  const binaryOpts = fs.existsSync(cachedBinDir) ? { downloadDir: cachedBinDir } : undefined;
  fs.mkdirSync(localDbPath, { recursive: true });

  const lockFile = path.join(localDbPath, 'mongod.lock');
  if (fs.existsSync(lockFile) && fs.statSync(lockFile).size === 0) {
    try {
      fs.unlinkSync(lockFile);
    } catch {
      /* ignore if held by another active process */
    }
  }

  const createPersistent = () =>
    MongoMemoryServer.create({
      binary: binaryOpts,
      instance: {
        dbPath: localDbPath,
        storageEngine: 'wiredTiger',
      },
    });

  try {
    memoryServer = await createPersistent();
    logger.info(`Persistent local MongoDB data directory: ${localDbPath}`);
    return memoryServer.getUri();
  } catch (persistErr) {
    // If copied after an abrupt shutdown, retry once after clearing a stale unlocked mongod.lock
    if (fs.existsSync(lockFile)) {
      try {
        fs.unlinkSync(lockFile);
        memoryServer = await createPersistent();
        logger.info(`Recovered persistent local MongoDB directory: ${localDbPath}`);
        return memoryServer.getUri();
      } catch {
        /* fall through to ephemeral in-memory instance */
      }
    }
    logger.warn('Persistent MongoMemoryServer init failed, falling back to ephemeral in-memory instance', {
      error: (persistErr as Error).message,
    });
    memoryServer = await MongoMemoryServer.create({ binary: binaryOpts });
    return memoryServer.getUri();
  }
}

export async function connectDB(): Promise<void> {
  mongoose.connection.on('error', (err: Error) => {
    logger.error('MongoDB runtime error', { error: err.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected — Mongoose will attempt auto-reconnect');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });

  try {
    logger.info(`Attempting MongoDB connection to ${env.MONGODB_URI}...`);
    await mongoose.connect(env.MONGODB_URI, MONGOOSE_OPTIONS);
    logger.info('MongoDB connected successfully');
  } catch (err) {
    if (env.NODE_ENV !== 'production') {
      logger.warn(`Could not connect to ${env.MONGODB_URI}. Starting local MongoMemoryServer fallback...`);
      try {
        const memoryUri = await startLocalPersistentMongo();
        await mongoose.connect(memoryUri);
        logger.info(`Connected to local MongoDB at ${memoryUri}`);
        return;
      } catch (memErr) {
        logger.error('Failed to start MongoMemoryServer', { error: (memErr as Error).message });
      }
    }
    throw err;
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.connection.close();
  if (memoryServer) {
    await memoryServer.stop();
  }
  logger.info('MongoDB connection closed gracefully');
}
