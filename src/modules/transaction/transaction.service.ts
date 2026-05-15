import { transactionRepository } from './transaction.repository';
import { walletRepository } from '../wallet/wallet.repository';
import { NotFoundError, ForbiddenError } from '../../shared/errors/AppError';
import { parsePagination } from '../../shared/utils/response';
import { Transaction, TransactionWithUser } from './transaction.model';

export const transactionService = {
  async getByWallet(
    walletId: string,
    queryParams: Record<string, unknown>,
    requestingUser: { sub: string; role: string; departmentId?: string }
  ): Promise<{
    transactions: TransactionWithUser[];
    total: number;
    page: number;
    limit: number;
  }> {
    const wallet = await walletRepository.findById(walletId);
    if (!wallet) throw new NotFoundError('Wallet');

    if (requestingUser.role === 'MEMBER') {
      if (wallet.department_id !== requestingUser.departmentId) {
        throw new ForbiddenError('You can only view your own department wallet');
      }
    }

    const { page, limit, offset } = parsePagination(queryParams);
    const type   = queryParams['type'] as 'CREDIT' | 'DEBIT' | undefined;
    const status = queryParams['status'] as string | undefined;

    const { rows, total } = await transactionRepository.findByWalletId(walletId, limit, offset, type, status);

    return { transactions: rows, total, page, limit };
  },

  async getById(transactionId: string): Promise<TransactionWithUser> {
    const tx = await transactionRepository.findById(transactionId);
    if (!tx) throw new NotFoundError('Transaction');
    return tx;
  },

  async getStats(walletId: string): Promise<{
    total_credits: string;
    total_debits:  string;
    tx_count:      string;
    wallet_id:     string;
  }> {
    const wallet = await walletRepository.findById(walletId);
    if (!wallet) throw new NotFoundError('Wallet');

    const stats = await transactionRepository.getWalletStats(walletId);
    return { ...stats, wallet_id: walletId };
  },

  async updateStatus(
    transactionId: string,
    status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVERSED',
    requestingUser: { sub: string; role: string; departmentId?: string }
  ): Promise<Transaction> {
    if (requestingUser.role !== 'ADMIN') {
      throw new ForbiddenError('Only admins can update transaction statuses');
    }
    const tx = await transactionRepository.findById(transactionId);
    if (!tx) throw new NotFoundError('Transaction');

    const updatedTx = await transactionRepository.updateStatus(transactionId, status);
    if (!updatedTx) throw new NotFoundError('Transaction');
    return updatedTx;
  },
};
