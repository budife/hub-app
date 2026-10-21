-- Supabase Auth/profile mapping for the existing legacy users table.
-- Run after the Auth users have been created.

ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  legacy_user_id INTEGER UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  email TEXT,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

UPDATE public.users
SET auth_user_id = CASE username
  WHEN 'budd' THEN '7170f7dc-e9c8-440f-a277-fad135aa9532'::UUID
  WHEN 'ecaaa' THEN '048b6d3a-0620-4866-a485-ddb17514c6d1'::UUID
  ELSE auth_user_id
END
WHERE username IN ('budd', 'ecaaa');

INSERT INTO public.profiles (id, legacy_user_id, username, display_name, role, approval_status, email)
SELECT au.id, u.id, u.username, u.username,
  CASE WHEN u.username = 'budd' THEN 'admin' ELSE 'member' END,
  'approved',
  au.email
FROM public.users u
JOIN auth.users au ON au.id = u.auth_user_id
WHERE u.username IN ('budd', 'ecaaa')
ON CONFLICT (id) DO UPDATE SET
  legacy_user_id = EXCLUDED.legacy_user_id,
  username = EXCLUDED.username,
  role = EXCLUDED.role,
  approval_status = EXCLUDED.approval_status,
  email = EXCLUDED.email,
  updated_at = CURRENT_TIMESTAMP;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;
CREATE POLICY "Authenticated users can read profiles"
  ON public.profiles FOR SELECT TO authenticated USING (true);

-- Automatically create a profile for future Supabase Auth registrations.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name, role, approval_status, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1)),
    'member',
    'pending',
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
