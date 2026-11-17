import { Context, Next } from 'hono';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const store = new Map<string, RateLimitEntry>();

export function rateLimit(
  maxRequests: number,
  windowMs: number,
  keyGenerator?: (c: Context) => string
) {
  return async (c: Context, next: Next) => {
    const ip = keyGenerator ? keyGenerator(c) : c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown';
    const now = Date.now();
    const windowSec = Math.floor(windowMs / 1000);

    const entry = store.get(ip);
    if (!entry || now > entry.resetTime) {
      store.set(ip, { count: 1, resetTime: now + windowMs });
    } else {
      entry.count++;
      if (entry.count > maxRequests) {
        const retryAfter = Math.ceil((entry.resetTime - now) / 1000);
        return c.json(
          { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
          429,
          { 'Retry-After': String(retryAfter) }
        );
      }
    }

    // Cleanup old entries periodically
    if (store.size > 10000) {
      for (const [k, v] of store.entries()) {
        if (now > v.resetTime) store.delete(k);
      }
    }

    await next();
  };
}

export default rateLimit;