-- ============================================================
-- Departmental Expense Wallet — Database Schema
-- Production-Grade PostgreSQL Schema
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- DEPARTMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS departments (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(100) NOT NULL UNIQUE,
  code        VARCHAR(20)  NOT NULL UNIQUE,
  description TEXT,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ============================================================
-- USERS
-- ============================================================
CREATE TYPE user_role AS ENUM ('ADMIN', 'MEMBER');

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(150) NOT NULL,
  role          user_role    NOT NULL DEFAULT 'MEMBER',
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_department_id ON users(department_id);

-- ============================================================
-- WALLETS (one per department)
-- ============================================================
CREATE TABLE IF NOT EXISTS wallets (
  id            UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  department_id UUID          NOT NULL UNIQUE REFERENCES departments(id) ON DELETE RESTRICT,
  balance       NUMERIC(15,2) NOT NULL DEFAULT 0.00,
  currency      VARCHAR(3)    NOT NULL DEFAULT 'USD',
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT balance_non_negative CHECK (balance >= 0)
);

CREATE INDEX idx_wallets_department_id ON wallets(department_id);

-- ============================================================
-- TRANSACTIONS (immutable ledger)
-- ============================================================
CREATE TYPE transaction_type   AS ENUM ('CREDIT', 'DEBIT');
CREATE TYPE transaction_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REVERSED');

CREATE TABLE IF NOT EXISTS transactions (
  id              UUID             PRIMARY KEY DEFAULT uuid_generate_v4(),
  wallet_id       UUID             NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  type            transaction_type NOT NULL,
  amount          NUMERIC(15,2)   NOT NULL CHECK (amount > 0),
  balance_before  NUMERIC(15,2)   NOT NULL,
  balance_after   NUMERIC(15,2)   NOT NULL,
  description     TEXT,
  reference_id    VARCHAR(100),
  initiated_by    UUID             REFERENCES users(id) ON DELETE SET NULL,
  status          transaction_status NOT NULL DEFAULT 'COMPLETED',
  metadata        JSONB,
  created_at      TIMESTAMPTZ      NOT NULL DEFAULT NOW()
  -- NO updated_at — transactions are IMMUTABLE
);

-- Enforce immutability at DB level
CREATE RULE no_update_transactions AS ON UPDATE TO transactions DO INSTEAD NOTHING;
CREATE RULE no_delete_transactions AS ON DELETE TO transactions DO INSTEAD NOTHING;

CREATE INDEX idx_transactions_wallet_id    ON transactions(wallet_id);
CREATE INDEX idx_transactions_created_at   ON transactions(created_at DESC);
CREATE INDEX idx_transactions_wallet_date  ON transactions(wallet_id, created_at DESC);
CREATE INDEX idx_transactions_type         ON transactions(type);
CREATE INDEX idx_transactions_initiated_by ON transactions(initiated_by);

-- ============================================================
-- IDEMPOTENCY KEYS (duplicate payment prevention)
-- ============================================================
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id             UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  idempotency_key VARCHAR(255) NOT NULL,
  wallet_id      UUID        NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  transaction_id UUID        REFERENCES transactions(id) ON DELETE SET NULL,
  request_hash   VARCHAR(64),
  response_body  JSONB,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  CONSTRAINT uq_idempotency_key_wallet UNIQUE (idempotency_key, wallet_id)
);

CREATE INDEX idx_idempotency_key           ON idempotency_keys(idempotency_key);
CREATE INDEX idx_idempotency_wallet_id     ON idempotency_keys(wallet_id);
CREATE INDEX idx_idempotency_expires_at    ON idempotency_keys(expires_at);

-- ============================================================
-- AUTO-UPDATE updated_at TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_wallets_updated_at
  BEFORE UPDATE ON wallets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- SEED DATA
-- ============================================================

-- 1. Departments
INSERT INTO departments (id, name, code, description) VALUES
('a0000000-0000-0000-0000-000000000001', 'Finance', 'FIN', 'Finance and Administration Department'),
('a0000000-0000-0000-0000-000000000002', 'Marketing', 'MKT', 'Marketing and Brand Strategy'),
('a0000000-0000-0000-0000-000000000003', 'Operations', 'OPS', 'Global Operations and Logistics'),
('a0000000-0000-0000-0000-000000000004', 'Engineering', 'ENG', 'Software Engineering and Product')
ON CONFLICT (id) DO NOTHING;

-- 2. Wallets (Initialize with 50,000 INR as per requirement)
INSERT INTO wallets (department_id, balance, currency) VALUES
('a0000000-0000-0000-0000-000000000001', 50000.00, 'INR'),
('a0000000-0000-0000-0000-000000000002', 50000.00, 'INR'),
('a0000000-0000-0000-0000-000000000003', 50000.00, 'INR'),
('a0000000-0000-0000-0000-000000000004', 50000.00, 'INR')
ON CONFLICT (department_id) DO NOTHING;

-- 3. Users (3 Admins per Department)
-- Password for all: Admin@123
INSERT INTO users (email, password_hash, full_name, role, department_id) VALUES
-- Finance Users
('fin.admin1@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Finance Admin 1', 'ADMIN', 'a0000000-0000-0000-0000-000000000001'),
('fin.admin2@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Finance Admin 2', 'ADMIN', 'a0000000-0000-0000-0000-000000000001'),
('fin.admin3@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Finance Admin 3', 'ADMIN', 'a0000000-0000-0000-0000-000000000001'),

-- Marketing Users
('mkt.admin1@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Marketing Admin 1', 'ADMIN', 'a0000000-0000-0000-0000-000000000002'),
('mkt.admin2@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Marketing Admin 2', 'ADMIN', 'a0000000-0000-0000-0000-000000000002'),
('mkt.admin3@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Marketing Admin 3', 'ADMIN', 'a0000000-0000-0000-0000-000000000002'),

-- Operations Users
('ops.admin1@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Operations Admin 1', 'ADMIN', 'a0000000-0000-0000-0000-000000000003'),
('ops.admin2@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Operations Admin 2', 'ADMIN', 'a0000000-0000-0000-0000-000000000003'),
('ops.admin3@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Operations Admin 3', 'ADMIN', 'a0000000-0000-0000-0000-000000000003'),

-- Engineering Users
('eng.admin1@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Engineering Admin 1', 'ADMIN', 'a0000000-0000-0000-0000-000000000004'),
('eng.admin2@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Engineering Admin 2', 'ADMIN', 'a0000000-0000-0000-0000-000000000004'),
('eng.admin3@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'Engineering Admin 3', 'ADMIN', 'a0000000-0000-0000-0000-000000000004'),

-- Original Admin
('admin@rjfintech.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6hsxq.pHl6', 'System Administrator', 'ADMIN', 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (email) DO NOTHING;
