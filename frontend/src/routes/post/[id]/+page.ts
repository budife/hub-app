import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';

export const load: PageLoad = async (event) => {
  const { fetch, params, url } = event;

  const meRes = await fetch('/api/auth/me');
  if (!meRes.ok) {
    redirect(302, `/login?redirect=${encodeURIComponent(url.pathname)}`);
  }
  const me = (await meRes.json())?.data ?? null;

  const res = await fetch(`/api/feed/${params.id}`);
  if (!res.ok) {
    error(res.status === 404 ? 404 : 502, 'Post tidak ditemukan');
  }
  const post = (await res.json())?.data ?? null;
  if (!post) {
    error(404, 'Post tidak ditemukan');
  }

  return { post, user: me };
};
