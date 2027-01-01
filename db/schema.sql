CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','restricted','suspended')),
  strikes INTEGER NOT NULL DEFAULT 0 CHECK (strikes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ads (
  id BIGSERIAL PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES users(id),
  side VARCHAR(4) NOT NULL CHECK (side IN ('BUY','SELL')),
  rate_etb NUMERIC(18,6) NOT NULL CHECK (rate_etb > 0),
  available_usdt NUMERIC(24,8) NOT NULL CHECK (available_usdt > 0),
  min_etb NUMERIC(18,2) NOT NULL CHECK (min_etb > 0),
  max_etb NUMERIC(18,2) NOT NULL CHECK (max_etb >= min_etb),
  payment_methods TEXT[] NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trades (
  id BIGSERIAL PRIMARY KEY,
  ad_id BIGINT NOT NULL REFERENCES ads(id),
  buyer_id BIGINT NOT NULL REFERENCES users(id),
  seller_id BIGINT NOT NULL REFERENCES users(id),
  amount_usdt NUMERIC(24,8) NOT NULL CHECK (amount_usdt > 0),
  amount_etb NUMERIC(18,2) NOT NULL CHECK (amount_etb > 0),
  rate_etb NUMERIC(18,6) NOT NULL CHECK (rate_etb > 0),
  payment_method TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'AWAITING_PAYMENT'
    CHECK (status IN ('AWAITING_PAYMENT','PAID','DISPUTED','RELEASED','REFUNDED','CANCELLED')),
  escrow_chain VARCHAR(32) NOT NULL DEFAULT 'BSC_TESTNET',
  escrow_contract VARCHAR(42),
  escrow_tx_hash VARCHAR(66),
  payment_marked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trade_messages (
  id BIGSERIAL PRIMARY KEY,
  trade_id BIGINT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
  sender_id BIGINT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 3000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disputes (
  id BIGSERIAL PRIMARY KEY,
  trade_id BIGINT NOT NULL UNIQUE REFERENCES trades(id),
  opened_by BIGINT NOT NULL REFERENCES users(id),
  reason VARCHAR(64) NOT NULL,
  details TEXT NOT NULL,
  evidence_url TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','UNDER_REVIEW','RESOLVED')),
  decision VARCHAR(16) CHECK (decision IN ('BUYER','SELLER')),
  moderator_id BIGINT REFERENCES users(id),
  moderator_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT REFERENCES users(id),
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id BIGINT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ads_market ON ads(side, active, rate_etb);
CREATE INDEX IF NOT EXISTS idx_trades_buyer ON trades(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trades_seller ON trades(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_trade ON trade_messages(trade_id, created_at);
CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(status, created_at);
