-- Shop Theme Customization: Accent color & Banner image URL

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '#10b981',
  ADD COLUMN IF NOT EXISTS banner_url TEXT;
