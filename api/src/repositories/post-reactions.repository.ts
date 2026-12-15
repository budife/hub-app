import { eq, and, inArray } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { postReactions } from '../db/schema/post-reactions';

export type ReactionAction = 'added' | 'updated' | 'removed';

/**
 * One reaction per user per post.
 * - no existing reaction        -> insert           ('added')
 * - different emoji             -> update in place  ('updated')
 * - same emoji (toggle off)     -> delete           ('removed')
 */
export async function toggleReaction(
  postId: string,
  userId: string,
  emoji: string
): Promise<{ action: ReactionAction; emoji: string }> {
  const existing = await db
    .select()
    .from(postReactions)
    .where(and(eq(postReactions.postId, postId), eq(postReactions.userId, userId)))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(postReactions).values({ postId, userId, emoji });
    return { action: 'added', emoji };
  }

  if (existing[0].emoji === emoji) {
    await db.delete(postReactions).where(eq(postReactions.id, existing[0].id));
    return { action: 'removed', emoji };
  }

  await db
    .update(postReactions)
    .set({ emoji })
    .where(eq(postReactions.id, existing[0].id));
  return { action: 'updated', emoji };
}

export async function addReaction(
  postId: string,
  userId: string,
  emoji: string
) {
  const result = await toggleReaction(postId, userId, emoji);
  return result;
}

export async function removeReaction(
  postId: string,
  userId: string,
  emoji: string
) {
  // Remove the user's reaction regardless of which emoji it holds.
  await db
    .delete(postReactions)
    .where(
      and(
        eq(postReactions.postId, postId),
        eq(postReactions.userId, userId)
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
  toggleReaction,
  removeReaction,
  findByPost,
  findByPostIds,
  findByPostAndUser,
};
