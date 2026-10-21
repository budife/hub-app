import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import config from './config/env';
import { db } from './db/drizzle';

import authRoutes from './routes/auth.routes';
import postsRoutes from './routes/posts.routes';
import healthRoutes from './routes/health.routes';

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

// Rate limiting for auth endpoints (simple in-memory)
const authAttempts = new Map<string, { count: number; resetAt: number }>();
app.use('/api/auth/*', async (c, next) => {
  const ip = c.req.header('x-forwarded-for') || 'unknown';
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (entry && entry.resetAt > now) {
    if (entry.count >= 20) {
      return c.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } }, 429);
    }
    entry.count++;
  } else {
    authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  }
  await next();
});

// Routes
app.route('/', healthRoutes);
app.route('/api/auth', authRoutes);
app.route('/api/posts', postsRoutes);

// 404
app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: `Route ${c.req.method} ${c.req.path} not found` } }, 404));

// Error handler
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: { code: 'INTERNAL_ERROR', message: err.message } }, 500);
});

const port = config.port;
console.log(`hub-api (Hono) listening on port ${port} (${config.env})`);

serve({ fetch: app.fetch, port });

export default app;
