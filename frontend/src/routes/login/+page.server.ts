import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Server-only load: SvelteKit forwards the request cookies, so /api/auth/me sees
// the session. Keeping this off the client avoids a guaranteed 401 (plus a
// pointless /api/auth/refresh 400) in the console for anonymous visitors.
export const load: PageServerLoad = async ({ fetch, url }) => {
  const res = await fetch('/api/auth/me');
  if (res.ok) {
    // Sudah login: jangan pernah tampilkan form login.
    const redirectTo = url.searchParams.get('redirect') || '/';
    redirect(302, redirectTo);
  }
};
