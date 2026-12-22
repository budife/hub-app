import { Hono, type Context } from 'hono';
import authenticate from '../middleware/authenticate';
import { scrapBookRepository } from '../repositories/scrap-book.repository';

function getUserId(c: Context): string | null {
  const user = c.get('user') as any;
  return user ? user.sub : null;
}

const scrapBookRoutes = new Hono();

scrapBookRoutes.use('*', authenticate);

scrapBookRoutes.get('/', async (c) => {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { message: 'Unauthorized' } }, 401);
  try {
    const result = await scrapBookRepository.getPagesForUser(userId);
    if (!result) return c.json({ pages: [{ id: 'page-1', label: 'Halaman 1', items: [] }], updatedAt: null });
    return c.json({ pages: result.pages, updatedAt: result.updatedAt });
  } catch (err: any) {
    console.error('[scrapbook] get failed', err);
    return c.json({ error: { message: 'Failed to load scrap book' } }, 500);
  }
});

scrapBookRoutes.put('/', async (c) => {
  const userId = getUserId(c);
  if (!userId) return c.json({ error: { message: 'Unauthorized' } }, 401);
  try {
    const body = await c.req.json().catch(() => null);
    const pages = body?.pages;
    if (!Array.isArray(pages)) return c.json({ error: { message: 'pages array required' } }, 400);
    const result = await scrapBookRepository.replaceForUser(userId, pages);
    if (!result.ok) return c.json({ error: { message: result.error } }, 400);
    return c.json({ ok: true, updatedAt: result.row.updatedAt });
  } catch (err: any) {
    console.error('[scrapbook] save failed', err);
    return c.json({ error: { message: 'Failed to save scrap book' } }, 500);
  }
});

export default scrapBookRoutes;