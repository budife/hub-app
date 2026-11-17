import { redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';

const protectedRoutes = ['/calendar', '/timeline', '/review', '/map', '/profile'];

export const load: LayoutLoad = async ({ url, fetch }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  const isAuthed = res.ok;
  const isProtected = protectedRoutes.some((r) => url.pathname.startsWith(r));

  if (!isAuthed && isProtected) {
    redirect(302, `/login?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }

  let user = null;
  if (isAuthed) {
    const json = await res.json();
    user = json?.data ?? null;
  }

  return { user };
};