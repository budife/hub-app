import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (res.ok) {
    const redirectTo = url.searchParams.get('redirect') || '/';
    redirect(302, redirectTo);
  }
};