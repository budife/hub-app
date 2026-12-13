import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
  const res = await fetch('/api/auth/me');
  const user = res.ok ? await res.json() : null;

  if (!user) {
    // Not logged in — render landing page
    return { posts: [], reactions: {}, pagination: {}, user: null, isLanding: true };
  }

  // Logged in — fetch feed
  const limit = url.searchParams.get('limit') || '20';
  const offset = url.searchParams.get('offset') || '0';

  try {
    const feedRes = await fetch(`/api/feed?limit=${limit}&offset=${offset}`);
    if (!feedRes.ok) {
      return { posts: [], reactions: {}, pagination: { limit: 20, offset: 0, count: 0 }, user, isLanding: false };
    }
    const feedData = await feedRes.json();
    return {
      posts: feedData.posts || [],
      reactions: feedData.reactions || {},
      pagination: feedData.pagination || { limit: 20, offset: 0, count: 0 },
      user,
      isLanding: false,
    };
  } catch (err: any) {
    return { posts: [], reactions: {}, pagination: { limit: 20, offset: 0, count: 0 }, user, isLanding: false, error: err.message };
  }
};
