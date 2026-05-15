import winston from 'winston';
import { AsyncLocalStorage } from 'async_hooks';
import { env } from '../../config/env';

interface RequestContext {
  requestId: string;
  userId?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

const contextFormat = winston.format((info) => {
  const ctx = requestContext.getStore();
  if (ctx) {
    info['requestId'] = ctx.requestId;
    if (ctx.userId) info['userId'] = ctx.userId;
  }
  return info;
});

const developmentFormat = winston.format.combine(
  contextFormat(),
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.printf(({ timestamp, level, message, requestId, ...meta }) => {
    const rid = requestId ? ` [${String(requestId)}]` : '';
    const cleaned = Object.fromEntries(
      Object.entries(meta).filter(([k]) => !['service'].includes(k))
    );
    const metaStr = Object.keys(cleaned).length ? ` ${JSON.stringify(cleaned)}` : '';
    return `${String(timestamp)} ${level}${rid}: ${String(message)}${metaStr}`;
  })
);

const productionFormat = winston.format.combine(
  contextFormat(),
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const winstonLogger = winston.createLogger({
  level:       env.LOG_LEVEL,
  defaultMeta: { service: 'rj-fintech-backend' },
  format:      env.NODE_ENV === 'production' ? productionFormat : developmentFormat,
  transports: [
    new winston.transports.Console(),
    ...(env.NODE_ENV === 'production'
      ? [
          new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
          new winston.transports.File({ filename: 'logs/combined.log' }),
        ]
      : []),
  ],
});

export const logger = {
  error: (msg: string, meta?: Record<string, unknown>) => winstonLogger.error(msg, meta ?? {}),
  warn:  (msg: string, meta?: Record<string, unknown>) => winstonLogger.warn(msg, meta ?? {}),
  info:  (msg: string, meta?: Record<string, unknown>) => winstonLogger.info(msg, meta ?? {}),
  http:  (msg: string, meta?: Record<string, unknown>) => winstonLogger.http(msg, meta ?? {}),
  debug: (msg: string, meta?: Record<string, unknown>) => winstonLogger.debug(msg, meta ?? {}),
};
