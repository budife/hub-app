// Global fetch interceptor: one place that decides what a 401 means.
// - Protected /api/* : try one refresh, retry once, then clear auth + /login.
// - /api/auth/me    : clear local auth + stop realtime, but do not redirect
//   (the layout/page decides whether the session is actually gone).
// - Auth endpoints  : never redirect (invalid credentials must stay on login).
import { clearAuth, handleUnauthorized } from './auth';

const AUTH_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/logout',
  '/api/auth/me',
];

function isAuthPath(url: string): boolean {
  return AUTH_PATHS.some((p) => url === p || url.startsWith(`${p}?`) || url.startsWith(`${p}/`));
}

let originalFetch: typeof fetch | null = null;
let refreshing: Promise<boolean> | null = null;
let installed = false;

export function installFetchInterceptor() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const isApi = url.startsWith('/api/');
    const opts: RequestInit = {
      ...init,
      credentials: init?.credentials ?? 'include',
    };

    // Cookie session is the primary mechanism. If a Bearer token is ever
    // available (mobile/OAuth flows), attach it consistently.
    const headers = new Headers(opts.headers);
    const token = (window as any).__HUB_ACCESS_TOKEN as string | undefined;
    if (isApi && token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    opts.headers = headers;

    const run = () => originalFetch!(url, opts);

    let res = await run();

    if (res.status === 401 && isApi && url.includes('/api/auth/me')) {
      // Session probe failed: tear down live state, but let the layout/page
      // decide the redirect (ensureAuth already does this for SSR/client).
      handleUnauthorized(url, false);
      return res;
    }

    if (res.status === 401 && isApi && !isAuthPath(url)) {
      refreshing ??= (async () => {
        try {
          const r = await originalFetch!('/api/auth/refresh', { method: 'POST', credentials: 'include' });
          return r.ok;
        } catch {
          return false;
        }
      })();
      const refreshed = await refreshing;
      refreshing = null;
      if (refreshed) res = await run();
    }

    if (res.status === 401 && isApi && !isAuthPath(url)) {
      handleUnauthorized(url);
    }

    return res;
  };
}