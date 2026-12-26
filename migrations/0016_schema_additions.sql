-- Mono FIELD Migration 0016 Schema Additions (Orders, Users, Reviews, Board, Coupon Redemptions, User Addresses)
ALTER TABLE orders ADD COLUMN points_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN gift_style TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN gift_message TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN estimated_ship_date TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN estimated_delivery_range TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN cancel_deadline TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN email_notifications INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN browsing_history_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN deleted_at TEXT;
ALTER TABLE reviews ADD COLUMN user_id TEXT;
ALTER TABLE reviews ADD COLUMN updated_at TEXT;
ALTER TABLE external_board_posts ADD COLUMN updated_at TEXT;
ALTER TABLE external_board_posts ADD COLUMN delete_key_hash TEXT;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  coupon_code TEXT NOT NULL,
  canonical_email TEXT NOT NULL,
  order_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  UNIQUE(coupon_code, canonical_email)
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_email ON coupon_redemptions(canonical_email, coupon_code);

CREATE TABLE IF NOT EXISTS user_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '自宅',
  customer_name TEXT NOT NULL,
  customer_kana TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  postal_code TEXT NOT NULL,
  prefecture TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_addresses_user ON user_addresses(user_id);
