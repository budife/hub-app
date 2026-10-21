-- Approval workflow for Supabase Auth registrations.
-- Run after supabase_auth_profiles.sql.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'pending';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_approval_status_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_approval_status_check
  CHECK (approval_status IN ('pending', 'approved', 'rejected'));

UPDATE public.profiles
SET approval_status = 'approved'
WHERE username IN ('budd', 'ecaaa');

CREATE OR REPLACE FUNCTION public.set_user_approval(target_profile_id UUID, next_status TEXT)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result public.profiles;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only approved admins can change approval status';
  END IF;
  IF next_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid approval status';
  END IF;
  UPDATE public.profiles
  SET approval_status = next_status, updated_at = CURRENT_TIMESTAMP
  WHERE id = target_profile_id
  RETURNING * INTO result;
  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_user_approval(UUID, TEXT) TO authenticated;

DROP FUNCTION IF EXISTS public.set_user_role(TEXT, UUID);
DROP FUNCTION IF EXISTS public.set_user_role(UUID, TEXT);
CREATE FUNCTION public.set_user_role(target_profile_id UUID, next_role TEXT)
RETURNS public.profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result public.profiles;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND approval_status = 'approved') THEN
    RAISE EXCEPTION 'Only approved admins can change roles';
  END IF;
  IF next_role NOT IN ('admin', 'member') THEN RAISE EXCEPTION 'Invalid role'; END IF;
  IF target_profile_id = auth.uid() THEN RAISE EXCEPTION 'You cannot change your own role'; END IF;
  UPDATE public.profiles SET role = next_role, updated_at = CURRENT_TIMESTAMP
  WHERE id = target_profile_id RETURNING * INTO result;
  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_user_role(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_user_active(target_profile_id UUID, next_active BOOLEAN)
RETURNS public.profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE result public.profiles;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND approval_status = 'approved' AND is_active = true) THEN
    RAISE EXCEPTION 'Only approved active admins can disable users';
  END IF;
  IF target_profile_id = auth.uid() THEN RAISE EXCEPTION 'You cannot disable your own account'; END IF;
  UPDATE public.profiles SET is_active = next_active, updated_at = CURRENT_TIMESTAMP
  WHERE id = target_profile_id RETURNING * INTO result;
  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_user_active(UUID, BOOLEAN) TO authenticated;
