import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import { getMe, updateMe, getProfile, getHistory, getCosmeticsCatalog, unlockAndEquipCosmetic } from '../controllers/user.controller';

const router = Router();
router.get('/cosmetics', getCosmeticsCatalog);
router.use(authMiddleware);
router.get('/me', getMe);
router.patch('/me', updateMe);
router.patch('/cosmetics', unlockAndEquipCosmetic);
router.get('/me/history', getHistory);
router.get('/:userId', getProfile);

export default router;
