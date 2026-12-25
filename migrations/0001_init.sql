-- Mono FIELD D1 Database Schema
-- 0001_init.sql

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  english_name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  release_date TEXT NOT NULL,
  stock INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  short_description TEXT NOT NULL,
  description TEXT NOT NULL,
  design_note TEXT NOT NULL,
  variants_json TEXT NOT NULL,
  specs_json TEXT NOT NULL,
  care_json TEXT NOT NULL,
  is_featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_meta TEXT NOT NULL,
  variant_purchased TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  verified_purchase INTEGER NOT NULL DEFAULT 1,
  helpful_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_date
  ON reviews(product_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS orders (
  order_number TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  status_label TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_kana TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  prefecture TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  delivery_date TEXT,
  delivery_time TEXT NOT NULL,
  gift_wrapping INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_method_label TEXT NOT NULL,
  payment_detail_json TEXT NOT NULL,
  coupon_code TEXT,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  shipping_fee INTEGER NOT NULL,
  gift_fee INTEGER NOT NULL DEFAULT 0,
  payment_fee INTEGER NOT NULL DEFAULT 0,
  tax_included INTEGER NOT NULL,
  total INTEGER NOT NULL,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_email
  ON orders(customer_email, created_at DESC);

CREATE TABLE IF NOT EXISTS inquiries (
  ticket_number TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  order_number TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);
