import { Router } from 'express';
import { transactionController } from './transaction.controller';
import { authenticate } from '../../shared/middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/wallet/:walletId', transactionController.getByWallet);

router.get('/wallet/:walletId/stats', transactionController.getStats);

router.get('/:id', transactionController.getById);

router.put('/:id/status', transactionController.updateStatus);

export default router;
