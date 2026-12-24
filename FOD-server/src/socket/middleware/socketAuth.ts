import { Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { findOrUpsertUserFromIdentity } from '../../services/userSync.service';

export interface AuthenticatedSocket extends Socket {
  userId: string;
  displayName: string;
  avatarUrl: string;
  email: string;
}

interface CachedProfile {
  userId: string;
  displayName: string;
  avatarUrl: string;
  email: string;
  cachedAt: number;
}
const profileCache = new Map<string, CachedProfile>();
const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function resolveProfile(
  sub: string,
  decoded: { name?: string; email?: string; picture?: string }
): Promise<CachedProfile> {
  const cached = profileCache.get(sub);
  if (cached && Date.now() - cached.cachedAt < PROFILE_CACHE_TTL_MS) {
    return cached;
  }

  const user = await findOrUpsertUserFromIdentity({
    sub,
    name: decoded.name,
    email: decoded.email,
    picture: decoded.picture,
  });

  const profile: CachedProfile = {
    userId: user.googleId,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    email: user.email,
    cachedAt: Date.now(),
  };
  profileCache.set(sub, profile);
  profileCache.set(user.googleId, profile);
  return profile;
}

export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: Error) => void
): Promise<void> {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('No auth token'));

  try {
    const decoded = jwt.verify(token, env.NEXTAUTH_SECRET) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };

    const rawSub = decoded.sub;
    if (!rawSub) return next(new Error('Invalid token'));

    const profile = await resolveProfile(rawSub, decoded);

    (socket as AuthenticatedSocket).userId = profile.userId;
    (socket as AuthenticatedSocket).displayName = profile.displayName;
    (socket as AuthenticatedSocket).avatarUrl = profile.avatarUrl;
    (socket as AuthenticatedSocket).email = profile.email;

    next();
  } catch (e) {
    logger.warn('Socket auth failed', e);
    next(new Error('Invalid token'));
  }
}
