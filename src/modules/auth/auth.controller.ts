import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service';
import { registerSchema, loginSchema } from './auth.validation';
import { sendSuccess, asyncHandler } from '../../shared/utils/response';
import { UnauthorizedError } from '../../shared/errors/AppError';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const { body } = registerSchema.parse({ body: req.body });
    const result = await authService.register(body);
    sendSuccess(res, result, 'Registration successful', 201);
  }),

  login: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const { body } = loginSchema.parse({ body: req.body });
    const result = await authService.login(body);
    sendSuccess(res, result, 'Login successful');
  }),

  getProfile: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    const profile = await authService.getProfile(req.user.sub);
    sendSuccess(res, profile, 'Profile retrieved');
  }),
};
