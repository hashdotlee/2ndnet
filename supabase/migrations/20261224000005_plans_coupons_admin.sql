-- Phase 7: Subscription Plans, Free Trial Coupons & Admin Revenue Management

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS plan_id TEXT NOT NULL DEFAULT 'free'
    CHECK (plan_id IN ('free', 'personal', 'pro')),
  ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  plan_id TEXT NOT NULL CHECK (plan_id IN ('personal', 'pro')),
  duration_days INT NOT NULL DEFAULT 30 CHECK (duration_days > 0),
  discount_percent INT NOT NULL DEFAULT 100 CHECK (discount_percent BETWEEN 1 AND 100),
  max_uses INT NOT NULL DEFAULT 100 CHECK (max_uses > 0),
  used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('personal', 'pro')),
  coupon_code TEXT REFERENCES coupons(code) ON DELETE SET NULL,
  original_amount_vnd BIGINT NOT NULL DEFAULT 0,
  paid_amount_vnd BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'pending')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_orders_user ON subscription_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_orders_status ON subscription_orders (status, created_at DESC);

ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read active coupons"
  ON coupons FOR SELECT TO authenticated USING (is_active = true);

CREATE POLICY "Owner read own subscription_orders"
  ON subscription_orders FOR SELECT USING (auth.uid() = user_id);

-- Seed 2 launch trial coupons (100% free 30-day trial)
INSERT INTO coupons (code, plan_id, duration_days, discount_percent, max_uses) VALUES
  ('2NDNETPRO30', 'pro', 30, 100, 100),
  ('PASSNHANH30', 'personal', 30, 100, 200)
ON CONFLICT (code) DO NOTHING;
