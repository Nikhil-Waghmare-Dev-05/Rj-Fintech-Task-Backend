// ─── Transaction Model ─────────────────────────────────────────────────────────
export type TransactionType = 'CREDIT' | 'DEBIT';
export type TransactionStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVERSED' | 'REJECTED';

export interface Transaction {
  id: string;
  wallet_id: string;
  type: TransactionType;
  amount: string;
  balance_before: string;
  balance_after: string;
  description: string | null;
  reference_id: string | null;
  initiated_by: string | null;
  status: TransactionStatus;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

export interface TransactionWithUser extends Transaction {
  initiated_by_name: string | null;
  initiated_by_email: string | null;
  department_id: string;
  currency: string;
}

// ─── Insert payload ────────────────────────────────────────────────────────────
export interface InsertTransactionPayload {
  walletId: string;
  type: TransactionType;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  description?: string;
  reference_id?: string;
  initiatedBy?: string;
  status?: TransactionStatus;
  metadata?: Record<string, unknown>;
}
