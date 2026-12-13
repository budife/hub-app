import { eq, and, inArray } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { postReactions } from '../db/schema/post-reactions';

export async function addReaction(
  postId: string,
  userId: string,
  emoji: string
) {
  // Upsert: if exists, replace; if not, insert
  const existing = await db
    .select()
    .from(postReactions)
    .where(
      and(
        eq(postReactions.postId, postId),
        eq(postReactions.userId, userId),
        eq(postReactions.emoji, emoji)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    // Already exists, return as-is
    return existing[0];
  }

  const result = await db
    .insert(postReactions)
    .values({
      postId,
      userId,
      emoji,
    })
    .returning();
  return result[0];
}

export async function removeReaction(
  postId: string,
  userId: string,
  emoji: string
) {
  await db
    .delete(postReactions)
    .where(
      and(
        eq(postReactions.postId, postId),
        eq(postReactions.userId, userId),
        eq(postReactions.emoji, emoji)
      )
    );
}

export async function findByPost(postId: string) {
  const result = await db
    .select()
    .from(postReactions)
    .where(eq(postReactions.postId, postId));
  return result;
}

export async function findByPostIds(postIds: string[]) {
  if (postIds.length === 0) return [];
  const result = await db
    .select()
    .from(postReactions)
    .where(inArray(postReactions.postId, postIds));
  return result;
}

export async function findByPostAndUser(postId: string, userId: string) {
  const result = await db
    .select()
    .from(postReactions)
    .where(
      and(
        eq(postReactions.postId, postId),
        eq(postReactions.userId, userId)
      )
    );
  return result;
}

export default {
  addReaction,
  removeReaction,
  findByPost,
  findByPostIds,
  findByPostAndUser,
};
