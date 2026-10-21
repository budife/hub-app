import { eq, and, or, desc } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { moments } from '../db/schema/moments';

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
  const conditions = [eq(moments.visibility, 'public'), eq(moments.deletedAt, null as any)];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  
  const countResult = await db.select({ count: moments.id }).from(moments).where(and(...conditions));
  const count = countResult.length;

  return { rows, count };
}

export async function findPublicById(id: string) {
  const rows = await db.select().from(moments).where(and(eq(moments.id, id), eq(moments.deletedAt, null as any), eq(moments.visibility, 'public'))).limit(1);
  return (rows[0] as any) || null;
}

// --- Member read: visibility IN ('public', 'members') ---

export async function findAllForMember({ date, limit = 50, offset = 0 }: { date?: string; limit?: number; offset?: number }) {
  const conditions = [eq(moments.deletedAt, null as any), or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members'))];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  
  const countResult = await db.select({ count: moments.id }).from(moments).where(and(...conditions));
  const count = countResult.length;

  return { rows, count };
}

export async function findVisibleById(id: string, isAuthenticated: boolean) {
  const visibilityCondition = isAuthenticated
    ? or(eq(moments.visibility, 'public'), eq(moments.visibility, 'members'))
    : eq(moments.visibility, 'public');

  const rows = await db.select().from(moments).where(and(eq(moments.id, id), eq(moments.deletedAt, null as any), visibilityCondition)).limit(1);
  return (rows[0] as any) || null;
}

// --- Owner read: user's own posts (including members-only) ---

export async function findAllByUser(userId: string, { date, limit = 50, offset = 0 }: { date?: string; limit?: number; offset?: number }) {
  const conditions = [eq(moments.userId, userId), eq(moments.deletedAt, null as any)];
  if (date) conditions.push(eq(moments.dateKey, date));

  const rows = await db.select().from(moments).where(and(...conditions)).orderBy(desc(moments.dateKey), desc(moments.createdAt)).limit(limit).offset(offset);
  
  const countResult = await db.select({ count: moments.id }).from(moments).where(and(...conditions));
  const count = countResult.length;

  return { rows, count };
}

export async function findById(id: string) {
  const rows = await db.select().from(moments).where(and(eq(moments.id, id), eq(moments.deletedAt, null as any))).limit(1);
  return (rows[0] as any) || null;
}

// --- Create ---

export async function create(
  userId: string,
  { dateKey, title, content, lovedBy, visibility }: { dateKey: string; title: string; content: string; lovedBy?: number | null; visibility?: string }
) {
  assertValidVisibility(visibility);

  const result = await db
    .insert(moments)
    .values({
      userId,
      dateKey,
      title,
      content,
      lovedBy: lovedBy || null,
      visibility: (visibility || 'public') as any,
    })
    .returning();
  return result[0] as any;
}

// --- Update (owner only) ---

export async function update(
  id: string,
  userId: string,
  { title, content, lovedBy, pinned, visibility }: { title?: string; content?: string; lovedBy?: number | null; pinned?: boolean; visibility?: string }
) {
  assertValidVisibility(visibility);

  const updates: any = {};
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (lovedBy !== undefined) updates.lovedBy = lovedBy;
  if (pinned !== undefined) updates.pinned = pinned;
  if (visibility !== undefined) updates.visibility = visibility;

  if (Object.keys(updates).length === 0) {
    return findById(id);
  }

  updates.updatedAt = new Date();
  updates.editedAt = new Date();
  updates.editedBy = userId;

  const result = await db
    .update(moments)
    .set(updates)
    .where(and(eq(moments.id, id), eq(moments.userId, userId), eq(moments.deletedAt, null as any)))
    .returning();
  return result[0] as any || null;
}

// --- Update any post (admin only, no user_id constraint) ---

export async function updateAny(
  id: string,
  editorUserId: string,
  { title, content, lovedBy, pinned, visibility }: { title?: string; content?: string; lovedBy?: number | null; pinned?: boolean; visibility?: string }
) {
  assertValidVisibility(visibility);

  const updates: any = {};
  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (lovedBy !== undefined) updates.lovedBy = lovedBy;
  if (pinned !== undefined) updates.pinned = pinned;
  if (visibility !== undefined) updates.visibility = visibility;

  if (Object.keys(updates).length === 0) {
    return findById(id);
  }

  updates.updatedAt = new Date();
  updates.editedAt = new Date();
  updates.editedBy = editorUserId;

  const result = await db
    .update(moments)
    .set(updates)
    .where(and(eq(moments.id, id), eq(moments.deletedAt, null as any)))
    .returning();
  return result[0] as any || null;
}

// --- Delete ---

export async function softDelete(id: string, userId: string) {
  const result = await db
    .update(moments)
    .set({ deletedAt: new Date(), deletedBy: userId, updatedAt: new Date() })
    .where(and(eq(moments.id, id), eq(moments.userId, userId), eq(moments.deletedAt, null as any)))
    .returning();
  return result[0] as any || null;
}

export default { findAllPublic, findPublicById, findAllForMember, findVisibleById, findAllByUser, findById, create, update, updateAny, softDelete };