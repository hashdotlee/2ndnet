-- Phase 1 Initial Schema: Secondhand AI Storefront (PostgreSQL + JSONB)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Category Schemas Registry (Dynamic Standardized Attributes)
CREATE TABLE IF NOT EXISTS category_schemas (
  slug TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$'),
  display_name TEXT NOT NULL,
  attribute_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_shots JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Seller Profiles (1:1 auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9._-]{3,30}$'),
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  zalo_phone TEXT,
  messenger_link TEXT,
  tax_threshold_vnd BIGINT NOT NULL DEFAULT 200000000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Pass Combo Bundles
CREATE TABLE IF NOT EXISTS bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  bundle_price BIGINT NOT NULL CHECK (bundle_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Products (Zero-JOIN Storefront & Shorts Feed)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_slug TEXT REFERENCES category_schemas(slug),
  bundle_id UUID REFERENCES bundles(id) ON DELETE SET NULL,
  queue_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (queue_status IN ('queued', 'processing', 'ready', 'failed')),
  sale_status TEXT NOT NULL DEFAULT 'available'
    CHECK (sale_status IN ('available', 'reserved', 'sold')),
  title TEXT,
  brand TEXT,
  condition_percent SMALLINT CHECK (condition_percent BETWEEN 0 AND 100),
  condition_notes TEXT,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  missing_shots JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_price_min BIGINT,
  suggested_price_max BIGINT,
  listed_price BIGINT,
  sold_price BIGINT,
  ai_caption TEXT,
  sold_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Facebook Fanpage Auto-Reply Connections
CREATE TABLE IF NOT EXISTS fanpage_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  page_id TEXT UNIQUE NOT NULL,
  page_name TEXT NOT NULL,
  access_token_encrypted TEXT NOT NULL,
  auto_reply_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_products_storefront
  ON products (seller_id, sale_status, created_at DESC)
  WHERE queue_status = 'ready';

CREATE INDEX IF NOT EXISTS idx_products_attributes_gin
  ON products USING GIN (attributes jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_products_finance
  ON products (seller_id, sold_at)
  WHERE sale_status = 'sold';

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Auto-create profile on OAuth sign-up
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base_username TEXT;
  final_username TEXT;
BEGIN
  base_username := lower(regexp_replace(
    coalesce(NEW.raw_user_meta_data->>'preferred_username', split_part(NEW.email, '@', 1), 'shop'),
    '[^a-z0-9._-]', '', 'g'
  ));
  IF length(base_username) < 3 THEN
    base_username := 'shop' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  final_username := left(base_username, 22) || '-' || substr(replace(NEW.id::text, '-', ''), 1, 5);

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    final_username,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', base_username),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Additive Category Schema Upsert RPC (Never deletes existing keys)
CREATE OR REPLACE FUNCTION upsert_category_schema(
  p_slug TEXT,
  p_display_name TEXT,
  p_new_attributes JSONB,
  p_new_shots JSONB DEFAULT '[]'::jsonb
)
RETURNS category_schemas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  result_row category_schemas;
BEGIN
  INSERT INTO category_schemas (slug, display_name, attribute_definitions, recommended_shots)
  VALUES (p_slug, p_display_name, coalesce(p_new_attributes, '[]'::jsonb), coalesce(p_new_shots, '[]'::jsonb))
  ON CONFLICT (slug) DO UPDATE SET
    attribute_definitions = (
      SELECT coalesce(jsonb_agg(elem), '[]'::jsonb)
      FROM (
        SELECT elem FROM jsonb_array_elements(category_schemas.attribute_definitions) elem
        UNION ALL
        SELECT new_elem FROM jsonb_array_elements(coalesce(p_new_attributes, '[]'::jsonb)) new_elem
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(category_schemas.attribute_definitions) existing
          WHERE existing->>'key' = new_elem->>'key'
        )
      ) merged
    ),
    recommended_shots = (
      SELECT coalesce(jsonb_agg(elem), '[]'::jsonb)
      FROM (
        SELECT elem FROM jsonb_array_elements(category_schemas.recommended_shots) elem
        UNION ALL
        SELECT new_shot FROM jsonb_array_elements(coalesce(p_new_shots, '[]'::jsonb)) new_shot
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(category_schemas.recommended_shots) existing
          WHERE existing->>'id' = new_shot->>'id'
        )
      ) merged_shots
    ),
    version = category_schemas.version + 1,
    updated_at = now()
  RETURNING * INTO result_row;

  RETURN result_row;
END;
$$;

-- Row Level Security (RLS)
ALTER TABLE category_schemas ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE fanpage_connections ENABLE ROW LEVEL SECURITY;

-- category_schemas: Public read; writes via service_role only
CREATE POLICY "Public read category_schemas"
  ON category_schemas FOR SELECT USING (true);

-- profiles: Public read storefront profile; owner update
CREATE POLICY "Public read profiles"
  ON profiles FOR SELECT USING (true);

CREATE POLICY "Owner update profiles"
  ON profiles FOR UPDATE USING (auth.uid() = id);

-- bundles: Public read active; owner full control
CREATE POLICY "Public read active bundles"
  ON bundles FOR SELECT USING (is_active = true OR auth.uid() = seller_id);

CREATE POLICY "Owner manage bundles"
  ON bundles FOR ALL USING (auth.uid() = seller_id);

-- products: Public read ready items; owner full control
CREATE POLICY "Public read ready products"
  ON products FOR SELECT USING (queue_status = 'ready' OR auth.uid() = seller_id);

CREATE POLICY "Owner insert products"
  ON products FOR INSERT WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Owner update products"
  ON products FOR UPDATE USING (auth.uid() = seller_id);

CREATE POLICY "Owner delete products"
  ON products FOR DELETE USING (auth.uid() = seller_id);

-- fanpage_connections: Strictly owner only (tokens decrypted server-side)
CREATE POLICY "Owner manage fanpage_connections"
  ON fanpage_connections FOR ALL USING (auth.uid() = seller_id);
