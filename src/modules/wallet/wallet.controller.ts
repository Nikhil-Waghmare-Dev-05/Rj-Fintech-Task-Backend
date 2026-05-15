import { Request, Response, NextFunction } from 'express';
import { walletService } from './wallet.service';
import { creditSchema, paySchema } from './wallet.validation';
import { sendSuccess, asyncHandler } from '../../shared/utils/response';
import { UnauthorizedError } from '../../shared/errors/AppError';

export const walletController = {
  getById: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const wallet = await walletService.getById(req.params['id']!);
    sendSuccess(res, wallet, 'Wallet retrieved');
  }),

  getByDepartment: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const wallet = await walletService.getByDepartment(req.params['departmentId']!);
    sendSuccess(res, wallet, 'Wallet retrieved');
  }),

  credit: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    const { params, body } = creditSchema.parse({ params: req.params, body: req.body });
    const tx = await walletService.credit(params.id, body, req.user.sub);
    sendSuccess(res, tx, 'Wallet credited', 201);
  }),

  pay: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    const { params, headers, body } = paySchema.parse({
      params:  req.params,
      headers: req.headers,
      body:    req.body,
    });

    const payInput = {
      ...body,
      idempotency_key: headers['x-idempotency-key'],
    };

    const tx = await walletService.pay(params.id, payInput, req.user.sub);
    sendSuccess(res, tx, 'Payment processed', 201);
  }),
};
