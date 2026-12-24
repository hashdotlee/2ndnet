-- Add quantity column to products for multi-unit secondhand stock

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 1 CHECK (quantity >= 0);
