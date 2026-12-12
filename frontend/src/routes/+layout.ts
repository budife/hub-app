import { redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';

const protectedRoutes = ['/calendar', '/timeline', '/profile', '/scrap-book'];
const fullscreenRoutes = ['/calendar', '/timeline', '/review', '/map', '/profile', '/mini-projects'];

export const load: LayoutLoad = async ({ url, fetch }) => {
  const res = await fetch('/api/auth/me');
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

  return {
    user,
    isFullBleed: fullscreenRoutes.some((r) => url.pathname === r || url.pathname.startsWith(r + '/')) || url.pathname === '/mini-projects',
  };
};