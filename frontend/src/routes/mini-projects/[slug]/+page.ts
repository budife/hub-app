import { redirect } from '@sveltejs/kit';

// Old mini-project links land on the Valentine app (only static project left).
export const load = ({ params }: { params: { slug: string } }) => {
  if (params.slug === 'valentine-2026' || params.slug === '2026/valentine') {
    throw redirect(302, 'https://hub.budd.my.id/Happy-Valentine-2026/');
  }
  throw redirect(302, 'https://hub.budd.my.id/Happy-Valentine-2026/');
};
