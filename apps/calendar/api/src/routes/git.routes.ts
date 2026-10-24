import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import authenticate from '../middleware/authenticate';

const app = new Hono();

app.use('*', authenticate);

app.get('/', (c) => {
  const file = process.env.GIT_STATUS_FILE || '/app/git-status.json';
  try {
    const raw = readFileSync(file, 'utf8');
    return c.json(JSON.parse(raw));
  } catch {
    return c.json({ generatedAt: null, repos: [], error: 'git-status.json not available' }, 503);
  }
});

export default app;
