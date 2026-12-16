import { eq } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { scrapBooks, type ScrapBookPayload, MAX_PAGES, MAX_STAMPS_PER_PAGE, MAX_IMG_LENGTH, MAX_TOTAL_BYTES } from '../db/schema/scrap-books';

export function validatePages(pages: ScrapBookPayload): string | null {
  if (!Array.isArray(pages)) return 'Pages must be an array';
  if (pages.length > MAX_PAGES) return `At most ${MAX_PAGES} pages`;
  if (pages.length === 0) return 'At least one page is required';

  for (const page of pages) {
    if (!page || typeof page.id !== 'string' || !page.id) return 'Every page needs an id';
    const stamps = page.stamps ?? [];
    if (stamps.length > MAX_STAMPS_PER_PAGE) return `Page ${page.id}: at most ${MAX_STAMPS_PER_PAGE} stamps`;
    for (const stamp of stamps) {
      if (!stamp || typeof stamp.label !== 'string') return 'Every stamp needs a label';
      if (stamp.img !== null && typeof stamp.img !== 'string') return 'Stamp img must be string or null';
      if (stamp.img && !stamp.img.startsWith('data:')) return 'Stamp img must be a data URL';
      if (stamp.img && stamp.img.length > MAX_IMG_LENGTH) return 'Image too large (limit 4MB)';
      if (!stamp.color || !/^#[0-9a-fA-F]{6}$/.test(stamp.color)) return 'Stamp color must be a hex value';
    }
  }

  if (Buffer.byteLength(JSON.stringify(pages)) > MAX_TOTAL_BYTES) return 'Book too large (limit 8MB)';
  return null;
}

export const scrapBookRepository = {
  async getByUser(userId: string) {
    const rows = await db.select().from(scrapBooks).where(eq(scrapBooks.userId, userId));
    return rows[0] ?? null;
  },

  async replaceForUser(userId: string, pages: ScrapBookPayload) {
    const error = validatePages(pages);
    if (error) return { ok: false as const, error };

    const [row] = await db
      .insert(scrapBooks)
      .values({ userId, pages })
      .onConflictDoUpdate({
        target: scrapBooks.userId,
        set: { pages, updatedAt: new Date() },
      })
      .returning();

    return { ok: true as const, row };
  },
};