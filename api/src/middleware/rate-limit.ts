import { Context, Next } from 'hono';

interface RateRule {
  max: number;
  windowMs: number;
  userMax?: number;
}

// Rate limiting rules — ONLY credential-guessing endpoints.
// Read endpoints (GET /me) and logout are intentionally NOT limited:
// the UI calls /me on every page load, so limiting it locks users out
// of their own UI.
export const RATE_RULES: Record<string, RateRule> = {
  'POST /login': { max: 30, windowMs: 15 * 60 * 1000 },
  'POST /register': { max: 10, windowMs: 60 * 60 * 1000 },
  'POST /refresh': { max: 120, windowMs: 15 * 60 * 1000 },
  'POST /change-password': { max: 10, windowMs: 15 * 60 * 1000 },
  'POST /forgot-password': { max: 5, windowMs: 15 * 60 * 1000 },
  'POST /reset-password': { max: 5, windowMs: 15 * 60 * 1000 },
  'GET /verify': { max: 60, windowMs: 15 * 60 * 1000 },
  // Public place search proxy: 30/min per IP, but 120/min per signed-in user.
  'GET /geo/search': { max: 30, windowMs: 60 * 1000, userMax: 120 },
  // Posts write endpoints (create/update/delete/to-feed): 5 per 15 min per IP
  'POST /posts': { max: 5, windowMs: 15 * 60 * 1000 },
  'PATCH /posts': { max: 10, windowMs: 15 * 60 * 1000 },
  'DELETE /posts': { max: 10, windowMs: 15 * 60 * 1000 },
  'POST /posts/to-feed': { max: 10, windowMs: 15 * 60 * 1000 },
};

interface Bucket {
  count: number;
  resetAt: number;
}

// In-memory rate limiter (single process). For multi-instance deployments,
// replace with a shared store (Redis) + middleware.
export class RateLimiter {
  private buckets: Map<string, Bucket>;

  constructor() {
    this.buckets = new Map();
  }

  getBucketKey(ip: string, routeKey: string): string {
    return `${ip}|${routeKey}`;
  }

  clientIp(c: Context): string {
    // NPM proxies straight to this service (single hop) and appends the peer it
    // saw: `X-Forwarded-For: $http_x_forwarded_for, $remote_addr`. Anything the
    // client sent lands BEFORE that last entry, so the last entry is the only
    // value we can trust — keying on the first entry let a caller reset its own
    // bucket by rotating a spoofed header.
    const xff = c.req.header('x-forwarded-for');
    if (xff) {
      const chain = xff.split(',').map((s) => s.trim()).filter(Boolean);
      if (chain.length > 0) return chain[chain.length - 1];
    }
    return c.req.header('x-real-ip') || 'unknown';
  }

  async handle(c: Context, next: Next) {
    const path = c.req.path;
    // Strip /api/ prefix for all routes
    let sub = path.startsWith('/api/') ? path.slice(5) : path;
    // Auth/invites routes key on the leaf (/login, /register), not /auth/login
    sub = sub.replace(/^(auth|invites)\//, '');
    // Normalize id-like segments so POST /posts/:id/to-feed keys as POST /posts/to-feed
    // and PATCH /posts/:id keys as PATCH /posts.
    const normalized = sub
      .replace(/\/[0-9a-fA-F-]{8,}/g, '/:id')  // UUIDs
      .replace(/\/\d+/g, '/:id')                // numeric ids
      .replace(/\/+$/, '')                       // trailing slash
      .replace(/\/:id\/:id$/, '/:id');           // collapse trailing :id/:id
    const routeKey = `${c.req.method} /${normalized}`;
    const rule = RATE_RULES[routeKey];

    // Not a limited endpoint → pass through
    if (!rule) {
      await next();
      return;
    }

    const now = Date.now();
    const user = c.get('user') as { sub?: string } | null | undefined;
    const identity = user?.sub ? `u:${user.sub}` : `ip:${this.clientIp(c)}`;
    const bucketKey = `${identity}|${routeKey}`;
    let entry = this.buckets.get(bucketKey);
    const limit = user?.sub && rule.userMax ? rule.userMax : rule.max;

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + rule.windowMs };
      this.buckets.set(bucketKey, entry);
    }
    entry.count += 1;

    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      c.header('Retry-After', String(retryAfter));
      return c.json(
        { error: { code: 'RATE_LIMITED', message: `Too many requests. Try again in ${retryAfter}s.` } },
        429
      );
    }

    // Opportunistic cleanup so the map cannot grow without bound
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }

    await next();
  }
}

// Singleton instance
export const rateLimiter = new RateLimiter();

// Default export for backward compatibility (auth routes use this)
export default rateLimiter;

