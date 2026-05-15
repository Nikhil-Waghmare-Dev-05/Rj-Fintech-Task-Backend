import { Response as ExpressResponse } from 'express';

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  error?: {
    code: string;
    details?: unknown;
  };
  meta?: Record<string, unknown>;
  timestamp: string;
}

export function sendSuccess<T>(
  res: ExpressResponse,
  data: T,
  message = 'Success',
  statusCode = 200,
  meta?: Record<string, unknown>
): void {
  const response: ApiResponse<T> = {
    success:   true,
    message,
    data,
    meta,
    timestamp: new Date().toISOString(),
  };
  res.status(statusCode).json(response);
}

export function sendError(
  res: ExpressResponse,
  message: string,
  statusCode = 500,
  code = 'INTERNAL_ERROR',
  details?: unknown
): void {
  const response: ApiResponse = {
    success: false,
    message,
    error: { code, details },
    timestamp: new Date().toISOString(),
  };
  res.status(statusCode).json(response);
}

export interface PaginationMeta {
  page:       number;
  limit:      number;
  total:      number;
  totalPages: number;
  hasNext:    boolean;
  hasPrev:    boolean;
}

export function sendPaginated<T>(
  res: ExpressResponse,
  data: T[],
  pagination: PaginationMeta,
  message = 'Success'
): void {
  sendSuccess(res, data, message, 200, { pagination });
}

import { Request, Response, NextFunction, RequestHandler } from 'express';

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function parsePagination(query: Record<string, unknown>): { page: number; limit: number; offset: number } {
  const page  = Math.max(1, parseInt(String(query['page']  || '1'), 10));
  const limit = Math.min(100, Math.max(1, parseInt(String(query['limit'] || '20'), 10)));
  return { page, limit, offset: (page - 1) * limit };
}
