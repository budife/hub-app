import { desc, eq } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { invites } from '../db/schema/invites';

export interface InviteRow {
  id: string;
  tokenHash: string;
  createdBy: string;
  note?: string | null;
  expiresAt: Date;
  usedAt?: Date | null;
  usedBy?: string | null;
  createdAt?: Date | null;
}

export async function createInvite(
  tokenHash: string,
  createdBy: string,
  expiresAt: Date,
  note?: string
): Promise<InviteRow> {
  const rows = await db
    .insert(invites)
    .values({ tokenHash, createdBy, expiresAt, note: note || null })
    .returning();
  return rows[0] as InviteRow;
}

export async function listRecent(limit = 20) {
  return db
    .select({
      id: invites.id,
      note: invites.note,
      createdBy: invites.createdBy,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      usedBy: invites.usedBy,
      createdAt: invites.createdAt,
    })
    .from(invites)
    .orderBy(desc(invites.createdAt))
    .limit(limit);
}

export async function deleteById(id: string) {
  return db.delete(invites).where(eq(invites.id, id));
}

export default { createInvite, listRecent, deleteById };
