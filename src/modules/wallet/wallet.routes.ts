import { Router } from 'express';
import { walletController } from './wallet.controller';
import { authenticate, requireRole } from '../../shared/middleware/auth.middleware';
import { paymentRateLimiter } from '../../shared/middleware/rateLimiter.middleware';

const router = Router();

router.use(authenticate);

router.get('/:id', walletController.getById);

router.get('/department/:departmentId', walletController.getByDepartment);

router.post('/:id/credit', requireRole('ADMIN'), walletController.credit);

router.post('/:id/pay', paymentRateLimiter, walletController.pay);

export default router;
