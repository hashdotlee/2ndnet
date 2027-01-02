-- Anonymous market price observations for self-calibrating 2nd-hand pricing
create table if not exists public.market_price_points (
  id uuid primary key default gen_random_uuid(),
  category_slug text not null default 'other',
  brand text,
  normalized_key text not null,
  condition_bucket text not null check (condition_bucket in ('95-100', '85-94', 'under-85')),
  listed_price integer check (listed_price is null or listed_price >= 0),
  sold_price integer check (sold_price is null or sold_price >= 0),
  days_to_sell integer check (days_to_sell is null or days_to_sell >= 0),
  source text not null check (source in ('sold_internal', 'listed_internal', 'web_comp')),
  observed_at timestamptz not null default now()
);

create index if not exists idx_market_price_points_lookup
  on public.market_price_points (normalized_key, condition_bucket, observed_at desc);

create index if not exists idx_market_price_points_category_brand
  on public.market_price_points (category_slug, brand, observed_at desc);

alter table public.market_price_points enable row level security;

-- Anonymous aggregate market observations are safe to read for authenticated sellers
create policy "Authenticated users can read market price points"
  on public.market_price_points
  for select
  to authenticated
  using (true);
