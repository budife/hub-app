// SvelteKit API client (cookie-based auth, credentials: include)
const BASE = '';

export async function api(path: string, options: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const auth = {
  login: (username: string, password: string) =>
    api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (username: string, password: string, displayName: string | undefined, invite: string) =>
    api('/api/auth/register', { method: 'POST', body: JSON.stringify({ username, password, displayName, invite }) }),
  logout: () => api('/api/auth/logout', { method: 'POST' }),
  me: () => api('/api/auth/me'),
  refresh: () => api('/api/auth/refresh', { method: 'POST' }),
  updateProfile: (data: {
    displayName?: string;
    email?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
  }) => api('/api/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
};

export const invites = {
  verify: (token: string) => api(`/api/invites/verify?token=${encodeURIComponent(token)}`),
  create: (expiresInHours?: number, note?: string) =>
    api('/api/invites', { method: 'POST', body: JSON.stringify({ expiresInHours, note }) }),
  list: () => api('/api/invites'),
  remove: (id: string) => api(`/api/invites/${id}`, { method: 'DELETE' }),
};

export const posts = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return api(`/api/posts${qs}`);
  },
  get: (id: string) => api(`/api/posts/${id}`),
  create: (body: any) => api('/api/posts', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: any) => api(`/api/posts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: (id: string) => api(`/api/posts/${id}`, { method: 'DELETE' }),
};

export const feed = {
  list: (limit = 20, offset = 0) => api(`/api/feed?limit=${limit}&offset=${offset}`),
  get: (id: string) => api(`/api/feed/${id}`),
  create: (body: {
    content: string;
    photos?: string[];
    placeId?: string | null;
    placeMention?: string | null;
    trackToCalendar?: boolean;
  }) => api('/api/feed', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: any) => api(`/api/feed/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: (id: string) => api(`/api/feed/${id}`, { method: 'DELETE' }),
  react: (postId: string, emoji: string) =>
    api(`/api/feed/${postId}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) }),
  unreact: (postId: string, emoji: string) =>
    api(`/api/feed/${postId}/reactions/${encodeURIComponent(emoji)}`, { method: 'DELETE' }),
};

export const admin = {
  pendingApprovals: () => api('/api/admin/approvals'),
  approve: (id: string) => api(`/api/admin/approvals/${id}/approve`, { method: 'PATCH', body: JSON.stringify({}) }),
  reject: (id: string, reason?: string) =>
    api(`/api/admin/approvals/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason: reason || null }) }),
};

export const oauth = {
  start: () => api('/api/oauth/google'),
};
