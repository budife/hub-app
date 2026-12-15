import { and, desc, eq, isNull, count, sql } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { notifications } from '../db/schema/notifications';
import { users } from '../db/schema/users';

export async function create(data: {
  userId: string;
  actorId: string;
  type: string;
  postId?: string | null;
  replyId?: string | null;
  partnerUserId?: string | null;
}) {
  const rows = await db
    .insert(notifications)
    .values({
      userId: data.userId,
      actorId: data.actorId,
      type: data.type,
      postId: data.postId ?? null,
      replyId: data.replyId ?? null,
      partnerUserId: data.partnerUserId ?? null,
    })
    .returning({ id: notifications.id });
  return rows[0]?.id ?? null;
}

export async function listForUser(userId: string, limit = 30) {
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      postId: notifications.postId,
      replyId: notifications.replyId,
      partnerUserId: notifications.partnerUserId,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actorId: notifications.actorId,
      actorUsername: users.username,
      actorDisplayName: users.displayName,
      actorAvatarUrl: users.avatarUrl,
    })
    .from(notifications)
    .leftJoin(users, eq(notifications.actorId, users.id))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    postId: r.postId,
    replyId: r.replyId,
    partnerUserId: r.partnerUserId,
    read: r.readAt !== null,
    createdAt: r.createdAt,
    actor: r.actorId
      ? {
          id: r.actorId,
          username: r.actorUsername,
          displayName: r.actorDisplayName,
          avatarUrl: r.actorAvatarUrl,
        }
      : null,
  }));
}

export async function unreadCount(userId: string): Promise<number> {
  const rows = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return Number(rows[0]?.value ?? 0);
}

export async function markAllRead(userId: string): Promise<number> {
  const rows = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return rows.length;
}

export default { create, listForUser, unreadCount, markAllRead };