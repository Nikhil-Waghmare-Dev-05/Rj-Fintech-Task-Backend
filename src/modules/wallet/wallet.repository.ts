import { PoolClient } from 'pg';
import { query } from '../../shared/db/pool';
import { Wallet, WalletWithDepartment } from './wallet.model';

export const walletRepository = {
  async create(departmentId: string, currency: string, client: PoolClient): Promise<Wallet> {
    const result = await client.query<Wallet>(
      `INSERT INTO wallets (department_id, currency)
       VALUES ($1, $2)
       RETURNING *`,
      [departmentId, currency]
    );
    return result.rows[0];
  },

  async findById(id: string): Promise<WalletWithDepartment | null> {
    const result = await query<WalletWithDepartment>(
      `SELECT w.*, d.name AS department_name, d.code AS department_code
       FROM wallets w
       JOIN departments d ON d.id = w.department_id
       WHERE w.id = $1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async findByDepartmentId(departmentId: string): Promise<WalletWithDepartment | null> {
    const result = await query<WalletWithDepartment>(
      `SELECT w.*, d.name AS department_name, d.code AS department_code
       FROM wallets w
       JOIN departments d ON d.id = w.department_id
       WHERE w.department_id = $1`,
      [departmentId]
    );
    return result.rows[0] ?? null;
  },

  async atomicDebit(
    walletId: string,
    amount: string,
    client: PoolClient
  ): Promise<Wallet | null> {
    const result = await client.query<Wallet>(
      `UPDATE wallets
       SET balance = balance - $1, updated_at = NOW()
       WHERE id = $2
         AND balance >= $1
         AND is_active = TRUE
       RETURNING *`,
      [amount, walletId]
    );
    return result.rows[0] ?? null;
  },

  async credit(
    walletId: string,
    amount: string,
    client: PoolClient
  ): Promise<Wallet> {
    const result = await client.query<Wallet>(
      `UPDATE wallets
       SET balance = balance + $1, updated_at = NOW()
       WHERE id = $2 AND is_active = TRUE
       RETURNING *`,
      [amount, walletId]
    );
    return result.rows[0];
  },

  async findIdempotencyKey(
    idempotencyKey: string,
    walletId: string,
    client: PoolClient
  ): Promise<{ transaction_id: string; response_body: unknown } | null> {
    const result = await client.query<{ transaction_id: string; response_body: unknown }>(
      `SELECT transaction_id, response_body
       FROM idempotency_keys
       WHERE idempotency_key = $1
         AND wallet_id = $2
         AND expires_at > NOW()`,
      [idempotencyKey, walletId]
    );
    return result.rows[0] ?? null;
  },

  async storeIdempotencyKey(
    idempotencyKey: string,
    walletId: string,
    transactionId: string,
    responseBody: unknown,
    client: PoolClient
  ): Promise<void> {
    await client.query(
      `INSERT INTO idempotency_keys (idempotency_key, wallet_id, transaction_id, response_body)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (idempotency_key, wallet_id) DO NOTHING`,
      [idempotencyKey, walletId, transactionId, JSON.stringify(responseBody)]
    );
  },
};
