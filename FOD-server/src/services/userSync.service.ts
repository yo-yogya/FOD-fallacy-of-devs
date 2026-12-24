import { User, UserDoc } from '../models/User.model';

export interface IdentityPayload {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  linkGoogleSub?: boolean;
}

/** Normalizes an arbitrary email or synthesizes a local placeholder for guest/legacy identities. */
export function normalizeEmail(email: string | undefined, fallbackSub: string): string {
  const trimmed = (email ?? '').trim().toLowerCase();
  return trimmed || `${fallbackSub}@users.fod.local`;
}

/** Returns true when an email represents a real user address rather than a synthetic guest/fallback address. */
export function isRealEmail(email: string): boolean {
  return Boolean(email && !email.endsWith('@guest.fod.com') && !email.endsWith('@users.fod.local'));
}

function buildLookupFilters(sub: string, safeEmail: string): Array<Record<string, unknown>> {
  const filters: Array<Record<string, unknown>> = [{ googleId: sub }, { linkedGoogleId: sub }];
  if (isRealEmail(safeEmail)) {
    filters.push({ email: safeEmail });
  }
  return filters;
}

/**
 * Resolves an existing user by external identity ID or verified email, or creates one.
 * Links a Google subject onto an existing email account when requested so users do not
 * hit duplicate-email errors when switching between Email and Google login.
 */
export async function findOrUpsertUserFromIdentity(params: IdentityPayload): Promise<UserDoc> {
  const safeEmail = normalizeEmail(params.email, params.sub);
  const filters = buildLookupFilters(params.sub, safeEmail);

  const existing = await User.findOne({ $or: filters });
  if (existing) {
    existing.lastSeen = new Date();
    if (!existing.avatarUrl && params.picture) {
      existing.avatarUrl = params.picture;
    }
    if (
      (!existing.displayName || existing.displayName === 'Player' || existing.displayName === 'Anonymous') &&
      params.name?.trim()
    ) {
      existing.displayName = params.name.trim();
    }
    if (
      params.linkGoogleSub &&
      existing.googleId !== params.sub &&
      !existing.linkedGoogleId &&
      !params.sub.startsWith('email:') &&
      !params.sub.startsWith('guest_')
    ) {
      existing.linkedGoogleId = params.sub;
    }
    await existing.save();
    return existing;
  }

  const fallbackName = isRealEmail(safeEmail) ? safeEmail.split('@')[0] : 'Player';
  const displayName = params.name?.trim() || fallbackName;

  try {
    return await User.create({
      googleId: params.sub,
      email: safeEmail,
      displayName,
      avatarUrl: params.picture ?? '',
      lastSeen: new Date(),
    });
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      const raced = await User.findOne({ $or: filters });
      if (raced) return raced;
    }
    throw err;
  }
}
