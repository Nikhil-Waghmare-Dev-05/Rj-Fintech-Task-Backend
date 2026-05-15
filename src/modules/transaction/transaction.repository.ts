import { PoolClient } from 'pg';
import { query } from '../../shared/db/pool';
import { Transaction, TransactionWithUser, InsertTransactionPayload, TransactionStatus } from './transaction.model';

export const transactionRepository = {
  async insert(payload: InsertTransactionPayload, client: PoolClient): Promise<Transaction> {
    const result = await client.query<Transaction>(
      `INSERT INTO transactions
         (wallet_id, type, amount, balance_before, balance_after, description, reference_id, initiated_by, status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        payload.walletId,
        payload.type,
        payload.amount,
        payload.balanceBefore,
        payload.balanceAfter,
        payload.description ?? null,
        payload.reference_id ?? null,
        payload.initiatedBy ?? null,
        payload.status ?? 'COMPLETED',
        payload.metadata ? JSON.stringify(payload.metadata) : null,
      ]
    );
    return result.rows[0];
  },

  async findByWalletId(
    walletId: string,
    limit: number,
    offset: number,
    type?: 'CREDIT' | 'DEBIT',
    status?: string
  ): Promise<{ rows: TransactionWithUser[]; total: number }> {
    const conditions = ['t.wallet_id = $1'];
    const values: unknown[] = [walletId];
    let paramIdx = 2;

    if (type) {
      conditions.push(`t.type = $${paramIdx++}`);
      values.push(type);
    }
    if (status) {
      conditions.push(`t.status = $${paramIdx++}`);
      values.push(status);
    }

    const where = conditions.join(' AND ');

    const [dataResult, countResult] = await Promise.all([
      query<TransactionWithUser>(
        `SELECT t.*,
                u.full_name  AS initiated_by_name,
                u.email      AS initiated_by_email,
                w.department_id,
                w.currency
         FROM transactions t
         JOIN wallets w ON w.id = t.wallet_id
         LEFT JOIN users u ON u.id = t.initiated_by
         WHERE ${where}
         ORDER BY t.created_at DESC
         LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
        [...values, limit, offset]
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM transactions t WHERE ${where}`,
        values
      ),
    ]);

    return {
      rows: dataResult.rows,
      total: parseInt(countResult.rows[0].count, 10),
    };
  },

  async findById(id: string): Promise<TransactionWithUser | null> {
    const result = await query<TransactionWithUser>(
      `SELECT t.*,
              u.full_name  AS initiated_by_name,
              u.email      AS initiated_by_email,
              w.department_id,
              w.currency
       FROM transactions t
       JOIN wallets w ON w.id = t.wallet_id
       LEFT JOIN users u ON u.id = t.initiated_by
       WHERE t.id = $1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async getWalletStats(walletId: string): Promise<{
    total_credits: string;
    total_debits: string;
    tx_count: string;
  }> {
    const result = await query<{ total_credits: string; total_debits: string; tx_count: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'CREDIT' THEN amount ELSE 0 END), 0) AS total_credits,
         COALESCE(SUM(CASE WHEN type = 'DEBIT'  THEN amount ELSE 0 END), 0) AS total_debits,
         COUNT(*) AS tx_count
       FROM transactions
       WHERE wallet_id = $1`,
      [walletId]
    );
    return result.rows[0];
  },

  async updateStatus(id: string, status: TransactionStatus): Promise<Transaction | null> {
    const result = await query<Transaction>(
      `UPDATE transactions SET status = $1 WHERE id = $2 RETURNING *`,
      [status, id]
    );
    return result.rows[0] ?? null;
  },
};
