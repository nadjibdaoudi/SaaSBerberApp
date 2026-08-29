-- ==============================================================================
-- SUPABASE POSTGRESQL MIGRATION: Subscription System
-- ==============================================================================

-- 1. Create subscriptions table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('trial', 'six_months', 'yearly')),
  status TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'expired', 'cancelled')),
  start_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_date TIMESTAMPTZ NOT NULL,
  trial_used BOOLEAN DEFAULT false,
  payment_provider TEXT,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for efficient querying by shop
CREATE INDEX IF NOT EXISTS subscriptions_shop_id_idx ON public.subscriptions(shop_id);

-- Enforce only one current active/trialing subscription per shop
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_single_active_idx
ON public.subscriptions(shop_id)
WHERE status IN ('trialing', 'active');

-- 2. Enable Row Level Security (RLS) on subscriptions
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- 3. Row Level Security Policies
-- Policy 1: Authenticated owner can SELECT their own shop's subscriptions
DROP POLICY IF EXISTS "Owners can view own shop subscriptions" ON public.subscriptions;
CREATE POLICY "Owners can view own shop subscriptions"
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops
      WHERE shops.id = subscriptions.shop_id
      AND shops.owner_id = auth.uid()
    )
  );

-- Policy 2: Authenticated owner can INSERT subscriptions for their own shop
DROP POLICY IF EXISTS "Owners can insert own shop subscriptions" ON public.subscriptions;
CREATE POLICY "Owners can insert own shop subscriptions"
  ON public.subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shops
      WHERE shops.id = subscriptions.shop_id
      AND shops.owner_id = auth.uid()
    )
  );

-- Policy 3: Authenticated owner can UPDATE subscriptions for their own shop
DROP POLICY IF EXISTS "Owners can update own shop subscriptions" ON public.subscriptions;
CREATE POLICY "Owners can update own shop subscriptions"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops
      WHERE shops.id = subscriptions.shop_id
      AND shops.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shops
      WHERE shops.id = subscriptions.shop_id
      AND shops.owner_id = auth.uid()
    )
  );


-- 4. Trigger & Function: Automatic Updated_At timestamp handling
CREATE OR REPLACE FUNCTION public.handle_subscriptions_updated_at()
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

DROP TRIGGER IF EXISTS handle_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER handle_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_subscriptions_updated_at();

-- 5. Trigger & Function: Automatic Trial Creation on public.shops INSERT
CREATE OR REPLACE FUNCTION public.handle_new_shop_trial()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert a 7-day trial subscription for the newly created shop
  INSERT INTO public.subscriptions (
    shop_id,
    plan,
    status,
    start_date,
    end_date,
    trial_used
  )
  VALUES (
    NEW.id,
    'trial',
    'trialing',
    now(),
    now() + INTERVAL '7 days',
    true
  );
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Fallback safety to never block shop creation
    RAISE WARNING 'handle_new_shop_trial trigger error: %', SQLERRM;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_shop_created_trial ON public.shops;
CREATE TRIGGER on_shop_created_trial
  AFTER INSERT ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_shop_trial();

-- 6. Helper Function: Get effective subscription status
-- Treating any past end_date as expired, even if status column is 'active' or 'trialing'
CREATE OR REPLACE FUNCTION public.get_effective_subscription_status(sub public.subscriptions)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF sub.status IN ('trialing', 'active') AND sub.end_date <= now() THEN
    RETURN 'expired';
  END IF;
  RETURN sub.status;
END;
$$;
