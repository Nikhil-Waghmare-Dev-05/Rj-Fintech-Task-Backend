import { Router } from 'express';
import { authController } from './auth.controller';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { authRateLimiter } from '../../shared/middleware/rateLimiter.middleware';

const router = Router();

router.post('/register', authRateLimiter, authController.register);
router.post('/login', authController.login);
router.get('/profile', authenticate, authController.getProfile);

export default router;
