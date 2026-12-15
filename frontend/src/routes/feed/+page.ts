import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async (event) => {
  const { fetch, url } = event;
  const res = await fetch('/api/auth/me');
  if (!res.ok) {
    redirect(302, `/login?redirect=${encodeURIComponent(url.pathname)}`);
  }

  const limit = url.searchParams.get('limit') || '20';
  const offset = url.searchParams.get('offset') || '0';

  try {
    const feedRes = await fetch(`/api/feed?limit=${limit}&offset=${offset}`);
    if (!feedRes.ok) {
      return {
        posts: [],
        reactions: {},
        totals: {},
        userReactions: {},
        pagination: { limit: 20, offset: 0, count: 0 },
        error: 'Failed to load feed',
      };
    }
    const feedData = await feedRes.json();
    return {
      posts: feedData.posts || [],
      reactions: feedData.reactions || {},
      totals: feedData.totals || {},
      userReactions: feedData.userReactions || {},
      pagination: feedData.pagination || { limit: 20, offset: 0, count: 0 },
    };
  } catch (err: any) {
    return {
      posts: [],
      reactions: {},
      totals: {},
      userReactions: {},
      pagination: { limit: 20, offset: 0, count: 0 },
      error: err.message,
    };
  }
};
