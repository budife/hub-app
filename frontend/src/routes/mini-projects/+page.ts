import { redirect } from '@sveltejs/kit';

// Mini Projects section removed with Valentine 2026. Old links land on the feed
// instead of falling through to a fake /<username> profile.
export const load = () => {
  throw redirect(302, '/feed');
};
