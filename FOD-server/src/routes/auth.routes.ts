import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { verifyToken, signupEmail, loginEmail, oauthSync, linkPassword } from '../controllers/auth.controller';
import { authMiddleware } from '../middleware/authMiddleware';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const router = Router();
router.post('/verify', verifyToken);
router.post('/signup', authLimiter, signupEmail);
router.post('/login-email', authLimiter, loginEmail);
router.post('/oauth-sync', oauthSync);
router.post('/link-password', authLimiter, authMiddleware, linkPassword);

export default router;
