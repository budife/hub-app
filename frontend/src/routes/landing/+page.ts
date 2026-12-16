import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (res.ok) {
    redirect(302, '/feed');
  }

  // Capability probe so the Google button is hidden when the deployment has no
  // real OAuth credentials (clicking it would otherwise 503 silently).
  const probe = await fetch('/api/oauth/status', { credentials: 'include' });
  let googleEnabled = false;
  if (probe.ok) {
    const body = await probe.json();
    googleEnabled = Boolean(body?.google);
  }

  return { googleEnabled };
};
