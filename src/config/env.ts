import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('5000').transform(Number),

  DB_HOST:     z.string().min(1, 'DB_HOST is required'),
  DB_PORT:     z.string().default('5432').transform(Number),
  DB_NAME:     z.string().min(1, 'DB_NAME is required'),
  DB_USER:     z.string().min(1, 'DB_USER is required'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD is required'),
  DB_SSL:      z.string().default('false').transform(v => v === 'true'),
  DB_POOL_MAX: z.string().default('20').transform(Number),

  JWT_SECRET:             z.string().min(32, 'JWT_SECRET must be at least 32 chars'),
  JWT_EXPIRES_IN:         z.string().default('1d'),
  JWT_REFRESH_SECRET:     z.string().min(32).optional(),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  CORS_ORIGIN:   z.string().default('http://localhost:3000'),
  RATE_LIMIT_WINDOW_MS: z.string().default('900000').transform(Number),
  RATE_LIMIT_MAX:       z.string().default('100').transform(Number),

  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;
export type Env = typeof env;
