import { Router } from 'express';
import { departmentController } from './department.controller';
import { authenticate, requireRole } from '../../shared/middleware/auth.middleware';

const router = Router();

router.get('/public', departmentController.listPublic);

router.use(authenticate);

router.get('/', departmentController.listAll);
router.get('/:id', departmentController.getById);
router.post('/', requireRole('ADMIN'), departmentController.create);
router.patch('/:id', requireRole('ADMIN'), departmentController.update);
router.delete('/:id', requireRole('ADMIN'), departmentController.delete);

export default router;
