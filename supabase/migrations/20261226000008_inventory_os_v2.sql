-- Phase 2 Inventory OS: Zones, Private Financials, Vector Search (pgvector), Security Gate & Chat Copilot

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Physical Storage Zones (e.g. Khu A, Khu B, Khu C, Khu D)
CREATE TABLE IF NOT EXISTS storage_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9_-]{1,12}$'),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (seller_id, code)
);

-- 2. Private Purchase Receipts (100% owner-private)
CREATE TABLE IF NOT EXISTS inventory_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  supplier_name TEXT,
  total_amount_vnd BIGINT NOT NULL CHECK (total_amount_vnd >= 0),
  shipping_fee_vnd BIGINT NOT NULL DEFAULT 0 CHECK (shipping_fee_vnd >= 0),
  allocation_method TEXT NOT NULL DEFAULT 'by_market_value'
    CHECK (allocation_method IN ('equal', 'by_market_value', 'manual')),
  image_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Extend Products for Physical Asset & Warehouse Lifecycle + Vector Search
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS short_code TEXT,
  ADD COLUMN IF NOT EXISTS zone_code TEXT,
  ADD COLUMN IF NOT EXISTS inventory_status TEXT NOT NULL DEFAULT 'listed'
    CHECK (inventory_status IN ('in_vault', 'listed', 'reserved', 'sold', 'archived')),
  ADD COLUMN IF NOT EXISTS is_precious BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS inbound_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS outbound_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS item_family TEXT,
  ADD COLUMN IF NOT EXISTS visual_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS embedding vector(768);

CREATE INDEX IF NOT EXISTS idx_products_seller_zone
  ON products (seller_id, zone_code, inventory_status);

CREATE INDEX IF NOT EXISTS idx_products_embedding_hnsw
  ON products USING hnsw (embedding vector_cosine_ops);

-- Tighten Public Storefront RLS: Vault items ('in_vault', 'archived') stay strictly private!
DROP POLICY IF EXISTS "Public read ready products" ON products;
CREATE POLICY "Public read listed ready products"
  ON products FOR SELECT
  USING (
    auth.uid() = seller_id
    OR (
      queue_status = 'ready'
      AND inventory_status IN ('listed', 'reserved', 'sold')
    )
  );

-- 4. Isolated Private Financials Table (1:1 with products, NEVER readable by public buyers)
CREATE TABLE IF NOT EXISTS product_private_financials (
  product_id UUID PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  cost_price BIGINT CHECK (cost_price >= 0),
  receipt_id UUID REFERENCES inventory_receipts(id) ON DELETE SET NULL,
  cost_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_private_financials_seller
  ON product_private_financials (seller_id);

-- 5. Seller Security Settings & AI Guardrails (Server-verified password hash)
CREATE TABLE IF NOT EXISTS seller_security_settings (
  seller_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  pin_hash TEXT,
  pin_salt TEXT,
  failed_attempts SMALLINT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  max_bulk_items_per_command INT NOT NULL DEFAULT 20 CHECK (max_bulk_items_per_command BETWEEN 1 AND 500),
  allow_chat_delete BOOLEAN NOT NULL DEFAULT false,
  price_drop_pin_threshold_percent INT NOT NULL DEFAULT 25 CHECK (price_drop_pin_threshold_percent BETWEEN 5 AND 90),
  mask_cost_on_graph BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Conversational Workspace History & Audit Logs
CREATE TABLE IF NOT EXISTS inventory_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_chat_seller_time
  ON inventory_chat_messages (seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS inventory_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  affected_count INT NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on all new tables (Strictly owner-only)
ALTER TABLE storage_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_private_financials ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_security_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage storage_zones"
  ON storage_zones FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner manage inventory_receipts"
  ON inventory_receipts FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner manage product_private_financials"
  ON product_private_financials FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner manage seller_security_settings"
  ON seller_security_settings FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner manage inventory_chat_messages"
  ON inventory_chat_messages FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner manage inventory_audit_logs"
  ON inventory_audit_logs FOR ALL USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);

-- 7. Hybrid Vector Similarity RPC (Scoped strictly to auth.uid() / p_seller_id)
CREATE OR REPLACE FUNCTION match_seller_products_by_embedding(
  p_seller_id UUID,
  p_query_embedding vector(768),
  p_match_count INT DEFAULT 6
)
RETURNS TABLE (
  id UUID,
  short_code TEXT,
  title TEXT,
  zone_code TEXT,
  inventory_status TEXT,
  listed_price BIGINT,
  similarity FLOAT
)
LANGUAGE sql STABLE SECURITY INVOKER AS $$
  SELECT
    p.id,
    p.short_code,
    p.title,
    p.zone_code,
    p.inventory_status,
    p.listed_price,
    1 - (p.embedding <=> p_query_embedding) AS similarity
  FROM products p
  WHERE p.seller_id = p_seller_id
    AND p.embedding IS NOT NULL
  ORDER BY p.embedding <=> p_query_embedding
  LIMIT greatest(1, least(p_match_count, 20));
$$;
