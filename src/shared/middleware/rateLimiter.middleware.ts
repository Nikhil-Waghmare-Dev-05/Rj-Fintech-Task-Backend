import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';
import { sendError } from '../utils/response';

export const rateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max:      env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders:   false,
  handler: (_req, res) => {
    sendError(res, 'Too many requests — please try again later', 429, 'RATE_LIMIT_EXCEEDED');
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      10,
  standardHeaders: true,
  legacyHeaders:   false,
  handler: (_req, res) => {
    sendError(res, 'Too many authentication attempts — please try again later', 429, 'AUTH_RATE_LIMIT');
  },
});

export const paymentRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max:      30,
  standardHeaders: true,
  legacyHeaders:   false,
  handler: (_req, res) => {
    sendError(res, 'Payment rate limit exceeded', 429, 'PAYMENT_RATE_LIMIT');
  },
});
