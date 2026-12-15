import { eq, and } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { userApprovals } from '../db/schema/user-approvals';
import { users } from '../db/schema/users';

export async function create(
  userId: string,
  oauthId: string,
  oauthEmail: string
) {
  const result = await db
    .insert(userApprovals)
    .values({
      userId,
      oauthId,
      oauthEmail,
      status: 'pending',
    })
    .returning();
  return result[0];
}

export async function findById(id: string) {
  const result = await db
    .select()
    .from(userApprovals)
    .where(eq(userApprovals.id, id))
    .limit(1);
  return result[0] || null;
}

export async function findPending() {
  const result = await db
    .select({
      id: userApprovals.id,
      userId: userApprovals.userId,
      oauthId: userApprovals.oauthId,
      oauthEmail: userApprovals.oauthEmail,
      status: userApprovals.status,
      requestedAt: userApprovals.requestedAt,
      approvedBy: userApprovals.approvedBy,
      approvedAt: userApprovals.approvedAt,
      rejectionReason: userApprovals.rejectionReason,
      user: {
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      },
    })
    .from(userApprovals)
    .leftJoin(users, eq(users.id, userApprovals.userId))
    .where(eq(userApprovals.status, 'pending'));
  return result;
}

export async function updateStatus(
  id: string,
  status: 'approved' | 'rejected' | 'pending',
  approvedBy?: string
) {
  const updateData: any = {
    status,
  };

  if (status === 'approved' && approvedBy) {
    updateData.approvedBy = approvedBy;
    updateData.approvedAt = new Date();
  }

  const result = await db
    .update(userApprovals)
    .set(updateData)
    .where(eq(userApprovals.id, id))
    .returning();
  return result[0] || null;
}

export async function findByOAuthId(oauthId: string) {
  const result = await db
    .select()
    .from(userApprovals)
    .where(eq(userApprovals.oauthId, oauthId))
    .limit(1);
  return result[0] || null;
}

export default {
  create,
  findById,
  findPending,
  updateStatus,
  findByOAuthId,
};
