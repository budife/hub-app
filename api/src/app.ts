import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import config from './config/env';

import authRoutes from './routes/auth.routes';
import invitesRoutes from './routes/invites.routes';
import postsRoutes from './routes/posts.routes';
import healthRoutes from './routes/health.routes';
import userColorsRoutes from './routes/user-colors.routes';

const app = new Hono();

// Security headers with CSP
app.use('*', secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
    imgSrc: ["'self'", 'data:', 'https:'],
    fontSrc: ["'self'", 'https://cdnjs.cloudflare.com', 'https://fonts.gstatic.com'],
    connectSrc: ["'self'"],
  },
}));

// CORS
app.use('*', cors({
  origin: config.frontendUrl || '*',
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// Request logging
if (config.isDev) app.use('*', logger());

// Static file serving for uploads
app.get('/uploads/*', async (c) => {
  const path = c.req.path; // Keep full path including /uploads/
  const filePath = join('/data', path);
  console.error('UPLOADS request:', c.req.path, '->', filePath);
  
  try {
    const fileBuffer = await readFile(filePath);
    const ext = filePath.split('.').pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      pdf: 'application/pdf',
    };
    const contentType = mimeTypes[ext || ''] || 'application/octet-stream';
    return c.body(fileBuffer, 200, { 'Content-Type': contentType });
  } catch {
    return c.notFound();
  }
});

// ---------------------------------------------------------------------------
// Rate limiting — ONLY credential-guessing endpoints.
// Read endpoints (GET /me) and logout are intentionally NOT limited: the UI
// calls /me on every page load, so limiting it locks users out of their own UI.
// ---------------------------------------------------------------------------
const RATE_RULES: Record<string, { max: number; windowMs: number }> = {
  'POST /login': { max: 30, windowMs: 15 * 60 * 1000 },
  'POST /register': { max: 10, windowMs: 60 * 60 * 1000 },
  'POST /refresh': { max: 120, windowMs: 15 * 60 * 1000 },
  'POST /change-password': { max: 10, windowMs: 15 * 60 * 1000 },
  'GET /verify': { max: 60, windowMs: 15 * 60 * 1000 },
};

const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(c: Context): string {
  const xff = c.req.header('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return c.req.header('x-real-ip') || 'unknown';
}

const rateLimiter = async (c: Context, next: Next) => {
  const sub = c.req.path.replace(/^\/api\/(auth|invites)\//, '');
  const routeKey = `${c.req.method} /${sub}`;
  const rule = RATE_RULES[routeKey];

  // Not a limited endpoint → pass through
  if (!rule) {
    await next();
    return;
  }

  const now = Date.now();
  const bucketKey = `${clientIp(c)}|${routeKey}`;
  let entry = buckets.get(bucketKey);

  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + rule.windowMs };
    buckets.set(bucketKey, entry);
  }
  entry.count += 1;

  if (entry.count > rule.max) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: { code: 'RATE_LIMITED', message: `Too many requests. Try again in ${retryAfter}s.` } },
      429
    );
  }

  // Opportunistic cleanup so the map cannot grow without bound
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }

  await next();
};

app.use('/api/auth/*', rateLimiter);
app.use('/api/invites/*', rateLimiter);

// Routes
app.route('/', healthRoutes);
app.route('/api/auth', authRoutes);
app.route('/api/invites', invitesRoutes);
app.route('/api/posts', postsRoutes);
app.route('/api/colors', userColorsRoutes);

// 404
app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: `Route ${c.req.method} ${c.req.path} not found` } }, 404));

// Error handler
app.onError((err, c) => {
  const status = Number((err as any).statusCode ?? (err as any).status ?? 500);
  // Never leak internal details (SQL text, stack info) to clients
  if (!status || status >= 500) {
    console.error(err);
    return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }, 500);
  }
  const code = status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : 'REQUEST_ERROR';
  return c.json({ error: { code, message: err.message } }, status as any);
});

const port = config.port;
console.log(`hub-api (Hono) listening on port ${port} (${config.env})`);

serve({ fetch: app.fetch, port });

export default app;
