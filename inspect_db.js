
const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

async function showData() {
  try {
    console.log('--- USERS ---');
    const users = await pool.query('SELECT id, full_name, email, role, department_id, is_active FROM users');
    console.table(users.rows);

    console.log('\n--- DEPARTMENTS ---');
    const depts = await pool.query('SELECT id, name, code, is_active FROM departments');
    console.table(depts.rows);

    console.log('\n--- WALLETS ---');
    const wallets = await pool.query('SELECT id, department_id, balance, currency FROM wallets');
    console.table(wallets.rows);

    console.log('\n--- RECENT TRANSACTIONS ---');
    const txs = await pool.query('SELECT type, amount, description, status, created_at FROM transactions ORDER BY created_at DESC LIMIT 5');
    console.table(txs.rows);

  } catch (err) {
    console.error('Error querying database:', err.message);
  } finally {
    await pool.end();
  }
}

showData();
