/**
 * Unit Tests: Wallet Service
 * Tests business logic with mocked repository — no real DB needed
 */
import { walletService } from '../../modules/wallet/wallet.service';
import { walletRepository } from '../../modules/wallet/wallet.repository';
import { transactionRepository } from '../../modules/transaction/transaction.repository';
import {
  InsufficientFundsError,
  NotFoundError,
  WalletLockedError,
  IdempotencyConflictError,
} from '../../shared/errors/AppError';

// ── Mock repositories ──────────────────────────────────────────────────────────
jest.mock('../../modules/wallet/wallet.repository');
jest.mock('../../modules/transaction/transaction.repository');
jest.mock('../../shared/db/pool', () => ({
  withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => {
    // Simulate a mock client
    const mockClient = {};
    return fn(mockClient);
  }),
  pool: { end: jest.fn() },
}));

const mockWallet = {
  id:              'wallet-uuid-1',
  department_id:   'dept-uuid-1',
  balance:         '1000.00',
  currency:        'USD',
  is_active:       true,
  created_at:      new Date(),
  updated_at:      new Date(),
  department_name: 'Engineering',
  department_code: 'ENG',
};

const mockTransaction = {
  id:             'tx-uuid-1',
  wallet_id:      'wallet-uuid-1',
  type:           'DEBIT' as const,
  amount:         '100.00',
  balance_before: '1000.00',
  balance_after:  '900.00',
  description:    'Test payment',
  reference_id:   null,
  initiated_by:   'user-uuid-1',
  status:         'COMPLETED' as const,
  metadata:       null,
  created_at:     new Date(),
};

describe('WalletService.pay()', () => {
  const mockedWalletRepo  = walletRepository  as jest.Mocked<typeof walletRepository>;
  const mockedTxRepo      = transactionRepository as jest.Mocked<typeof transactionRepository>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should process a payment successfully', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue(null);
    mockedWalletRepo.findById.mockResolvedValue(mockWallet);
    mockedWalletRepo.atomicDebit.mockResolvedValue({ ...mockWallet, balance: '900.00' });
    mockedTxRepo.insert.mockResolvedValue(mockTransaction);
    mockedWalletRepo.storeIdempotencyKey.mockResolvedValue(undefined);

    const result = await walletService.pay(
      'wallet-uuid-1',
      { amount: '100.00', description: 'Test payment', idempotency_key: 'idem-key-1' },
      'user-uuid-1'
    );

    expect(result).toMatchObject({ id: 'tx-uuid-1', type: 'DEBIT', amount: '100.00' });
    expect(mockedWalletRepo.atomicDebit).toHaveBeenCalledWith('wallet-uuid-1', '100.00', expect.anything());
    expect(mockedTxRepo.insert).toHaveBeenCalledTimes(1);
    expect(mockedWalletRepo.storeIdempotencyKey).toHaveBeenCalledTimes(1);
  });

  it('should throw InsufficientFundsError when atomic debit returns null', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue(null);
    mockedWalletRepo.findById.mockResolvedValue({ ...mockWallet, balance: '50.00' });
    mockedWalletRepo.atomicDebit.mockResolvedValue(null); // ← insufficient funds

    await expect(
      walletService.pay(
        'wallet-uuid-1',
        { amount: '100.00', description: 'Test', idempotency_key: 'idem-key-2' },
        'user-uuid-1'
      )
    ).rejects.toThrow(InsufficientFundsError);

    expect(mockedTxRepo.insert).not.toHaveBeenCalled();
    expect(mockedWalletRepo.storeIdempotencyKey).not.toHaveBeenCalled();
  });

  it('should return cached response on duplicate idempotency key', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue({
      transaction_id: 'tx-uuid-1',
      response_body:  mockTransaction,
    });

    await expect(
      walletService.pay(
        'wallet-uuid-1',
        { amount: '100.00', description: 'Test', idempotency_key: 'idem-key-1' },
        'user-uuid-1'
      )
    ).rejects.toThrow(IdempotencyConflictError);

    // Should not execute any financial operations
    expect(mockedWalletRepo.atomicDebit).not.toHaveBeenCalled();
    expect(mockedTxRepo.insert).not.toHaveBeenCalled();
  });

  it('should throw NotFoundError when wallet does not exist', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue(null);
    mockedWalletRepo.findById.mockResolvedValue(null);

    await expect(
      walletService.pay(
        'non-existent-wallet',
        { amount: '100.00', description: 'Test', idempotency_key: 'idem-key-3' },
        'user-uuid-1'
      )
    ).rejects.toThrow(NotFoundError);
  });

  it('should throw WalletLockedError when wallet is inactive', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue(null);
    mockedWalletRepo.findById.mockResolvedValue({ ...mockWallet, is_active: false });

    await expect(
      walletService.pay(
        'wallet-uuid-1',
        { amount: '100.00', description: 'Test', idempotency_key: 'idem-key-4' },
        'user-uuid-1'
      )
    ).rejects.toThrow(WalletLockedError);
  });

  it('should not insert transaction if atomicDebit fails', async () => {
    mockedWalletRepo.findIdempotencyKey.mockResolvedValue(null);
    mockedWalletRepo.findById.mockResolvedValue(mockWallet);
    mockedWalletRepo.atomicDebit.mockResolvedValue(null);

    await expect(
      walletService.pay(
        'wallet-uuid-1',
        { amount: '999999.00', description: 'Huge payment', idempotency_key: 'idem-key-5' },
        'user-uuid-1'
      )
    ).rejects.toThrow(InsufficientFundsError);

    // Ledger must remain untouched
    expect(mockedTxRepo.insert).toHaveBeenCalledTimes(0);
  });
});

describe('WalletService.credit()', () => {
  const mockedWalletRepo = walletRepository as jest.Mocked<typeof walletRepository>;
  const mockedTxRepo     = transactionRepository as jest.Mocked<typeof transactionRepository>;

  beforeEach(() => jest.clearAllMocks());

  it('should credit wallet and create transaction record', async () => {
    mockedWalletRepo.findById.mockResolvedValue(mockWallet);
    mockedWalletRepo.credit.mockResolvedValue({ ...mockWallet, balance: '1500.00' });
    mockedTxRepo.insert.mockResolvedValue({ ...mockTransaction, type: 'CREDIT', amount: '500.00' });

    const result = await walletService.credit(
      'wallet-uuid-1',
      { amount: '500.00', description: 'Monthly budget allocation' },
      'admin-uuid-1'
    );

    expect(result.type).toBe('CREDIT');
    expect(result.amount).toBe('500.00');
    expect(mockedWalletRepo.credit).toHaveBeenCalledWith('wallet-uuid-1', '500.00', expect.anything());
  });
});
