import { redirect } from '@sveltejs/kit';

// Old /mini-projects/<slug> links now land on the feed.
export const load = ({ params }: { params: { slug: string } }) => {
  if (params.slug === 'valentine-2026') {
    throw redirect(302, '/feed');
  }
  throw redirect(302, '/feed');
};
