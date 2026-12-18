import { Context } from 'hono';
import { searchPlaces } from '../services/geo.service';

async function search(c: Context) {
  const q = c.req.query('q') ?? '';
  const rawLimit = parseInt(c.req.query('limit') || '5');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 10) : 5;

  if (q.trim().length < 3) {
    return c.json({ places: [], query: q });
  }

  try {
    const places = await searchPlaces(q, limit);
    return c.json({ places, query: q });
  } catch (err: any) {
    const status = err?.statusCode || 503;
    return c.json(
      { error: { code: status === 503 ? 'UPSTREAM_ERROR' : 'SEARCH_ERROR', message: err?.message || 'Place search failed' } },
      status as any
    );
  }
}

export default { search };