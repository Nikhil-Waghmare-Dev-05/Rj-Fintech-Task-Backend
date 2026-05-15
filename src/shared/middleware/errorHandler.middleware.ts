import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, isAppError, IdempotencyConflictError } from '../errors/AppError';
import { logger } from '../logger/logger';
import { sendSuccess, sendError } from '../utils/response';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof IdempotencyConflictError) {
    sendSuccess(res, err.cachedResponse, 'Duplicate request — returning cached result', 200);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.flatten().fieldErrors;
    logger.warn('Validation error', { path: req.path, details: JSON.stringify(details) });
    sendError(res, 'Validation failed', 422, 'VALIDATION_ERROR', details);
    return;
  }

  if (isAppError(err)) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { path: req.path, method: req.method, stack: err.stack });
    } else {
      logger.warn(err.message, { code: err.code, path: req.path });
    }
    sendError(res, err.message, err.statusCode, err.code, err.details);
    return;
  }

  if (err && typeof err === 'object' && 'code' in err) {
    const pgErr = err as { code: string; detail?: string; constraint?: string };
    if (pgErr.code === '23505') {
      logger.warn('Unique constraint violation', { path: req.path, detail: pgErr.detail });
      sendError(res, 'Resource already exists', 409, 'CONFLICT', { detail: pgErr.detail });
      return;
    }
    if (pgErr.code === '23503') {
      logger.warn('Foreign key violation');
      sendError(res, 'Referenced resource not found', 422, 'FK_VIOLATION');
      return;
    }
    if (pgErr.code === '23514') {
      logger.warn('Check constraint violation', { constraint: pgErr.constraint });
      sendError(res, 'Operation violates data constraints', 422, 'CONSTRAINT_VIOLATION');
      return;
    }
  }

  logger.error('Unhandled error', { err: String(err), path: req.path, method: req.method });
  sendError(res, 'Internal server error', 500, 'INTERNAL_ERROR');
}
