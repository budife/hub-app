import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  boolean,
} from 'drizzle-orm/pg-core';
import { feedPosts } from './feed-posts';

export const postEditHistory = pgTable('post_edit_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  postId: uuid('post_id').notNull().references(() => feedPosts.id, { onDelete: 'cascade' }),
  previousContent: text('previous_content').notNull(),
  previousPlace: text('previous_place'),
  previousTrackToCalendar: boolean('previous_track_to_calendar'),
  editedBy: uuid('edited_by').notNull(),
  editedAt: timestamp('edited_at', { withTimezone: true }).defaultNow().notNull(),
});
