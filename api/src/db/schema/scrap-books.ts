import { pgTable, uuid, timestamp, jsonb, text } from 'drizzle-orm/pg-core';
import { users } from './users';

export const scrapBooks = pgTable('scrap_books', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  pages: jsonb('pages').$type<ScrapBookPage[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export interface ScrapBookStamp {
  label: string;
  color: string;
  img: string | null;
}

export type ScrapBookItemKind = 'photo' | 'sticker';

export interface ScrapBookItem {
  id: string;
  kind: ScrapBookItemKind;
  cutout?: 'polaroid' | 'stamp' | 'zigzag' | 'torn' | 'none';
  src?: string;
  emoji?: string;
  caption?: string;
  x: number;
  y: number;
  rot?: number;
  scale?: number;
}

export interface ScrapBookPage {
  id: string;
  label?: string;
  items?: ScrapBookItem[];
  stamps?: ScrapBookStamp[]; // legacy shape, accepted for old payloads
}

// Bump when the validation shape changes; cheap guard against abuse/bloat.
export const MAX_PAGES = 60;
export const MAX_STAMPS_PER_PAGE = 120;
export const MAX_ITEMS_PER_PAGE = 120;
export const MAX_IMG_LENGTH = 4 * 1024 * 1024; // data URL per photo
export const MAX_TOTAL_BYTES = 16 * 1024 * 1024; // serialized book

export type ScrapBookPayload = ScrapBookPage[];

const ITEM_KINDS = new Set<ScrapBookItemKind>(['photo', 'sticker']);
const CUTOUTS = new Set<NonNullable<ScrapBookItem['cutout']>>(['polaroid', 'stamp', 'zigzag', 'torn', 'none']);

export function normalizePages(pages: ScrapBookPage[]): ScrapBookPage[] {
  return pages.map((page) => {
    if (Array.isArray(page.items)) {
      return { id: page.id, label: page.label ?? '', items: page.items };
    }
    const stamps = page.stamps ?? [];
    return {
      id: page.id,
      label: page.label ?? '',
      items: stamps.map((stamp, index) => {
        const base = {
          id: `legacy-${page.id}-${index}-${String(stamp.label).slice(0, 40)}`,
          x: 40 + index * 20,
          y: 40 + index * 20,
          rot: 0,
          scale: 1,
        };
        return stamp.img
          ? { ...base, kind: 'photo' as const, cutout: 'none' as const, src: stamp.img, caption: stamp.label }
          : { ...base, kind: 'sticker' as const, emoji: stamp.label };
      }),
    };
  });
}