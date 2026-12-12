import { eq, desc, isNull, and, count } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { feedPosts } from '../db/schema/feed-posts';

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
    .returning();
  return result[0];
}

export async function findById(id: string) {
  const result = await db
    .select()
    .from(feedPosts)
    .where(and(eq(feedPosts.id, id), isNull(feedPosts.deletedAt)))
    .limit(1);
  return result[0] || null;
}

export async function findAllForFeed(limit: number = 20, offset: number = 0) {
  const rows = await db
    .select()
    .from(feedPosts)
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
    .returning();
  return result[0] || null;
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
  update,
  softDelete,
  findByPlaceId,
};
