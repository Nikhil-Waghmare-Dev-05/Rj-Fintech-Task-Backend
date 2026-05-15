/**
 * Concurrency Simulation Test
 *
 * Demonstrates that the atomic conditional UPDATE strategy prevents:
 * 1. Race conditions
 * 2. Double-spending
 * 3. Negative balance (overdraft)
 *
 * Two scenarios:
 * A) High-volume: 20 concurrent payments of $10 against a $200 wallet → all succeed
 * B) Edge case: 10 concurrent payments of $50 against a $100 wallet → only 2 succeed
 */

import supertest from 'supertest';
import { createApp } from '../../app';
import { pool, withTransaction } from '../../shared/db/pool';
import { v4 as uuidv4 } from 'uuid';

const app     = createApp();
const request = supertest(app);

// ── Test data ──────────────────────────────────────────────────────────────────
let adminToken: string;
let testWalletId: string;
let testDepartmentId: string;

async function cleanupTestData() {
  await pool.query(`DELETE FROM idempotency_keys WHERE wallet_id = $1`, [testWalletId]).catch(() => {});
  await pool.query(`DELETE FROM transactions     WHERE wallet_id = $1`, [testWalletId]).catch(() => {});
  await pool.query(`DELETE FROM wallets          WHERE id        = $1`, [testWalletId]).catch(() => {});
  await pool.query(`DELETE FROM departments      WHERE id        = $1`, [testDepartmentId]).catch(() => {});
}

beforeAll(async () => {
  // Login as admin
  const loginRes = await request
    .post('/api/auth/login')
    .send({ email: 'admin@rjfintech.com', password: 'Admin@123' });

  if (loginRes.status !== 200) {
    throw new Error(`Admin login failed: ${JSON.stringify(loginRes.body)}`);
  }
  adminToken = loginRes.body.data.tokens.accessToken;

  // Create a fresh test department
  const deptCode = `TEST${Date.now().toString().slice(-4)}`;
  const deptRes  = await request
    .post('/api/departments')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: `Concurrency Test Dept ${deptCode}`, code: deptCode });

  testDepartmentId = deptRes.body.data.id;
  testWalletId     = deptRes.body.data.wallet_id;
});

afterAll(async () => {
  await cleanupTestData();
  await pool.end();
});

// ──────────────────────────────────────────────────────────────────────────────
describe('Scenario A: High-Volume Concurrent Payments (all should succeed)', () => {
  it('should process 20 concurrent $10 payments against a $200 wallet with zero overdraft', async () => {
    // Credit $200 to wallet
    await request
      .post(`/api/wallets/${testWalletId}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '200.00', description: 'Concurrency test seed — Scenario A' });

    // Fire 20 simultaneous $10 payments
    const PAYMENT_COUNT = 20;
    const PAYMENT_AMT   = '10.00';

    const paymentPromises = Array.from({ length: PAYMENT_COUNT }, (_, i) =>
      request
        .post(`/api/wallets/${testWalletId}/pay`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Idempotency-Key', uuidv4())
        .send({ amount: PAYMENT_AMT, description: `Concurrent payment ${i + 1}` })
    );

    const results = await Promise.all(paymentPromises);

    const successes = results.filter(r => r.status === 201);
    const failures  = results.filter(r => r.status !== 201);

    console.log(`\n[Scenario A] Successes: ${successes.length} | Failures: ${failures.length}`);

    // All 20 payments must succeed ($200 / $10 = exactly 20)
    expect(successes.length).toBe(PAYMENT_COUNT);
    expect(failures.length).toBe(0);

    // Verify final balance is exactly $0
    const walletRes = await request
      .get(`/api/wallets/${testWalletId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(parseFloat(walletRes.body.data.balance)).toBe(0);

    // Verify exactly 21 transactions (1 credit + 20 debits)
    const txRes = await request
      .get(`/api/transactions/wallet/${testWalletId}?limit=100`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(txRes.body.meta.pagination.total).toBe(PAYMENT_COUNT + 1);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
describe('Scenario B: Competing Payments — Insufficient Funds Edge Case', () => {
  it('should allow only 2 of 10 concurrent $50 payments against a $100 wallet', async () => {
    // Credit $100
    await request
      .post(`/api/wallets/${testWalletId}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '100.00', description: 'Concurrency test seed — Scenario B' });

    // Fire 10 simultaneous $50 payments
    const PAYMENT_COUNT = 10;
    const PAYMENT_AMT   = '50.00';

    const paymentPromises = Array.from({ length: PAYMENT_COUNT }, (_, i) =>
      request
        .post(`/api/wallets/${testWalletId}/pay`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Idempotency-Key', uuidv4())
        .send({ amount: PAYMENT_AMT, description: `Competing payment ${i + 1}` })
    );

    const results = await Promise.all(paymentPromises);

    const successes = results.filter(r => r.status === 201);
    const failures  = results.filter(r => r.status === 422 && r.body.error?.code === 'INSUFFICIENT_FUNDS');

    console.log(`\n[Scenario B] Successes: ${successes.length} | Insufficient Funds: ${failures.length}`);

    // Exactly 2 should succeed ($100 / $50 = 2)
    expect(successes.length).toBe(2);
    expect(failures.length).toBe(8);

    // Final balance must be $0 — never negative
    const walletRes = await request
      .get(`/api/wallets/${testWalletId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const finalBalance = parseFloat(walletRes.body.data.balance);
    expect(finalBalance).toBeGreaterThanOrEqual(0);
    expect(finalBalance).toBe(0);

    console.log(`\n✅ Final balance after competing payments: $${finalBalance} (no overdraft)`);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
describe('Scenario C: Idempotency — Same key sent multiple times', () => {
  it('should deduct only once for repeated requests with the same idempotency key', async () => {
    // Credit $500
    await request
      .post(`/api/wallets/${testWalletId}/credit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: '500.00', description: 'Idempotency test seed' });

    const IDEM_KEY = uuidv4();

    // Send same payment 5 times with identical idempotency key
    const dupePromises = Array.from({ length: 5 }, () =>
      request
        .post(`/api/wallets/${testWalletId}/pay`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Idempotency-Key', IDEM_KEY)
        .send({ amount: '100.00', description: 'Idempotency test payment' })
    );

    const results = await Promise.all(dupePromises);

    // All should return 200/201
    results.forEach(r => expect([200, 201]).toContain(r.status));

    // Balance should only have been reduced by $100 once
    const walletRes = await request
      .get(`/api/wallets/${testWalletId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const finalBalance = parseFloat(walletRes.body.data.balance);
    expect(finalBalance).toBe(400); // $500 - $100 = $400

    console.log(`\n✅ Idempotency verified: balance is $${finalBalance} (deducted only once)`);
  });
});
