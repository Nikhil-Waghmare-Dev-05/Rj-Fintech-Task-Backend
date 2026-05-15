/**
 * Integration Tests: Payment API
 * Tests the full payment flow through the HTTP layer with a real DB connection.
 */
import supertest from 'supertest';
import { createApp } from '../../app';
import { pool } from '../../shared/db/pool';
import { v4 as uuidv4 } from 'uuid';

const app     = createApp();
const request = supertest(app);

let adminToken:    string;
let memberToken:   string;
let deptId:        string;
let walletId:      string;

const adminCredentials  = { email: 'admin@rjfintech.com',      password: 'Admin@123' };
const memberEmail       = `member-${Date.now()}@test.com`;
const memberPassword    = 'Member@Test1';

beforeAll(async () => {
  // Login admin
  const loginRes = await request.post('/api/auth/login').send(adminCredentials);
  expect(loginRes.status).toBe(200);
  adminToken = loginRes.body.data.tokens.accessToken;

  // Create test department
  const code    = `INT${Date.now().toString().slice(-5)}`;
  const deptRes = await request
    .post('/api/departments')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: `Integration Test ${code}`, code });
  expect(deptRes.status).toBe(201);
  deptId   = deptRes.body.data.id;
  walletId = deptRes.body.data.wallet_id;

  // Register & login member
  await request.post('/api/auth/register').send({
    email:         memberEmail,
    password:      memberPassword,
    full_name:     'Test Member',
    role:          'MEMBER',
    department_id: deptId,
  });
  const memberLogin = await request.post('/api/auth/login').send({ email: memberEmail, password: memberPassword });
  memberToken = memberLogin.body.data.tokens.accessToken;
});

afterAll(async () => {
  await pool.query(`DELETE FROM idempotency_keys WHERE wallet_id = $1`, [walletId]).catch(() => {});
  await pool.query(`DELETE FROM transactions     WHERE wallet_id = $1`, [walletId]).catch(() => {});
  await pool.query(`DELETE FROM wallets          WHERE id        = $1`, [walletId]).catch(() => {});
  await pool.query(`DELETE FROM users            WHERE email     = $1`, [memberEmail]).catch(() => {});
  await pool.query(`DELETE FROM departments      WHERE id        = $1`, [deptId]).catch(() => {});
  await pool.end();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Health Check', () => {
  it('GET /health → 200', async () => {
    const res = await request.get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Auth API', () => {
  it('POST /api/auth/login with valid credentials → 200 with token', async () => {
    const res = await request.post('/api/auth/login').send(adminCredentials);
    expect(res.status).toBe(200);
    expect(res.body.data.tokens.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('ADMIN');
  });

  it('POST /api/auth/login with bad password → 401', async () => {
    const res = await request.post('/api/auth/login').send({ email: adminCredentials.email, password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('GET /api/auth/profile without token → 401', async () => {
    const res = await request.get('/api/auth/profile');
    expect(res.status).toBe(401);
  });

  it('GET /api/auth/profile with valid token → 200', async () => {
    const res = await request.get('/api/auth/profile').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(adminCredentials.email);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Wallet API', () => {
  it('GET /api/wallets/:id → returns wallet', async () => {
    const res = await request.get(`/api/wallets/${walletId}`).set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(walletId);
    expect(parseFloat(res.body.data.balance)).toBe(0);
  });

  it('POST /api/wallets/:id/credit → credits wallet (ADMIN)', async () => {
    const res = await request
      .post(`/api/wallets/${walletId}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '500.00', description: 'Integration test credit' });
    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('CREDIT');
    expect(res.body.data.amount).toBe('500.00');
  });

  it('POST /api/wallets/:id/credit → FORBIDDEN for MEMBER', async () => {
    const res = await request
      .post(`/api/wallets/${walletId}/credit`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ amount: '100.00', description: 'Should fail' });
    expect(res.status).toBe(403);
  });

  it('POST /api/wallets/:id/pay → deducts from balance', async () => {
    const res = await request
      .post(`/api/wallets/${walletId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Idempotency-Key', uuidv4())
      .send({ amount: '100.00', description: 'Test payment' });
    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('DEBIT');

    // Verify balance updated
    const wallet = await request.get(`/api/wallets/${walletId}`).set('Authorization', `Bearer ${adminToken}`);
    expect(parseFloat(wallet.body.data.balance)).toBe(400);
  });

  it('POST /api/wallets/:id/pay without idempotency key → 422', async () => {
    const res = await request
      .post(`/api/wallets/${walletId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '50.00', description: 'No idem key' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/wallets/:id/pay → insufficient funds → 422 INSUFFICIENT_FUNDS', async () => {
    const res = await request
      .post(`/api/wallets/${walletId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Idempotency-Key', uuidv4())
      .send({ amount: '99999.00', description: 'Overdraft attempt' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INSUFFICIENT_FUNDS');
  });

  it('POST /api/wallets/:id/pay with same idempotency key → returns cached (200)', async () => {
    const key = uuidv4();
    // First payment
    const first = await request
      .post(`/api/wallets/${walletId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Idempotency-Key', key)
      .send({ amount: '10.00', description: 'Idem test' });
    expect(first.status).toBe(201);

    // Duplicate — same key
    const second = await request
      .post(`/api/wallets/${walletId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-Idempotency-Key', key)
      .send({ amount: '10.00', description: 'Idem test' });
    expect(second.status).toBe(200);                          // cached
    expect(second.body.data.id).toBe(first.body.data.id);    // same tx id
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Transaction API', () => {
  it('GET /api/transactions/wallet/:walletId → paginated ledger', async () => {
    const res = await request
      .get(`/api/transactions/wallet/${walletId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.pagination).toBeDefined();
  });

  it('GET /api/transactions/wallet/:walletId/stats → aggregated stats', async () => {
    const res = await request
      .get(`/api/transactions/wallet/${walletId}/stats`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(parseFloat(res.body.data.total_credits)).toBeGreaterThan(0);
  });

  it('MEMBER cannot view other department wallet transactions → 403', async () => {
    // Create a second department wallet for isolation
    const code    = `SEC${Date.now().toString().slice(-5)}`;
    const deptRes = await request
      .post('/api/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Other Dept ${code}`, code });
    const otherWalletId = deptRes.body.data.wallet_id;

    const res = await request
      .get(`/api/transactions/wallet/${otherWalletId}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(res.status).toBe(403);
  });
});
