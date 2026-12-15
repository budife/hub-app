import { eq, inArray, count, sql } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { feedReplies } from '../db/schema/feed-replies';
import { users } from '../db/schema/users';

export async function create(
  postId: string,
  userId: string,
  content: string,
  photos: string[] = [],
  parentId: string | null = null
) {
  const result = await db
    .insert(feedReplies)
    .values({
      postId,
      userId,
      content,
      photos,
      parentId,
    })
    .returning({ id: feedReplies.id });
  const created = result[0];
  if (!created) return null;
  const rows = await db
    .select({
      id: feedReplies.id,
      postId: feedReplies.postId,
      parentId: feedReplies.parentId,
      userId: feedReplies.userId,
      userName: users.username,
      avatarUrl: users.avatarUrl,
      content: feedReplies.content,
      photos: feedReplies.photos,
      createdAt: feedReplies.createdAt,
      updatedAt: feedReplies.updatedAt,
    })
    .from(feedReplies)
    .leftJoin(users, eq(feedReplies.userId, users.id))
    .where(eq(feedReplies.id, created.id))
    .limit(1);
  return rows[0] || null;
}

export async function findByPostId(postId: string) {
  return db
    .select({
      id: feedReplies.id,
      postId: feedReplies.postId,
      parentId: feedReplies.parentId,
      userId: feedReplies.userId,
      userName: users.username,
      avatarUrl: users.avatarUrl,
      content: feedReplies.content,
      photos: feedReplies.photos,
      createdAt: feedReplies.createdAt,
      updatedAt: feedReplies.updatedAt,
    })
    .from(feedReplies)
    .leftJoin(users, eq(feedReplies.userId, users.id))
    .where(eq(feedReplies.postId, postId))
    .orderBy(feedReplies.createdAt);
}

export async function findById(id: string) {
  const result = await db
    .select()
    .from(feedReplies)
    .where(eq(feedReplies.id, id))
    .limit(1);
  return result[0];
}

export async function deleteById(id: string) {
  // Remove the reply and any nested descendants (arbitrary depth) so the
  // parent_id FK doesn't block the delete.
  await db.execute(sql`
    WITH RECURSIVE descendants AS (
      SELECT id FROM feed_replies WHERE id = ${id}
      UNION ALL
      SELECT r.id FROM feed_replies r
      JOIN descendants d ON r.parent_id = d.id
    )
    DELETE FROM feed_replies WHERE id IN (SELECT id FROM descendants)
  `);
}

/** Reply totals per post id, for showing the comment count before replies load. */
export async function countByPostIds(postIds: string[]) {
  const out: Record<string, number> = {};
  if (postIds.length === 0) return out;
  const rows = await db
    .select({ postId: feedReplies.postId, total: count() })
    .from(feedReplies)
    .where(inArray(feedReplies.postId, postIds))
    .groupBy(feedReplies.postId);
  for (const r of rows) out[r.postId] = Number(r.total);
  return out;
}

export default { create, findByPostId, findById, deleteById, countByPostIds };

