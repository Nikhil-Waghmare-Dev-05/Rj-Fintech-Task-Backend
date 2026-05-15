// ─── Department Model ─────────────────────────────────────────────────────────
export interface Department {
  id:          string;
  name:        string;
  code:        string;
  description: string | null;
  is_active:   boolean;
  created_at:  Date;
  updated_at:  Date;
}

export interface DepartmentWithWallet extends Department {
  wallet_id:      string | null;
  wallet_balance: string | null;
  wallet_currency: string | null;
}
