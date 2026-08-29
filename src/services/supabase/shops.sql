-- ==============================================================================
-- SUPABASE POSTGRESQL MIGRATION: Multi-Tenant Shop Management System
-- ==============================================================================

-- 1. Create shops table linked to profiles(id)
CREATE TABLE IF NOT EXISTS public.shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  country TEXT,
  logo_url TEXT,
  business_type TEXT DEFAULT 'Barber Shop',
  currency TEXT NOT NULL DEFAULT 'DZD',
  timezone TEXT NOT NULL DEFAULT 'Africa/Algiers',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure backwards-compatible column addition if shops table already exists
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS business_type TEXT DEFAULT 'Barber Shop';

-- Indexes for high-performance tenant resolution & uniqueness queries
CREATE INDEX IF NOT EXISTS shops_owner_id_idx ON public.shops(owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS shops_slug_unique_idx ON public.shops(slug);

-- 2. Enable Row Level Security (RLS) on shops
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;

-- 3. Row Level Security Policies
-- Policy 1: Authenticated owner can SELECT their own shop
DROP POLICY IF EXISTS "Owners can view own shop" ON public.shops;
CREATE POLICY "Owners can view own shop"
  ON public.shops
  FOR SELECT
  TO authenticated
  USING (auth.uid() = owner_id);

-- Policy 2: Authenticated owner can INSERT a shop where owner_id = auth.uid()
DROP POLICY IF EXISTS "Owners can insert own shop" ON public.shops;
CREATE POLICY "Owners can insert own shop"
  ON public.shops
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

-- Policy 3: Authenticated owner can UPDATE their own shop
DROP POLICY IF EXISTS "Owners can update own shop" ON public.shops;
CREATE POLICY "Owners can update own shop"
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Policy 4: Authenticated owner can DELETE their own shop
DROP POLICY IF EXISTS "Owners can delete own shop" ON public.shops;
CREATE POLICY "Owners can delete own shop"
  ON public.shops
  FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- 4. Trigger & Function: Automatic Updated_At timestamp handling for shops
CREATE OR REPLACE FUNCTION public.handle_shops_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS handle_shops_updated_at ON public.shops;
CREATE TRIGGER handle_shops_updated_at
  BEFORE UPDATE ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_shops_updated_at();

-- 5. Helper Function: Safe Unique Slug Generator
CREATE OR REPLACE FUNCTION public.generate_unique_shop_slug(shop_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_slug TEXT;
  candidate_slug TEXT;
  counter INT := 1;
BEGIN
  base_slug := lower(regexp_replace(shop_name, '[^a-zA-Z0-9]+', '-', 'g'));
  base_slug := trim(both '-' from base_slug);
  IF base_slug = '' OR base_slug IS NULL THEN
    base_slug := 'barber-shop';
  END IF;

  candidate_slug := base_slug;
  WHILE EXISTS (SELECT 1 FROM public.shops WHERE slug = candidate_slug) LOOP
    counter := counter + 1;
    candidate_slug := base_slug || '-' || counter;
  END LOOP;

  RETURN candidate_slug;
END;
$$;
