import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (!res.ok) {
    redirect(302, '/login');
  }
  
  const user = await res.json();
  if (user.role !== 'admin') {
    redirect(302, '/feed');
  }

  try {
    const approvalsRes = await fetch('/api/admin/approvals', { credentials: 'include' });
    if (!approvalsRes.ok) {
      return { approvals: [] };
    }
    const data = await approvalsRes.json();
    return { approvals: data.approvals || [] };
  } catch (err) {
    return { approvals: [] };
  }
};
