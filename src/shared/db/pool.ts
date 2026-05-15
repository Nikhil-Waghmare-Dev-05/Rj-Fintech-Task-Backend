import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from '../../config/env';
import { logger } from '../logger/logger';

export const pool = new Pool({
  host:     env.DB_HOST,
  port:     env.DB_PORT,
  database: env.DB_NAME,
  user:     env.DB_USER,
  password: env.DB_PASSWORD,
  max:      env.DB_POOL_MAX,
  idleTimeoutMillis:       30000,
  connectionTimeoutMillis: 5000,
  ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
});

pool.on('connect', () => {
  logger.debug('PostgreSQL client connected from pool');
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle PostgreSQL client', { err: String(err) });
  process.exit(1);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  try {
    const result = await pool.query<T>(text, params);
    const duration = Date.now() - start;
    logger.debug('DB query executed', { duration, rows: result.rowCount });
    return result;
  } catch (err) {
    logger.error('DB query failed', { err: String(err), query: text });
    throw err;
  }
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('DB transaction rolled back', { err: String(err) });
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseConnection(): Promise<void> {
  try {
    await query('SELECT 1');
    logger.info('✅ Database connection established');
  } catch (err) {
    logger.error('❌ Database connection failed', { err: String(err) });
    throw err;
  }
}
