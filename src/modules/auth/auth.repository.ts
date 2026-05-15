import { PoolClient } from 'pg';
import { query } from '../../shared/db/pool';

export interface UserRow {
  id:            string;
  email:         string;
  password_hash: string;
  full_name:     string;
  role:          'ADMIN' | 'MEMBER';
  department_id: string | null;
  is_active:     boolean;
  created_at:    Date;
}

export const authRepository = {
  async findByEmail(email: string): Promise<UserRow | null> {
    const result = await query<UserRow>(
      `SELECT id, email, password_hash, full_name, role, department_id, is_active, created_at
       FROM users WHERE email = $1 AND is_active = TRUE`,
      [email]
    );
    return result.rows[0] ?? null;
  },

  async findById(id: string): Promise<UserRow | null> {
    const result = await query<UserRow>(
      `SELECT id, email, password_hash, full_name, role, department_id, is_active, created_at
       FROM users WHERE id = $1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async create(
    email: string,
    passwordHash: string,
    fullName: string,
    role: 'ADMIN' | 'MEMBER',
    departmentId?: string,
    client?: PoolClient
  ): Promise<UserRow> {
    const exec = client ? client.query.bind(client) : query;
    const result = await (exec as typeof query)<UserRow>(
      `INSERT INTO users (email, password_hash, full_name, role, department_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, password_hash, full_name, role, department_id, is_active, created_at`,
      [email, passwordHash, fullName, role, departmentId ?? null]
    );
    return result.rows[0];
  },
};
