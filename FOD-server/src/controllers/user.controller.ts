import { Response } from 'express';
import { AuthRequest } from '../middleware/authMiddleware';
import { User } from '../models/User.model';
import { GameHistory } from '../models/GameHistory.model';
import { COSMETIC_CATALOG, findCosmeticItem } from '../config/cosmetics';

export async function getMe(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userDoc) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const userWithAuth = await User.findById(req.userDoc._id).select('+password');
  if (!userWithAuth) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const plain = userWithAuth.toObject();
  const hasPassword = Boolean(plain.password);
  delete plain.password;

  const isGuest = plain.googleId.startsWith('guest_') || plain.email.endsWith('@guest.fod.com');
  const linkedAccounts = {
    google: !isGuest && (!plain.googleId.startsWith('email:') || Boolean(plain.linkedGoogleId)),
    email: !isGuest && (hasPassword || plain.googleId.startsWith('email:')),
  };

  res.json({ ...plain, linkedAccounts });
}

export async function updateMe(req: AuthRequest, res: Response): Promise<void> {
  const { skillLevel, preferredLanguages } = req.body;
  const update: Record<string, unknown> = {};

  if (skillLevel) update.skillLevel = skillLevel;
  if (preferredLanguages) update.preferredLanguages = preferredLanguages;

  const user = await User.findByIdAndUpdate(req.userDoc?._id, { $set: update }, { returnDocument: 'after' });
  res.json(user);
}

export async function getProfile(req: AuthRequest, res: Response): Promise<void> {
  const rawId = req.params.userId;
  const userIdParam = Array.isArray(rawId) ? rawId[0] : rawId;
  const query = userIdParam.match(/^[0-9a-fA-F]{24}$/)
    ? { $or: [{ _id: userIdParam }, { googleId: userIdParam }] }
    : { googleId: userIdParam };

  const user = await User.findOne(query).select('displayName avatarUrl stats skillLevel');
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(user);
}

export async function getCosmeticsCatalog(_req: AuthRequest, res: Response): Promise<void> {
  res.json({ items: COSMETIC_CATALOG });
}

export async function unlockAndEquipCosmetic(req: AuthRequest, res: Response): Promise<void> {
  if (!req.userDoc) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
  const item = findCosmeticItem(itemId);
  if (!item) {
    res.status(400).json({ error: 'Unknown cosmetic item' });
    return;
  }

  const ownedList = item.slot === 'skin'
    ? (req.userDoc.cosmetics?.ownedSkins ?? ['default'])
    : (req.userDoc.cosmetics?.ownedHats ?? ['none']);
  const alreadyOwned = item.requiredXp === 0 || ownedList.includes(item.id);
  const currentXp = req.userDoc.stats?.xp ?? 0;

  if (!alreadyOwned && currentXp < item.requiredXp) {
    res.status(403).json({
      error: `Requires ${item.requiredXp} XP (need ${item.requiredXp - currentXp} more XP)`,
    });
    return;
  }

  const ownedField = item.slot === 'skin' ? 'cosmetics.ownedSkins' : 'cosmetics.ownedHats';
  const selectedField = item.slot === 'skin' ? 'cosmetics.selectedSkin' : 'cosmetics.selectedHat';

  const updated = await User.findByIdAndUpdate(
    req.userDoc._id,
    {
      $addToSet: { [ownedField]: item.id },
      $set: { [selectedField]: item.id },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    cosmetics: updated.cosmetics,
    stats: updated.stats,
  });
}

export async function getHistory(req: AuthRequest, res: Response): Promise<void> {
  const page = parseInt(req.query.page as string) || 1;
  const limit = 10;

  const history = await GameHistory.find({ 'players.userId': req.userId })
    .sort({ playedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  res.json(history);
}
