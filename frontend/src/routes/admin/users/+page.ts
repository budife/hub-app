import { redirect } from '@sveltejs/kit';

// Admin user management moved to Settings → Kelola User (where ban/unban/kick/delete
// already lived). Keep old links working: admin-only, then land on the tab.
export const load = async ({ parent }: { parent: () => Promise<any> }) => {
  const { user } = await parent();

  if (!user || user.role !== 'admin') {
    redirect(302, '/login');
  }

  redirect(302, '/settings?tab=kelola-user');
};
