// SvelteKit API client (cookie-based auth, credentials: include)
const BASE = '';

let refreshing: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function request(path: string, options: RequestInit = {}): Promise<any> {
  // FormData bodies must keep the browser-generated multipart boundary,
  // so never force a Content-Type header for them.
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const baseHeaders: Record<string, string> = isForm
    ? { ...((options.headers as Record<string, string>) || {}) }
    : { 'Content-Type': 'application/json', ...((options.headers as Record<string, string>) || {}) };

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: baseHeaders,
  });

  // Access token can expire while the page is open (or after a long-lived tab):
  // silently refresh once and retry, otherwise fall back to the real error.
  if (res.status === 401 && !(options as any).__retried) {
    const refreshed = await refreshSession();
    if (refreshed) {
      const retry = await fetch(`${BASE}${path}`, {
        ...options,
        credentials: 'include',
        headers: baseHeaders,
      } as RequestInit);
      if (retry.ok) return retry.json();
      if (retry.status !== 401) {
        const err = await retry.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Request failed: ${retry.status}`);
      }
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const e = new Error(err?.error?.message || `Request failed: ${res.status}`) as Error & { status?: number };
    e.status = res.status;
    throw e;
  }
  return res.json();
}

export async function api(path: string, options: RequestInit = {}) {
  return request(path, options);
}

export const auth = {
  login: (username: string, password: string) =>
    api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (username: string, password: string, displayName: string | undefined, email: string) =>
    api('/api/auth/register', { method: 'POST', body: JSON.stringify({ username, password, displayName, email }) }),
  logout: () => api('/api/auth/logout', { method: 'POST' }),
  me: () => api('/api/auth/me'),
  refresh: () => api('/api/auth/refresh', { method: 'POST' }),
  updateProfile: (data: {
    displayName?: string;
    email?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
    coverColor?: string | null;
  }) => api('/api/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
  // avatar data URL can exceed the default zod max(500), widened in api service
  changePassword: (currentPassword: string, newPassword: string) =>
    api('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
  forgotPassword: (email: string) =>
    api('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token: string, newPassword: string) =>
    api('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }),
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
  reply: (postId: string, content: string) =>
    api(`/api/feed/${postId}/replies`, { method: 'POST', body: JSON.stringify({ content }) }),
  getReplies: (postId: string) =>
    api(`/api/feed/${postId}/replies`),
  deleteReply: (postId: string, replyId: string) =>
    api(`/api/feed/${postId}/replies/${replyId}`, { method: 'DELETE' }),
  searchPlaces: (q: string, limit = 5) =>
    api(`/api/geo/search?q=${encodeURIComponent(q)}&limit=${limit}`),
};

export const admin = {
  pendingApprovals: () => api('/api/admin/approvals'),
  approve: (id: string) => api(`/api/admin/approvals/${id}/approve`, { method: 'PATCH', body: JSON.stringify({}) }),
  reject: (id: string, reason?: string) =>
    api(`/api/admin/approvals/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason: reason || null }) }),
  resetUserPassword: (userId: string) =>
    api(`/api/admin/users/${userId}/reset-password`, { method: 'POST', body: JSON.stringify({ userId }) }),
  users: () => api('/api/admin/users'),
  banUser: (id: string) => api(`/api/admin/users/${id}/ban`, { method: 'PATCH', body: JSON.stringify({}) }),
  unbanUser: (id: string) => api(`/api/admin/users/${id}/unban`, { method: 'PATCH', body: JSON.stringify({}) }),
  kickUser: (id: string) => api(`/api/admin/users/${id}/kick`, { method: 'POST', body: JSON.stringify({}) }),
  deleteUser: (id: string) => api(`/api/admin/users/${id}`, { method: 'DELETE' }),
};

export const oauth = {
  start: () => api('/api/oauth/google'),
};
