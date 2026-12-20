declare const process: { env: Record<string, string | undefined> };

const API_BASE = process.env.API_BASE_URL || 'http://hub-api:3001';

export const handle = async ({ event, resolve }: any) => {
  const originalFetch = event.fetch;
  event.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('/api/')) {
      const fullUrl = `${API_BASE}${url}`;
      return originalFetch(fullUrl, {
        ...init,
        headers: {
          ...init?.headers,
          cookie: event.request.headers.get('cookie') || '',
        },
        credentials: 'include',
      });
    }
    return originalFetch(input, init);
  };

  return resolve(event);
};