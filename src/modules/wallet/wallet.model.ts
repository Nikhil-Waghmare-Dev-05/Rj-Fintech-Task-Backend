// ─── Wallet Model ─────────────────────────────────────────────────────────────
export interface Wallet {
  id:            string;
  department_id: string;
  balance:       string;   // NUMERIC comes back as string from pg
  currency:      string;
  is_active:     boolean;
  created_at:    Date;
  updated_at:    Date;
}

export interface WalletWithDepartment extends Wallet {
  department_name: string;
  department_code: string;
}
