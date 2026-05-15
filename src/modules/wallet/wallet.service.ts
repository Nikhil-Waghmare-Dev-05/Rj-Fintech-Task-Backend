import { withTransaction } from '../../shared/db/pool';
import { walletRepository } from './wallet.repository';
import { transactionRepository } from '../transaction/transaction.repository';
import { CreditInput, PayInput } from './wallet.validation';
import {
  NotFoundError,
  InsufficientFundsError,
  WalletLockedError,
  IdempotencyConflictError,
} from '../../shared/errors/AppError';
import { logger } from '../../shared/logger/logger';
import { Transaction } from '../transaction/transaction.model';
import { WalletWithDepartment } from './wallet.model';

export const walletService = {
  async getById(walletId: string): Promise<WalletWithDepartment> {
    const wallet = await walletRepository.findById(walletId);
    if (!wallet) throw new NotFoundError('Wallet');
    return wallet;
  },

  async getByDepartment(departmentId: string): Promise<WalletWithDepartment> {
    const wallet = await walletRepository.findByDepartmentId(departmentId);
    if (!wallet) throw new NotFoundError('Wallet for this department');
    return wallet;
  },

  async credit(walletId: string, input: CreditInput, userId: string): Promise<Transaction> {
    return withTransaction(async (client) => {
      const wallet = await walletRepository.findById(walletId);
      if (!wallet)          throw new NotFoundError('Wallet');
      if (!wallet.is_active) throw new WalletLockedError();

      const updated = await walletRepository.credit(walletId, input.amount, client);

      const tx = await transactionRepository.insert(
        {
          walletId,
          type:          'CREDIT',
          amount:        input.amount,
          balanceBefore: (parseFloat(updated.balance) - parseFloat(input.amount)).toString(),
          balanceAfter:  updated.balance,
          description:   input.description,
          reference_id:  input.reference_id,
          initiatedBy:   userId,
        },
        client
      );

      logger.info('Wallet credited', { transactionId: tx.id, walletId, amount: input.amount, userId });

      return tx;
    });
  },

  async pay(walletId: string, input: PayInput, userId: string): Promise<Transaction> {
    const idempotencyKey = input.idempotency_key;

    const result = await withTransaction(async (client) => {
      const cached = await walletRepository.findIdempotencyKey(idempotencyKey, walletId, client);
      if (cached) {
        logger.info('Idempotency hit — returning cached result', { walletId, idempotencyKey });
        return { cached: cached.response_body as Transaction };
      }

      const wallet = await walletRepository.findById(walletId);
      if (!wallet)          throw new NotFoundError('Wallet');
      if (!wallet.is_active) throw new WalletLockedError();

      const updated = await walletRepository.atomicDebit(walletId, input.amount, client);
      if (!updated) {
        const currentWallet = await walletRepository.findById(walletId);
        const failTx = await transactionRepository.insert({
          walletId,
          type:          'DEBIT',
          amount:        input.amount,
          balanceBefore: currentWallet?.balance || '0',
          balanceAfter:  currentWallet?.balance || '0',
          description:   `(REJECTED) ${input.description}`,
          reference_id:  input.reference_id,
          initiatedBy:   userId,
          status:        'FAILED',
        }, client);

        await walletRepository.storeIdempotencyKey(idempotencyKey, walletId, failTx.id, failTx, client);
        
        // Return the error instead of throwing inside the transaction
        // to allow the FAILED record to be COMMITTED.
        return { 
          error: new InsufficientFundsError(
            parseFloat(currentWallet?.balance || '0'),
            parseFloat(input.amount)
          ) 
        };
      }

      const tx = await transactionRepository.insert({
        walletId,
        type:          'DEBIT',
        amount:        input.amount,
        balanceBefore: (parseFloat(updated.balance) + parseFloat(input.amount)).toString(),
        balanceAfter:  updated.balance,
        description:   input.description,
        reference_id:  input.reference_id,
        initiatedBy:   userId,
        status:        'COMPLETED',
      }, client);

      await walletRepository.storeIdempotencyKey(idempotencyKey, walletId, tx.id, tx, client);
      return { tx };
    });

    if (result.cached) return result.cached;
    if (result.error)  throw result.error;
    return result.tx!;
  },
};
