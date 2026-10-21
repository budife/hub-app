import { Hono } from 'hono';
import { checkDatabaseHealth } from '../db/health';

const app = new Hono();

app.get('/api/health', async (c) => {
  const dbHealthy = await checkDatabaseHealth();
  const statusCode = dbHealthy ? 200 : 503;
  return c.json({
    status: dbHealthy ? 'ok' : 'degraded',
    service: 'hub-api',
    database: dbHealthy ? 'ok' : 'unreachable',
    timestamp: new Date().toISOString(),
  }, statusCode);
});

export default app;
