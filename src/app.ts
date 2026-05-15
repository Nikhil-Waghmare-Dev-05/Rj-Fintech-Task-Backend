import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { requestIdMiddleware } from './shared/middleware/requestId.middleware';
import { rateLimiter } from './shared/middleware/rateLimiter.middleware';
import { errorHandler } from './shared/middleware/errorHandler.middleware';
import { logger } from './shared/logger/logger';

import authRoutes from './modules/auth/auth.routes';
import departmentRoutes from './modules/department/department.routes';
import walletRoutes from './modules/wallet/wallet.routes';
import transactionRoutes from './modules/transaction/transaction.routes';

export function createApp(): Application {
  const app = express();

  app.use(helmet());
  app.use(cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Idempotency-Key'],
    exposedHeaders: ['X-Request-ID'],
  }));

  app.use(rateLimiter);
  app.use(requestIdMiddleware);

  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use((req, _res, next) => {
    logger.http('Incoming request', { method: req.method, url: req.url, ip: req.ip ?? 'unknown' });
    next();
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'rj-fintech-backend',
      timestamp: new Date().toISOString(),
      env: env.NODE_ENV,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/departments', departmentRoutes);
  app.use('/api/wallets', walletRoutes);
  app.use('/api/transactions', transactionRoutes);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: 'Route not found',
      timestamp: new Date().toISOString(),
    });
  });

  app.use(errorHandler);

  return app;
}
