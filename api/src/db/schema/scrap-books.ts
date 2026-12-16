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

export interface ScrapBookPage {
  id: string;
  stamps?: ScrapBookStamp[];
}

// Bump when the validation shape changes; cheap guard against abuse/bloat.
export const MAX_PAGES = 60;
export const MAX_STAMPS_PER_PAGE = 120;
export const MAX_IMG_LENGTH = 4 * 1024 * 1024; // data URL per stamp
export const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // serialized book

export type ScrapBookPayload = ScrapBookPage[];