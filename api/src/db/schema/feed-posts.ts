import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  boolean,
  jsonb,
  doublePrecision,
} from 'drizzle-orm/pg-core';

export const feedPosts = pgTable('feed_posts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  content: text('content').notNull(),
  photos: jsonb('photos').default([]).notNull(),
  placeId: uuid('place_id'),
  placeMention: text('place_mention'),
  placeLat: doublePrecision('place_lat'),
  placeLng: doublePrecision('place_lng'),
  trackToCalendar: boolean('track_to_calendar').default(true).notNull(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  deletedBy: uuid('deleted_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  editedAt: timestamp('edited_at', { withTimezone: true }),
});
