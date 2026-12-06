-- Mat Mohol BD — Supabase PostgreSQL Schema
-- Run in Supabase SQL Editor for project: Mat Mohol BD

CREATE TABLE IF NOT EXISTS public.mm_users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'administrator',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mm_sessions (
  token TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.mm_users(id) ON DELETE CASCADE,
  expires_at DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS public.mm_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  subtitle TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.mm_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  badge TEXT,
  tabs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  category TEXT NOT NULL,
  style TEXT DEFAULT 'Traditional',
  color TEXT DEFAULT 'Multi',
  room TEXT DEFAULT 'Living Room',
  washable BOOLEAN DEFAULT TRUE,
  rating DOUBLE PRECISION DEFAULT 4.9,
  reviews INTEGER DEFAULT 0,
  min_price INTEGER NOT NULL,
  max_price INTEGER NOT NULL,
  compare_at INTEGER,
  discount_label TEXT,
  thickness TEXT DEFAULT '',
  weight TEXT DEFAULT '',
  material TEXT DEFAULT '',
  origin TEXT DEFAULT 'Mat Mohol BD',
  image_url TEXT NOT NULL,
  room_image_url TEXT DEFAULT '',
  sizes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  stock INTEGER DEFAULT 50,
  status TEXT DEFAULT 'published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mm_orders (
  id BIGSERIAL PRIMARY KEY,
  order_ref TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  address TEXT NOT NULL,
  district TEXT NOT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL,
  discount INTEGER DEFAULT 0,
  promo_code TEXT DEFAULT '',
  delivery_fee INTEGER DEFAULT 0,
  total INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  payment_status TEXT DEFAULT 'unpaid',
  transaction_id TEXT DEFAULT '',
  order_status TEXT DEFAULT 'Pending',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mm_payment_gateways (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  badge TEXT NOT NULL,
  color TEXT NOT NULL,
  enabled BOOLEAN DEFAULT FALSE,
  mode TEXT DEFAULT 'sandbox',
  description TEXT DEFAULT '',
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mm_coupons (
  code TEXT PRIMARY KEY,
  discount_type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  min_order INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT TRUE,
  usage_count INTEGER DEFAULT 0,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.mm_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Enable Row Level Security (Serverless backend accesses with service_role key)
ALTER TABLE public.mm_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_payment_gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mm_settings ENABLE ROW LEVEL SECURITY;

-- Grant full access to service_role (used securely by Vercel Serverless API)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Public Storage Bucket for Admin Media Library uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('mm-media', 'mm-media', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read mm-media'
  ) THEN
    CREATE POLICY "Public read mm-media" ON storage.objects FOR SELECT USING (bucket_id = 'mm-media');
  END IF;
END $$;
