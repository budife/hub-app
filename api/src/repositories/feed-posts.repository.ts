import { eq, desc, isNull, and, count } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { feedPosts } from '../db/schema/feed-posts';
import { postEditHistory } from '../db/schema/post-edit-history';
import { users } from '../db/schema/users';

export async function create(
  userId: string,
  data: {
    content: string;
    photos: any[];
    placeId?: string | null;
    placeMention?: string | null;
    placeLat?: number | null;
    placeLng?: number | null;
    trackToCalendar: boolean;
  }
) {
  const result = await db
    .insert(feedPosts)
    .values({
      userId,
      content: data.content,
      photos: data.photos,
      placeId: data.placeId || null,
      placeMention: data.placeMention || null,
      placeLat: data.placeLat ?? null,
      placeLng: data.placeLng ?? null,
      trackToCalendar: data.trackToCalendar,
    })
    .returning({ id: feedPosts.id });
  const created = result[0];
  if (!created) return null;
  // Re-read with the author join so new posts render "Unknown" never.
  return findById(created.id);
}

export async function findById(id: string) {
  const result = await db
    .select({
      id: feedPosts.id,
      userId: feedPosts.userId,
      userName: users.username,
      avatarUrl: users.avatarUrl,
      content: feedPosts.content,
      photos: feedPosts.photos,
      placeId: feedPosts.placeId,
      placeMention: feedPosts.placeMention,
      placeLat: feedPosts.placeLat,
      placeLng: feedPosts.placeLng,
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
      editedAt: feedPosts.editedAt,
    })
    .from(feedPosts)
    .leftJoin(users, eq(feedPosts.userId, users.id))
    .where(and(eq(feedPosts.id, id), isNull(feedPosts.deletedAt)))
    .limit(1);
  return result[0] || null;
}

export async function findAllForFeed(limit: number = 20, offset: number = 0) {
  const rows = await db
    .select({
      id: feedPosts.id,
      userId: feedPosts.userId,
      userName: users.username,
      avatarUrl: users.avatarUrl,
      content: feedPosts.content,
      photos: feedPosts.photos,
      placeId: feedPosts.placeId,
      placeMention: feedPosts.placeMention,
      placeLat: feedPosts.placeLat,
      placeLng: feedPosts.placeLng,
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
      editedAt: feedPosts.editedAt,
    })
    .from(feedPosts)
    .leftJoin(users, eq(feedPosts.userId, users.id))
    .where(isNull(feedPosts.deletedAt))
    .orderBy(desc(feedPosts.createdAt))
    .limit(limit)
    .offset(offset);

  const [{ total }] = await db
    .select({ total: count() })
    .from(feedPosts)
    .where(isNull(feedPosts.deletedAt));

  return { rows, count: Number(total) };
}

export async function findByUser(userId: string, limit: number = 20, offset: number = 0) {
  const rows = await db
    .select({
      id: feedPosts.id,
      userId: feedPosts.userId,
      userName: users.username,
      avatarUrl: users.avatarUrl,
      content: feedPosts.content,
      photos: feedPosts.photos,
      placeId: feedPosts.placeId,
      placeMention: feedPosts.placeMention,
      placeLat: feedPosts.placeLat,
      placeLng: feedPosts.placeLng,
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
      editedAt: feedPosts.editedAt,
    })
    .from(feedPosts)
    .leftJoin(users, eq(feedPosts.userId, users.id))
    .where(and(isNull(feedPosts.deletedAt), eq(feedPosts.userId, userId)))
    .orderBy(desc(feedPosts.createdAt))
    .limit(limit)
    .offset(offset);

  const [{ total }] = await db
    .select({ total: count() })
    .from(feedPosts)
    .where(and(isNull(feedPosts.deletedAt), eq(feedPosts.userId, userId)));

  return { rows, count: Number(total) };
}

export async function update(
  id: string,
  userId: string,
  data: Partial<{
    content: string;
    photos: any[];
    placeId: string | null;
    placeMention: string | null;
    placeLat: number | null;
    placeLng: number | null;
    trackToCalendar: boolean;
  }>
) {
  // Owner check: verify this user owns the post
  const existing = await findById(id);
  if (!existing || existing.userId !== userId) {
    return null;
  }

  // Record edit history when content, place, or calendar flag actually changes
  const contentChanged = data.content !== undefined && data.content !== existing.content;
  const placeChanged = data.placeId !== undefined && data.placeId !== existing.placeId;
  const placeMentionChanged = data.placeMention !== undefined && data.placeMention !== existing.placeMention;
  const trackChanged = data.trackToCalendar !== undefined && data.trackToCalendar !== existing.trackToCalendar;
  const contentOrPlaceChanged = contentChanged || placeChanged || placeMentionChanged || trackChanged;

  if (contentOrPlaceChanged) {
    await db.insert(postEditHistory).values({
      postId: id,
      previousContent: existing.content,
      previousPlace: existing.placeMention || null,
      previousTrackToCalendar: existing.trackToCalendar,
      editedBy: userId,
    });
  }

  const result = await db
    .update(feedPosts)
    .set({
      ...data,
      updatedAt: new Date(),
      ...(contentOrPlaceChanged ? { editedAt: new Date() } : {}),
    })
    .where(eq(feedPosts.id, id))
    .returning({ id: feedPosts.id });
  const updated = result[0];
  if (!updated) return null;
  return findById(updated.id);
}

export async function softDeleteAny(id: string, editorUserId: string) {
  const existing = await findById(id);
  if (!existing) return null;
  const result = await db
    .update(feedPosts)
    .set({ deletedAt: new Date(), deletedBy: editorUserId })
    .where(eq(feedPosts.id, id))
    .returning({ id: feedPosts.id });
  return result[0] ? true : false;
}

/** Fetch full edit history for a post, newest first. */
export async function findEditHistory(postId: string) {
  const rows = await db
    .select({
      id: postEditHistory.id,
      postId: postEditHistory.postId,
      previousContent: postEditHistory.previousContent,
      previousPlace: postEditHistory.previousPlace,
      previousTrackToCalendar: postEditHistory.previousTrackToCalendar,
      editedBy: postEditHistory.editedBy,
      editedAt: postEditHistory.editedAt,
    })
    .from(postEditHistory)
    .where(eq(postEditHistory.postId, postId))
    .orderBy(desc(postEditHistory.editedAt));
  return rows;
}

export async function softDelete(id: string, userId: string) {
  // Owner check
  const existing = await findById(id);
  if (!existing || existing.userId !== userId) {
    return null;
  }

  const result = await db
    .update(feedPosts)
    .set({
      deletedAt: new Date(),
      deletedBy: userId,
    })
    .where(eq(feedPosts.id, id))
    .returning();
  return result[0] || null;
}

export async function findByPlaceId(placeId: string) {
  const result = await db
    .select()
    .from(feedPosts)
    .where(
      and(
        eq(feedPosts.placeId, placeId),
        isNull(feedPosts.deletedAt)
      )
    );
  return result;
}

export default {
  create,
  findById,
  findAllForFeed,
  findByUser,
  update,
  findEditHistory,
  softDelete,
  softDeleteAny,
  findByPlaceId,
};
