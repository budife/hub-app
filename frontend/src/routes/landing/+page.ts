import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (res.ok) {
    redirect(302, '/feed');
  }
  return {};
};
