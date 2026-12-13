import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ fetch, parent }: any) => {
  const { user } = await parent();

  if (!user || user.role !== 'admin') {
    redirect(302, '/login');
  }

  return {};
};

