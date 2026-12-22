// SvelteKit API client (cookie-based auth, credentials: include).
// 401 handling lives in the global fetch interceptor (hooks.client.ts) so
// every endpoint -- including raw fetch() calls in components -- gets the
// same refresh/redirect policy instead of looping on unauthorized requests.
const BASE = '';

function authHeaders(options: RequestInit = {}): Record<string, string> {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (isForm) return { ...((options.headers as Record<string, string>) || {}) };
  return { 'Content-Type': 'application/json', ...((options.headers as Record<string, string>) || {}) };
}

export async function api(path: string, options: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: authHeaders(options),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const e = new Error(err?.error?.message || `Request failed: ${res.status}`) as Error & { status?: number };
    e.status = res.status;
    throw e;
  }
  return res.json();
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
    placeLat?: number | null;
    placeLng?: number | null;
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
  getReplies: (postId: string) => api(`/api/feed/${postId}/replies`),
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
  banUser: (userId: string) => api(`/api/admin/users/${userId}/ban`, { method: 'PATCH', body: JSON.stringify({}) }),
  unbanUser: (userId: string) => api(`/api/admin/users/${userId}/unban`, { method: 'PATCH', body: JSON.stringify({}) }),
  kickUser: (userId: string) => api(`/api/admin/users/${userId}/kick`, { method: 'POST', body: JSON.stringify({}) }),
  deleteUser: (userId: string) => api(`/api/admin/users/${userId}`, { method: 'DELETE' }),
};

export const oauth = {
  start: () => api('/api/oauth/google'),
};

export const hubScrapbook = {
  load: () => api('/api/scrap-book', { method: 'GET' }),
  save: (pages: any) => api('/api/scrap-book', {
    method: 'PUT',
    body: JSON.stringify({ pages }),
  }),
};