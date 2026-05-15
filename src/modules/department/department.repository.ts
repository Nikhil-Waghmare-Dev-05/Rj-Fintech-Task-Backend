import { PoolClient } from 'pg';
import { query } from '../../shared/db/pool';
import { Department, DepartmentWithWallet } from './department.model';

export const departmentRepository = {
  async findAll(): Promise<DepartmentWithWallet[]> {
    const result = await query<DepartmentWithWallet>(
      `SELECT d.*, w.id AS wallet_id, w.balance AS wallet_balance, w.currency AS wallet_currency
       FROM departments d
       LEFT JOIN wallets w ON w.department_id = d.id
       WHERE d.is_active = TRUE
       ORDER BY d.name ASC`
    );
    return result.rows;
  },

  async findAllPublic(): Promise<Partial<Department>[]> {
    const result = await query<Department>(
      `SELECT id, name, code 
       FROM departments 
       WHERE is_active = TRUE
       ORDER BY name ASC`
    );
    return result.rows;
  },

  async findById(id: string): Promise<DepartmentWithWallet | null> {
    const result = await query<DepartmentWithWallet>(
      `SELECT d.*, w.id AS wallet_id, w.balance AS wallet_balance, w.currency AS wallet_currency
       FROM departments d
       LEFT JOIN wallets w ON w.department_id = d.id
       WHERE d.id = $1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async findByCode(code: string): Promise<Department | null> {
    const result = await query<Department>(
      `SELECT * FROM departments WHERE code = $1`,
      [code]
    );
    return result.rows[0] ?? null;
  },

  async create(
    name: string,
    code: string,
    description: string | undefined,
    client: PoolClient
  ): Promise<Department> {
    const result = await client.query<Department>(
      `INSERT INTO departments (name, code, description)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, code.toUpperCase(), description ?? null]
    );
    return result.rows[0];
  },

  async update(
    id: string,
    fields: Partial<Pick<Department, 'name' | 'description' | 'is_active'>>
  ): Promise<Department | null> {
    const setClauses: string[] = [];
    const values: unknown[]    = [];
    let   paramIdx = 1;

    if (fields.name        !== undefined) { setClauses.push(`name = $${paramIdx++}`);        values.push(fields.name); }
    if (fields.description !== undefined) { setClauses.push(`description = $${paramIdx++}`); values.push(fields.description); }
    if (fields.is_active   !== undefined) { setClauses.push(`is_active = $${paramIdx++}`);   values.push(fields.is_active); }
    if (setClauses.length === 0) return null;

    values.push(id);
    const result = await query<Department>(
      `UPDATE departments SET ${setClauses.join(', ')} WHERE id = $${paramIdx} RETURNING *`,
      values
    );
    return result.rows[0] ?? null;
  },

  async delete(id: string): Promise<boolean> {
    const result = await query(
      `UPDATE departments SET is_active = FALSE WHERE id = $1`,
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  },
};
