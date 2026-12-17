import { eq, and, or, desc, asc, count, isNull, isNotNull, gte, inArray } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { moments } from '../db/schema/moments';
import { users } from '../db/schema/users';
import { validateUserColor } from './user-colors.repository';

const VALID_VISIBILITY = ['public', 'members'] as const;

function assertValidVisibility(value: string | undefined) {
  if (value !== undefined && !VALID_VISIBILITY.includes(value as any)) {
    const err = new Error('visibility must be "public" or "members"');
    (err as any).statusCode = 400;
    throw err;
  }
}

// --- Public read: only visibility = 'public' ---

export async function findAllPublic({ date, limit = 50, offset = 0 }: { date?: string; limit?: number; offset?: number }) {
  const conditions = [eq(moments.visibility, 'public'), isNull(moments.deletedAt)];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  
  const [{ total }] = await db.select({ total: count() }).from(moments).where(and(...conditions));

  return { rows, count: Number(total) };
}

export async function findPublicById(id: string) {
  const rows = await db.select().from(moments).where(and(eq(moments.id, id), isNull(moments.deletedAt), eq(moments.visibility, 'public'))).limit(1);
  return (rows[0] as any) || null;
}

// --- Member read: visibility IN ('public', 'members') ---

export async function findAllForMember({ date, limit = 50, offset = 0 }: { date?: string; limit?: number; offset?: number }) {
  const conditions = [isNull(moments.deletedAt), or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members'))];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  const [{ total }] = await db.select({ total: count() }).from(moments).where(and(...conditions));

  return { rows, count: Number(total) };
}

// Calendar feed: moments joined with author profile (username, avatar, color)
export async function findAllForCalendar(limit = 500) {
  const rows = await db
    .select({
      id: moments.id,
      userId: moments.userId,
      dateKey: moments.dateKey,
      title: moments.title,
      content: moments.content,
      lovedBy: moments.lovedBy,
      visibility: moments.visibility,
      rating: moments.rating,
      review: moments.review,
      isPlan: moments.isPlan,
      planStatus: moments.planStatus,
      tags: moments.tags,
      checklist: moments.checklist,
      completedAt: moments.completedAt,
      location: moments.location,
      photos: moments.photos,
      color: moments.color,
      startTime: moments.startTime,
      endTime: moments.endTime,
      allDay: moments.allDay,
      createdAt: moments.createdAt,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(moments)
    .leftJoin(users, eq(moments.userId, users.id))
    .where(and(isNull(moments.deletedAt), or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members'))))
    .orderBy(desc(moments.dateKey), desc(moments.createdAt))
    .limit(limit);

  return rows.map((r: any) => ({
    ...r,
    color: r.color || r.username, // fallback: caller can derive stable per-user color
  }));
}

export async function findUpcomingForMember(limit = 5) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await db
    .select()
    .from(moments)
    .where(and(isNull(moments.deletedAt), or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members')), isNotNull(moments.dateKey), gte(moments.dateKey, today)))
    .orderBy(asc(moments.dateKey), asc(moments.createdAt))
    .limit(limit);
  return rows;
}

export async function findByTrackFromPost(trackFromPost: string) {
  const rows = await db.select().from(moments).where(eq(moments.trackFromPost, trackFromPost));
  return rows[0] as any || null;
}

export async function softDeleteByTrackFromPost(trackFromPost: string, userId: string) {
  const result = await db
    .update(moments)
    .set({ deletedAt: new Date(), deletedBy: userId })
    .where(and(eq(moments.trackFromPost, trackFromPost), isNull(moments.deletedAt)))
    .returning();
  return result[0] as any || null;
}

export async function findVisibleById(id: string, isAuthenticated: boolean) {
  const visibilityCondition = isAuthenticated
    ? or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members'))
    : eq(moments.visibility, 'public');

  const rows = await db.select().from(moments).where(and(eq(moments.id, id), isNull(moments.deletedAt), visibilityCondition)).limit(1);
  return (rows[0] as any) || null;
}

// --- Owner read: user's own posts (including members-only) ---

export async function findAllByUser(userId: string, { date, limit = 50, offset = 0 }: { date?: string; limit?: number; offset?: number }) {
  const conditions = [eq(moments.userId, userId), isNull(moments.deletedAt)];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  
  const [{ total }] = await db.select({ total: count() }).from(moments).where(and(...conditions));

  return { rows, count: Number(total) };
}

export async function findById(id: string) {
  const rows = await db.select().from(moments).where(and(eq(moments.id, id), isNull(moments.deletedAt))).limit(1);
  return (rows[0] as any) || null;
}

// --- Create ---

export async function create(
  userId: string,
  { dateKey, title, content, lovedBy, visibility, rating, review, color, location, photos, startTime, endTime, allDay, isPlan, planStatus, tags, checklist, trackFromPost }: { dateKey?: string | null; title: string; content: string; lovedBy?: string | null; visibility?: string; rating?: number | null; review?: string | null; color?: string; location?: string | null; photos?: string[]; startTime?: string | null; endTime?: string | null; allDay?: boolean; isPlan?: boolean; planStatus?: string; tags?: string | null; checklist?: any[]; trackFromPost?: string | null }
) {
  assertValidVisibility(visibility);

  // Validate color belongs to user if provided
  if (color && !(await validateUserColor(userId, color))) {
    const err = new Error('Invalid color: not in your palette');
    (err as any).statusCode = 400;
    throw err;
  }

  const result = await db
    .insert(moments)
    .values({
      userId,
      dateKey: dateKey || null,
      title,
      content,
      lovedBy: lovedBy || null,
      visibility: (visibility || 'public') as any,
      rating: rating ?? null,
      review: review ?? null,
      color: color || null,
      isPlan: isPlan ?? false,
      planStatus: planStatus || (dateKey ? 'scheduled' : 'idea'),
      tags: tags || null,
      checklist: checklist || [],
      location: location || null,
      photos: photos || [],
      startTime: startTime || null,
      endTime: endTime || null,
      allDay: allDay ?? true,
      trackFromPost: trackFromPost || null,
    })
    .returning();
  return result[0] as any;
}

// --- Update (owner only) ---

export async function update(
  id: string,
  userId: string,
  { title, content, lovedBy, pinned, visibility, rating, review, color, location, photos, startTime, endTime, allDay, dateKey, isPlan, planStatus, tags, checklist, completedAt, trackFromPost }: { title?: string; content?: string; lovedBy?: string | null; pinned?: boolean; visibility?: string; rating?: number | null; review?: string | null; color?: string; location?: string | null; photos?: string[]; startTime?: string | null; endTime?: string | null; allDay?: boolean; dateKey?: string | null; isPlan?: boolean; planStatus?: string; tags?: string | null; checklist?: any[]; completedAt?: Date | null; trackFromPost?: string | null }
) {
  assertValidVisibility(visibility);

  // Validate color belongs to user if provided
  if (color !== undefined) {
    if (color !== null && !(await validateUserColor(userId, color))) {
      const err = new Error('Invalid color: not in your palette');
      (err as any).statusCode = 400;
      throw err;
    }
  }

  const updates: any = {};
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (lovedBy !== undefined) updates.lovedBy = lovedBy;
  if (pinned !== undefined) updates.pinned = pinned;
  if (visibility !== undefined) updates.visibility = visibility;
  if (rating !== undefined) updates.rating = rating;
  if (review !== undefined) updates.review = review;
  if (color !== undefined) updates.color = color;
  if (location !== undefined) updates.location = location;
  if (photos !== undefined) updates.photos = photos;
  if (startTime !== undefined) updates.startTime = startTime;
  if (endTime !== undefined) updates.endTime = endTime;
  if (allDay !== undefined) updates.allDay = allDay;
  if (dateKey !== undefined) updates.dateKey = dateKey;
  if (isPlan !== undefined) updates.isPlan = isPlan;
  if (planStatus !== undefined) updates.planStatus = planStatus;
  if (tags !== undefined) updates.tags = tags;
  if (checklist !== undefined) updates.checklist = checklist;
  if (completedAt !== undefined) updates.completedAt = completedAt;
  if (trackFromPost !== undefined) updates.trackFromPost = trackFromPost;

  if (Object.keys(updates).length === 0) {
    return findById(id);
  }

  updates.updatedAt = new Date();
  updates.editedAt = new Date();
  updates.editedBy = userId;

  const result = await db
    .update(moments)
    .set(updates)
    .where(and(eq(moments.id, id), eq(moments.userId, userId), isNull(moments.deletedAt)))
    .returning();
  return result[0] as any || null;
}

// --- Update any post (admin only, no user_id constraint) ---

export async function updateAny(
  id: string,
  editorUserId: string,
  { title, content, lovedBy, pinned, visibility, rating, review, color, location, photos, startTime, endTime, allDay, dateKey, isPlan, planStatus, tags, checklist, completedAt, trackFromPost }: { title?: string; content?: string; lovedBy?: string | null; pinned?: boolean; visibility?: string; rating?: number | null; review?: string | null; color?: string; location?: string | null; photos?: string[]; startTime?: string | null; endTime?: string | null; allDay?: boolean; dateKey?: string | null; isPlan?: boolean; planStatus?: string; tags?: string | null; checklist?: any[]; completedAt?: Date | null; trackFromPost?: string | null }
) {
  assertValidVisibility(visibility);

  if (color !== undefined && color !== null && !(await validateUserColor(editorUserId, color))) {
    const err = new Error('Invalid color: not in your palette');
    (err as any).statusCode = 400;
    throw err;
  }

  const updates: any = {};
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (lovedBy !== undefined) updates.lovedBy = lovedBy;
  if (pinned !== undefined) updates.pinned = pinned;
  if (visibility !== undefined) updates.visibility = visibility;
  if (rating !== undefined) updates.rating = rating;
  if (review !== undefined) updates.review = review;
  if (color !== undefined) updates.color = color;
  if (location !== undefined) updates.location = location;
  if (photos !== undefined) updates.photos = photos;
  if (startTime !== undefined) updates.startTime = startTime;
  if (endTime !== undefined) updates.endTime = endTime;
  if (allDay !== undefined) updates.allDay = allDay;
  if (dateKey !== undefined) updates.dateKey = dateKey;
  if (isPlan !== undefined) updates.isPlan = isPlan;
  if (planStatus !== undefined) updates.planStatus = planStatus;
  if (tags !== undefined) updates.tags = tags;
  if (checklist !== undefined) updates.checklist = checklist;
  if (completedAt !== undefined) updates.completedAt = completedAt;
  if (trackFromPost !== undefined) updates.trackFromPost = trackFromPost;

  if (Object.keys(updates).length === 0) {
    return findById(id);
  }

  updates.updatedAt = new Date();
  updates.editedAt = new Date();
  updates.editedBy = editorUserId;

  const result = await db
    .update(moments)
    .set(updates)
    .where(and(eq(moments.id, id), isNull(moments.deletedAt)))
    .returning();
  return result[0] as any || null;
}

// --- Delete ---

export async function softDelete(id: string, userId: string) {
  const result = await db
    .update(moments)
    .set({ deletedAt: new Date(), deletedBy: userId, updatedAt: new Date() })
    .where(and(eq(moments.id, id), eq(moments.userId, userId), isNull(moments.deletedAt)))
    .returning();
  return result[0] as any || null;
}

// Admin-only soft delete: bypass owner check.
export async function softDeleteAny(id: string, userId: string) {
  const result = await db
    .update(moments)
    .set({ deletedAt: new Date(), deletedBy: userId, updatedAt: new Date() })
    .where(and(eq(moments.id, id), isNull(moments.deletedAt)))
    .returning();
  return result[0] as any || null;
}

export default { findAllPublic, findPublicById, findAllForMember, findAllForCalendar, findUpcomingForMember, findByTrackFromPost, softDeleteByTrackFromPost, findVisibleById, findAllByUser, findById, create, update, updateAny, softDelete, softDeleteAny };