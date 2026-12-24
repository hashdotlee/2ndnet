-- Check Legit: Facebook Seller Reputation & Trust Ranking

CREATE TABLE IF NOT EXISTS legit_sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name TEXT NOT NULL,
  facebook_url TEXT NOT NULL,
  facebook_uid TEXT,
  categories TEXT[] NOT NULL DEFAULT '{}',
  self_intro TEXT,
  reference_links TEXT[] NOT NULL DEFAULT '{}',
  admin_verified BOOLEAN NOT NULL DEFAULT false,
  admin_verified_note TEXT,
  admin_verified_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'warning', 'blacklisted')),
  trust_score INT NOT NULL DEFAULT 0 CHECK (trust_score BETWEEN 0 AND 100),
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  google_scan_summary JSONB,
  last_scanned_at TIMESTAMPTZ,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS legit_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES legit_sellers(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL,
  review_type TEXT NOT NULL DEFAULT 'vouch'
    CHECK (review_type IN ('vouch', 'legit_post', 'warning')),
  rating INT NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  evidence_url TEXT,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_legit_sellers_score ON legit_sellers (trust_score DESC, admin_verified DESC);
CREATE INDEX IF NOT EXISTS idx_legit_sellers_name ON legit_sellers (display_name);
CREATE INDEX IF NOT EXISTS idx_legit_reviews_seller ON legit_reviews (seller_id, created_at DESC);

ALTER TABLE legit_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE legit_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read legit_sellers"
  ON legit_sellers FOR SELECT USING (true);

CREATE POLICY "Public read legit_reviews"
  ON legit_reviews FOR SELECT USING (true);
