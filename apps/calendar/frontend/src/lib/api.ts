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
  register: (username: string, password: string, displayName?: string) =>
    api('/api/auth/register', { method: 'POST', body: JSON.stringify({ username, password, displayName }) }),
  logout: () => api('/api/auth/logout', { method: 'POST' }),
  me: () => api('/api/auth/me'),
  refresh: () => api('/api/auth/refresh', { method: 'POST' }),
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
