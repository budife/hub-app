import { eq } from 'drizzle-orm';
import { db } from '../db/drizzle';
import {
  scrapBooks,
  normalizePages,
  type ScrapBookItem,
  type ScrapBookPage,
  type ScrapBookPayload,
  MAX_PAGES,
  MAX_ITEMS_PER_PAGE,
  MAX_IMG_LENGTH,
  MAX_TOTAL_BYTES,
} from '../db/schema/scrap-books';

export function validatePages(pages: ScrapBookPayload): string | null {
  if (!Array.isArray(pages)) return 'Pages must be an array';
  if (pages.length > MAX_PAGES) return `At most ${MAX_PAGES} pages`;
  if (pages.length === 0) return 'At least one page is required';

  for (const page of pages) {
    if (!page || typeof page.id !== 'string' || !page.id) return 'Every page needs an id';
    if (page.label !== undefined && (typeof page.label !== 'string' || page.label.length > 200)) {
      return `Page ${page.id}: label must be a string under 200 characters`;
    }

    const hasItems = Array.isArray(page.items);
    const hasStamps = Array.isArray(page.stamps);
    if (!hasItems && !hasStamps) return `Page ${page.id}: needs items or stamps array`;

    if (hasItems) {
      const items = page.items ?? [];
      if (items.length > MAX_ITEMS_PER_PAGE) return `Page ${page.id}: at most ${MAX_ITEMS_PER_PAGE} items`;
      for (const item of items) {
        const itemError = validateItem(page.id, item);
        if (itemError) return itemError;
      }
    } else {
      const stamps = page.stamps ?? [];
      if (stamps.length > MAX_ITEMS_PER_PAGE) return `Page ${page.id}: at most ${MAX_ITEMS_PER_PAGE} stamps`;
      for (const stamp of stamps) {
        if (!stamp || typeof stamp.label !== 'string') return 'Every stamp needs a label';
        if (stamp.img !== null && typeof stamp.img !== 'string') return 'Stamp img must be string or null';
        if (stamp.img && !stamp.img.startsWith('data:')) return 'Stamp img must be a data URL';
        if (stamp.img && stamp.img.length > MAX_IMG_LENGTH) return 'Image too large (limit 4MB)';
        if (!stamp.color || !/^#[0-9a-fA-F]{6}$/.test(stamp.color)) return 'Stamp color must be a hex value';
      }
    }
  }

  if (Buffer.byteLength(JSON.stringify(pages)) > MAX_TOTAL_BYTES) return `Book too large (limit ${Math.round(MAX_TOTAL_BYTES / 1024 / 1024)}MB)`;
  return null;
}

function validateItem(pageId: string, item: ScrapBookItem) {
  if (!item || typeof item.id !== 'string' || !item.id) return 'Every item needs an id';
  if (item.kind !== 'photo' && item.kind !== 'sticker') return 'Item kind must be photo or sticker';
  if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) return `Item on page ${pageId}: x/y must be numbers`;
  if (item.rot !== undefined && !Number.isFinite(item.rot)) return `Item on page ${pageId}: rot must be a number`;
  if (item.scale !== undefined && (!Number.isFinite(item.scale) || item.scale <= 0)) return `Item on page ${pageId}: scale must be positive`;
  if (item.cutout !== undefined && !['polaroid', 'stamp', 'zigzag', 'torn', 'none'].includes(item.cutout)) {
    return `Item on page ${pageId}: invalid cutout`;
  }
  if (item.kind === 'photo') {
    if (typeof item.src !== 'string' || !item.src.startsWith('data:')) return `Photo item on page ${pageId} needs a data URL`;
    if (item.src.length > MAX_IMG_LENGTH) return `Image on page ${pageId} too large (limit 4MB)`;
  } else if (typeof item.emoji !== 'string' || !item.emoji.trim() || item.emoji.length > 16) {
    return `Sticker item on page ${pageId} needs an emoji`;
  }
  if (item.caption !== undefined && (typeof item.caption !== 'string' || item.caption.length > 200)) {
    return `Item on page ${pageId}: caption too long`;
  }
}

export const scrapBookRepository = {
  async getByUser(userId: string) {
    const rows = await db.select().from(scrapBooks).where(eq(scrapBooks.userId, userId));
    return rows[0] ?? null;
  },

  async getPagesForUser(userId: string): Promise<{ pages: ScrapBookPage[]; updatedAt: Date } | null> {
    const row = await this.getByUser(userId);
    if (!row) return null;
    return { pages: normalizePages(row.pages), updatedAt: row.updatedAt };
  },

  async replaceForUser(userId: string, pages: ScrapBookPayload) {
    const error = validatePages(pages);
    if (error) return { ok: false as const, error };

    const normalized = normalizePages(pages);

    const [row] = await db
      .insert(scrapBooks)
      .values({ userId, pages: normalized })
      .onConflictDoUpdate({
        target: scrapBooks.userId,
        set: { pages: normalized, updatedAt: new Date() },
      })
      .returning();

    return { ok: true as const, row };
  },
};