import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserDoc } from '../models/User.model';
import { findOrUpsertUserFromIdentity } from '../services/userSync.service';

export interface AuthRequest extends Request {
  userId?: string;
  userDoc?: UserDoc;
}

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No token' });
    return;
  }

  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.NEXTAUTH_SECRET) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };
    if (!decoded.sub) throw new Error('No sub');

    const user = await findOrUpsertUserFromIdentity({
      sub: decoded.sub,
      name: decoded.name,
      email: decoded.email,
      picture: decoded.picture,
    });

    // Keep userId consistent across HTTP and WebSocket as canonical user.googleId
    req.userId = user.googleId;
    req.userDoc = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}
