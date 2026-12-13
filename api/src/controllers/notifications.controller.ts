import { Context } from 'hono';
import notificationsRepo from '../repositories/notifications.repository';

function getUserId(c: Context): string | null {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

async function list(c: Context) {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);

  const rawLimit = parseInt(c.req.query('limit') || '30', 10);
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 30, 1), 50);

  const [items, unread] = await Promise.all([
    notificationsRepo.listForUser(userId, limit),
    notificationsRepo.unreadCount(userId),
  ]);
  return c.json({ items, unread });
}

async function unread(c: Context) {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);
  return c.json({ unread: await notificationsRepo.unreadCount(userId) });
}

async function markAllRead(c: Context) {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } }, 401);
  const count = await notificationsRepo.markAllRead(userId);
  return c.json({ message: 'Marked all as read', count });
}

export default { list, unread, markAllRead };