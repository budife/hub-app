import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (res.ok) {
    // Kasih tahu layout & komponen (redirect dari browser setelah HTML selesai),
    // supaya tidak pernah terpapar form login saat sudah ada sesi.
    const redirectTo = url.searchParams.get('redirect') || '/';
    redirect(302, redirectTo);
  }
};