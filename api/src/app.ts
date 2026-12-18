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
import postsRoutes from './routes/posts.routes';
import feedPostsRoutes from './routes/feed-posts.routes';
import adminRoutes from './routes/admin.routes';
import oauthRoutes from './routes/oauth.routes';
import notificationsRoutes from './routes/notifications.routes';
import usersRoutes from './routes/users.routes';
import realtimeRoutes from './routes/realtime.routes';
import healthRoutes from './routes/health.routes';
import userColorsRoutes from './routes/user-colors.routes';
// Deprecated: answers 410 Gone with Sunset: 2026-12-31 so old clients get a
// clear redirect signal instead of a bare 404. Self-contained (no controller).
import invitesRoutes from './routes/invites.routes';
import scrapBookRoutes from './routes/scrap-book.routes';
import mapStateRoutes from './routes/map-state.routes';
import geoRoutes from './routes/geo.routes';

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

// Static file serving for uploads (removed: storage must serve files directly)
// The API now accepts base64-encoded files and saves them to disk;
// file serving is handled by Nginx/static storage, not the API.



// Rate limiting is handled by the middleware (see api/src/middleware/rate-limit.ts)
// which uses the standard RATE_RULES for credential-guessing endpoints only.

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.route('/', healthRoutes);
app.route('/api/auth', authRoutes);
app.route('/api/oauth', oauthRoutes);
app.route('/api/posts', postsRoutes);
app.route('/api/feed', feedPostsRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/colors', userColorsRoutes);
app.route('/api/notifications', notificationsRoutes);
app.route('/api/users', usersRoutes);
app.route('/api/invites', invitesRoutes);
app.route('/api/scrap-book', scrapBookRoutes);
app.route('/api/map/state', mapStateRoutes);
app.route('/api/geo', geoRoutes);
app.route('/api', realtimeRoutes);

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
