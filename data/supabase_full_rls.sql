-- Supabase full-mode hardening for the existing legacy schema.
-- Run in Supabase SQL Editor after supabase_auth_profiles.sql.
-- This does not delete existing rows.

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by TEXT;

ALTER TABLE public.moments
  DROP CONSTRAINT IF EXISTS moments_visibility_check;

ALTER TABLE public.moments
  ADD CONSTRAINT moments_visibility_check CHECK (visibility IN ('public', 'members'));

ALTER TABLE public.moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.history_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trash ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;

-- Remove legacy public-write policies before adding authenticated policies.
DO $$
DECLARE policy_row RECORD;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('moments', 'users', 'profiles', 'history_log', 'trash', 'special_days', 'holidays')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  END LOOP;
END $$;

-- Anonymous readers see public moments only. Authenticated users also see locked moments.
CREATE POLICY moments_public_read ON public.moments
  FOR SELECT TO anon, authenticated
  USING (deleted_at IS NULL AND (visibility = 'public' OR auth.role() = 'authenticated'));

CREATE POLICY moments_authenticated_insert ON public.moments
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT username FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY moments_authenticated_update ON public.moments
  FOR UPDATE TO authenticated
  USING (
    created_by = (SELECT username FROM public.profiles WHERE id = auth.uid())
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  )
  WITH CHECK (
    created_by = (SELECT username FROM public.profiles WHERE id = auth.uid())
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY moments_authenticated_delete ON public.moments
  FOR DELETE TO authenticated
  USING (
    created_by = (SELECT username FROM public.profiles WHERE id = auth.uid())
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

DROP POLICY IF EXISTS profiles_authenticated_read ON public.profiles;
CREATE POLICY profiles_authenticated_read ON public.profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY users_self_read ON public.users
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

CREATE POLICY history_authenticated_read ON public.history_log
  FOR SELECT TO authenticated USING (true);

CREATE POLICY history_authenticated_insert ON public.history_log
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY trash_authenticated_read ON public.trash
  FOR SELECT TO authenticated USING (true);

CREATE POLICY trash_authenticated_insert ON public.trash
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY trash_admin_delete ON public.trash
  FOR DELETE TO authenticated
  USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

CREATE POLICY special_days_authenticated_all ON public.special_days
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY holidays_authenticated_read ON public.holidays
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY holidays_admin_write ON public.holidays
  FOR ALL TO authenticated
  USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- Storage policy for the existing public moments bucket.
INSERT INTO storage.buckets (id, name, public)
VALUES ('moments', 'moments', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS moments_storage_authenticated_insert ON storage.objects;
CREATE POLICY moments_storage_authenticated_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'moments');

DROP POLICY IF EXISTS moments_storage_public_read ON storage.objects;
CREATE POLICY moments_storage_public_read
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'moments');

DROP POLICY IF EXISTS moments_storage_authenticated_delete ON storage.objects;
CREATE POLICY moments_storage_authenticated_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'moments' AND owner_id = auth.uid()::text);
