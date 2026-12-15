import { jsonb, pgTable, uuid, text, timestamp, index, type AnyPgColumn } from 'drizzle-orm/pg-core';

export const feedReplies = pgTable(
  'feed_replies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id').notNull(),
    // null = top-level comment; set = nested reply to another comment
    parentId: uuid('parent_id').references((): AnyPgColumn => feedReplies.id),
    userId: uuid('user_id').notNull(),
    content: text('content').notNull(),
    photos: jsonb('photos').default([]).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    parentIdIdx: index('idx_feed_replies_parent_id').on(table.parentId),
  })
);
