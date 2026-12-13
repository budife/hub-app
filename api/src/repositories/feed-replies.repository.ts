import { eq } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { feedReplies } from '../db/schema/feed-replies';
import { users } from '../db/schema/users';

export async function create(
  postId: string,
  userId: string,
  content: string,
  photos: string[] = []
) {
  const result = await db
    .insert(feedReplies)
    .values({
      postId,
      userId,
      content,
      photos,
    })
    .returning({ id: feedReplies.id });
  const created = result[0];
  if (!created) return null;
  const rows = await db
    .select({
      id: feedReplies.id,
      postId: feedReplies.postId,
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
  await db.delete(feedReplies).where(eq(feedReplies.id, id));
}

export default { create, findByPostId, findById, deleteById };

