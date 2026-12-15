import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async (event) => {
  const res = await event.fetch('/api/auth/me');
  if (res.ok) {
    redirect(302, '/feed');
  }
  redirect(302, '/landing');
};
