import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto';
import { env } from '../config/env';
import { User } from '../models/User.model';
import { AuthRequest } from '../middleware/authMiddleware';
import { findOrUpsertUserFromIdentity, isRealEmail } from '../services/userSync.service';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function checkPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const [salt, hash] = parts;
  const hashBuf = Buffer.from(hash, 'hex');
  if (hashBuf.length !== 64) return false;
  const supplied = scryptSync(password, salt, 64);
  return timingSafeEqual(hashBuf, supplied);
}

export async function verifyToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { token } = req.body;
  if (!token) {
    res.status(400).json({ error: 'Token required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.NEXTAUTH_SECRET) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };

    if (!decoded.sub) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    const user = await findOrUpsertUserFromIdentity({
      sub: decoded.sub,
      name: decoded.name,
      email: decoded.email,
      picture: decoded.picture,
    });

    res.json({ userId: user.googleId, displayName: user.displayName });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Invalid token' });
    } else {
      next(error);
    }
  }
}

export async function signupEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password, displayName } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const existing = await User.findOne({ email: normalizedEmail }).select('+password');
    if (existing) {
      if (existing.password) {
        res.status(409).json({ error: 'Email already registered. Please sign in instead.' });
      } else {
        res.status(409).json({
          error: 'This email is already registered with Google. Sign in with Google, then set a password in Profile.',
        });
      }
      return;
    }

    const hashed = hashPassword(password);
    const user = await User.create({
      googleId: `email:${normalizedEmail}`,
      email: normalizedEmail,
      displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim() : normalizedEmail.split('@')[0],
      avatarUrl: '',
      password: hashed,
    });

    res.status(201).json({ ok: true, userId: user._id });
  } catch (error) {
    next(error);
  }
}

/**
 * Resolves a verified OAuth sign-in from NextAuth to a canonical User record so
 * Google and Email sign-ins sharing an email converge on the same account and stats.
 */
export async function oauthSync(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const rawAssertion = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : (typeof req.body?.assertion === 'string' ? req.body.assertion : '');

    if (!rawAssertion) {
      res.status(401).json({ error: 'OAuth sync assertion required' });
      return;
    }

    const verified = jwt.verify(rawAssertion, env.NEXTAUTH_SECRET) as {
      purpose?: string;
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
      emailVerified?: boolean;
    };

    if (verified.purpose !== 'oauth-sync' || !verified.sub) {
      res.status(401).json({ error: 'Invalid OAuth sync assertion' });
      return;
    }

    const normalized = (verified.email ?? '').trim().toLowerCase();
    const allowEmailLink = verified.emailVerified !== false && isRealEmail(normalized);

    const user = await findOrUpsertUserFromIdentity({
      sub: verified.sub,
      name: verified.name,
      email: allowEmailLink ? normalized : undefined,
      picture: verified.picture,
      linkGoogleSub: allowEmailLink,
    });

    res.json({
      sub: user.googleId,
      name: user.displayName,
      email: user.email,
      picture: user.avatarUrl,
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Invalid OAuth sync assertion' });
      return;
    }
    next(error);
  }
}

/**
 * Sets or updates an Email login password on the currently authenticated non-guest account
 * (for example, letting a Google user also sign in with Email + Password).
 */
export async function linkPassword(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const userDoc = req.userDoc;
    if (!userDoc) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (userDoc.googleId.startsWith('guest_') || userDoc.email.endsWith('@guest.fod.com')) {
      res.status(400).json({ error: 'Guest sessions cannot link an email password' });
      return;
    }

    const { password } = req.body;
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const hashed = hashPassword(password);
    await User.findByIdAndUpdate(userDoc._id, { $set: { password: hashed } });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}

export async function loginEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user || !user.password) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = checkPassword(password, user.password);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const payload = {
      sub: user.googleId,
      name: user.displayName,
      email: user.email,
      picture: user.avatarUrl || '',
    };
    
    const token = jwt.sign(payload, env.NEXTAUTH_SECRET, { expiresIn: '7d' });

    res.json({
      ...payload,
      token,
    });
  } catch (error) {
    next(error);
  }
}
