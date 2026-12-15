import { redirect } from '@sveltejs/kit';

// Mini-project section removed: Valentine 2026 now has its own nav tab and is
// served as a standalone static site. Keep the old path as a redirect.
export const load = () => {
  throw redirect(302, 'https://hub.budd.my.id/Happy-Valentine-2026/');
};
