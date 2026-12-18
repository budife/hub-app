import { Hono, type Context } from 'hono';
import authenticate from '../middleware/authenticate';
import { mapStateRepository } from '../repositories/map-state.repository';

function getUserId(c: Context): string | null {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

const mapStateRoutes = new Hono();

mapStateRoutes.use('*', authenticate);

mapStateRoutes.get('/', async (c) => {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { message: 'Unauthorized' } }, 401);
  try {
    const row = await mapStateRepository.getByUser(userId);
    if (!row) return c.json({ pins: [], reviews: [], updatedAt: null });
    return c.json({ pins: row.data.pins, reviews: row.data.reviews, updatedAt: row.updatedAt });
  } catch (err: any) {
    console.error('[map-state] get failed', err);
    return c.json({ error: { message: 'Failed to load map state' } }, 500);
  }
});

mapStateRoutes.put('/', async (c) => {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { message: 'Unauthorized' } }, 401);
  try {
    const body = await c.req.json().catch(() => null);
    const pins = body?.pins;
    const reviews = body?.reviews;
    if (!Array.isArray(pins) || !Array.isArray(reviews)) {
      return c.json({ error: { message: 'pins and reviews arrays required' } }, 400);
    }
    const result = await mapStateRepository.replaceForUser(userId, { pins, reviews });
    if (!result.ok) return c.json({ error: { message: result.error } }, 400);
    return c.json({ ok: true, updatedAt: result.row.updatedAt });
  } catch (err: any) {
    console.error('[map-state] save failed', err);
    return c.json({ error: { message: 'Failed to save map state' } }, 500);
  }
});

export default mapStateRoutes;