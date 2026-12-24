import { Router } from 'express';
import { verifyToken, signupEmail, loginEmail, oauthSync, linkPassword } from '../controllers/auth.controller';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
router.post('/verify', verifyToken);
router.post('/signup', signupEmail);
router.post('/login-email', loginEmail);
router.post('/oauth-sync', oauthSync);
router.post('/link-password', authMiddleware, linkPassword);

export default router;
