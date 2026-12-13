import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import authenticate from '../middleware/authenticate';
import { addClient, removeClient } from '../realtime/hub';

const app = new Hono();

app.get('/realtime', authenticate, (c) => {
  const user = (c as any).get('user') as any;
  const userId = user?.sub;
  if (!userId) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);

  return streamSSE(c, async (sse) => {
    const client = async (event: string, data: unknown) => {
      await sse.writeSSE({ event, data: JSON.stringify(data) });
    };

    addClient(userId, client);
    await sse.writeSSE({ event: 'ready', data: JSON.stringify({ userId }) });

    const heartbeat = setInterval(() => {
      sse.writeSSE({ event: 'ping', data: JSON.stringify({ ts: Date.now() }) }).catch(() => {});
    }, 25_000);

    sse.onAbort(() => {
      clearInterval(heartbeat);
      removeClient(userId, client);
    });

    // Keep the stream open until the client disconnects.
    await new Promise<void>((resolve) => {
      sse.onAbort(() => resolve());
    });
  });
});

export default app;