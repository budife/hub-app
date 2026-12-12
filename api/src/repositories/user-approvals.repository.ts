import { eq, and } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { userApprovals } from '../db/schema/user-approvals';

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
    .select()
    .from(userApprovals)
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
