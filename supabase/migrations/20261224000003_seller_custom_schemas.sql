-- Phase 7 / Enhancement: Seller-scoped custom attribute definitions per category
-- Global AI-discovered attributes live in category_schemas; seller-entered custom attributes live per seller here.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS custom_attribute_definitions JSONB NOT NULL DEFAULT '{}'::jsonb;
