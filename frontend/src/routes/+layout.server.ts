import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

// Semua halaman publik: tidak butuh login dan tidak memakai navbar internal.
const publicRoutes = ['/', '/login', '/register', '/forgot-password', '/reset-password', '/landing', '/pending'];

// Halaman auth memakai layout guest (tanpa navbar, full-bleed).
const authPages = ['/login', '/register', '/forgot-password', '/reset-password', '/landing'];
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

function isAuthPage(pathname: string): boolean {
  return authPages.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function isPublic(pathname: string): boolean {
  return publicRoutes.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

export const load: LayoutServerLoad = async (event) => {
  const { url } = event;
  const origin = event.url.origin;
  const cookieHeader = event.request.headers.get('cookie') || '';

  let user: any = null;
  // /api/auth/me falls back to the refresh cookie (read-only), so SSR stays
  // usable when the 15-minute access token expired but the session is alive.
  const me = await fetch(new URL('/api/auth/me', origin), {
    headers: { cookie: cookieHeader },
  });
  let blockedMessage = '';
  if (me.ok) {
    user = (await me.json()).data ?? null;
  } else if (me.status === 403) {
    // Pending/rejected/banned accounts: keep them out of internal pages.
    try {
      const body: any = await me.json();
      if (body?.error?.code === 'ACCOUNT_NOT_APPROVED') {
        blockedMessage = body.error.message || 'Akun Anda masih menunggu persetujuan admin';
      }
    } catch { /* ignore */ }
  }

  // Account exists but is not approved yet: only /pending is reachable.
  if (blockedMessage && !isPublic(url.pathname)) {
    redirect(302, '/pending');
  }

  // Every route except public auth/landing is protected: /feed, /review,
  // /map, /mini-projects, /settings, /pending and /<username> included.
  if (!user && !blockedMessage && !isPublic(url.pathname)) {
    redirect(302, `/login?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }

  return {
    user,
    isAuthPage: isAuthPage(url.pathname),
    isFullBleed:
      fullscreenRoutes.some((r) => url.pathname === r || url.pathname.startsWith(r + '/')) ||
      url.pathname === '/mini-projects' ||
      isUsernamePath(url.pathname),
  };
};
