import { jsonb, pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';

export const feedReplies = pgTable('feed_replies', {
  id: uuid('id').primaryKey().defaultRandom(),
  postId: uuid('post_id').notNull(),
  userId: uuid('user_id').notNull(),
  content: text('content').notNull(),
  photos: jsonb('photos').default([]).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
