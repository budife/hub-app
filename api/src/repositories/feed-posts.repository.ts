import { eq, desc, isNull, and, count } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { feedPosts } from '../db/schema/feed-posts';
import { users } from '../db/schema/users';

export async function create(
  userId: string,
  data: {
    content: string;
    photos: any[];
    placeId?: string | null;
    placeMention?: string | null;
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
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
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
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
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
      trackToCalendar: feedPosts.trackToCalendar,
      deletedAt: feedPosts.deletedAt,
      deletedBy: feedPosts.deletedBy,
      createdAt: feedPosts.createdAt,
      updatedAt: feedPosts.updatedAt,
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
  }>
) {
  // Owner check: verify this user owns the post
  const existing = await findById(id);
  if (!existing || existing.userId !== userId) {
    return null;
  }

  const result = await db
    .update(feedPosts)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(feedPosts.id, id))
    .returning({ id: feedPosts.id });
  const updated = result[0];
  if (!updated) return null;
  return findById(updated.id);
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
  softDelete,
  findByPlaceId,
};
