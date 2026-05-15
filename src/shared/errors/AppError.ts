export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    isOperational = true,
    details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: unknown) {
    super(message, 400, 'BAD_REQUEST', true, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 422, 'VALIDATION_ERROR', true, details);
  }
}

export class InsufficientFundsError extends AppError {
  constructor(available?: number, requested?: number) {
    const msg = available !== undefined && requested !== undefined
      ? `Insufficient funds: available ${available}, requested ${requested}`
      : 'Insufficient funds in wallet';
    super(msg, 422, 'INSUFFICIENT_FUNDS');
  }
}

export class WalletLockedError extends AppError {
  constructor() {
    super('Wallet is currently locked or inactive', 423, 'WALLET_LOCKED');
  }
}

export class IdempotencyConflictError extends AppError {
  public readonly cachedResponse: unknown;
  constructor(cachedResponse: unknown) {
    super('Duplicate request — returning cached result', 200, 'IDEMPOTENCY_HIT');
    this.cachedResponse = cachedResponse;
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
