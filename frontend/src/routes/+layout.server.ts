import { redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import type { LayoutServerLoad } from './$types';

const protectedRoutes = ['/calendar', '/timeline', '/profile', '/scrap-book'];
const fullscreenRoutes = ['/calendar', '/timeline', '/review', '/map', '/profile', '/mini-projects'];
const staticTopLevel = [
  'login', 'register', 'feed', 'profile', 'settings', 'calendar', 'timeline',
  'review', 'map', 'mini-projects', 'scrap-book', 'forgot-password',
  'reset-password', 'invite', 'pending', 'admin', 'api', 'landing',
];

// Rute dinamis /<username> untuk profil publik: satu segmen yang bukan rute statis.
function isUsernamePath(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length !== 1) return false;
  return !staticTopLevel.includes(segments[0]);
}

export const load: LayoutServerLoad = async ({ url }) => {
  const event = getRequestEvent();
  const origin = event.url.origin;
  const accessToken = event.cookies.get('access_token');
  const refreshToken = event.cookies.get('refresh_token');

  let user: any = null;
  if (accessToken) {
    const me = await fetch(new URL('/api/auth/me', origin), {
      headers: { cookie: `access_token=${accessToken}` },
    });
    if (me.ok) user = (await me.json()).data ?? null;
  }

  // NOTE: do NOT rotate the refresh token here. SSR Set-Cookie forwarding is
  // unreliable; rotating server-side can consume the refresh token without
  // storing the replacement in the browser, which logs the user out.
  // The client refreshes on mount via auth.me() when the access token expired.
  const isProtected =
    protectedRoutes.some((r) => url.pathname.startsWith(r)) || isUsernamePath(url.pathname);
  if (!user && isProtected && !refreshToken) {
    redirect(302, `/login?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }

  return {
    user,
    isFullBleed:
      fullscreenRoutes.some((r) => url.pathname === r || url.pathname.startsWith(r + '/')) ||
      url.pathname === '/mini-projects' ||
      isUsernamePath(url.pathname),
  };
};
