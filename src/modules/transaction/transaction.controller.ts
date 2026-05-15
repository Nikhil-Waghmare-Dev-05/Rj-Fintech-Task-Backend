import { Request, Response, NextFunction } from 'express';
import { transactionService } from './transaction.service';
import { sendSuccess, sendPaginated, asyncHandler } from '../../shared/utils/response';
import { UnauthorizedError } from '../../shared/errors/AppError';

export const transactionController = {
  getByWallet: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();

    const result = await transactionService.getByWallet(
      req.params['walletId']!,
      req.query as Record<string, unknown>,
      { sub: req.user.sub, role: req.user.role, departmentId: req.user.departmentId }
    );

    const totalPages = Math.ceil(result.total / result.limit);

    sendPaginated(res, result.transactions, {
      page:       result.page,
      limit:      result.limit,
      total:      result.total,
      totalPages,
      hasNext:    result.page < totalPages,
      hasPrev:    result.page > 1,
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const tx = await transactionService.getById(req.params['id']!);
    sendSuccess(res, tx, 'Transaction retrieved');
  }),

  getStats: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const stats = await transactionService.getStats(req.params['walletId']!);
    sendSuccess(res, stats, 'Wallet stats retrieved');
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    const status = req.body.status as 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVERSED';
    const tx = await transactionService.updateStatus(
      req.params['id']!,
      status,
      { sub: req.user.sub, role: req.user.role, departmentId: req.user.departmentId }
    );
    sendSuccess(res, tx, 'Transaction status updated');
  }),
};
