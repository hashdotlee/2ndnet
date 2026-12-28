-- Production Streamline Migration:
-- 1. Unified single sale_status: 'draft' | 'available' | 'reserved' | 'sold'
-- 2. Early Access Pro Waitlist table (for 1-tap request & 1-tap Admin approval)

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_sale_status_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_sale_status_check
  CHECK (sale_status IN ('draft', 'available', 'reserved', 'sold'));

-- Migrate any legacy private/in_vault products cleanly to 'draft'
UPDATE public.products
SET sale_status = 'draft'
WHERE (attributes->>'inventory_status' = 'in_vault' OR inventory_status = 'in_vault')
  AND sale_status = 'available';

-- Early Access Pro Waitlist (no direct billing during trial phase)
CREATE TABLE IF NOT EXISTS public.pro_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  username text,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  UNIQUE (user_id)
);

ALTER TABLE public.pro_waitlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own waitlist" ON public.pro_waitlist;
CREATE POLICY "Users can view own waitlist"
  ON public.pro_waitlist FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own waitlist" ON public.pro_waitlist;
CREATE POLICY "Users can insert own waitlist"
  ON public.pro_waitlist FOR INSERT
  WITH CHECK (auth.uid() = user_id);
