import { pgTable, uuid, varchar, timestamp } from 'drizzle-orm/pg-core';

export const invites = pgTable('invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
  createdBy: uuid('created_by').notNull(),
  note: varchar('note', { length: 200 }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  usedBy: uuid('used_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});
