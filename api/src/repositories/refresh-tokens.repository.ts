import { eq, and, isNull } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { refreshTokens } from '../db/schema/refresh-tokens';

export async function create(userId: string, tokenHash: string, expiresAt: Date) {
  const result = await db
    .insert(refreshTokens)
    .values({ userId, tokenHash, expiresAt })
    .returning({ id: refreshTokens.id, createdAt: refreshTokens.createdAt });
  return result[0];
}

export async function findByHash(tokenHash: string) {
  const rows = await db
    .select({ id: refreshTokens.id, userId: refreshTokens.userId, tokenHash: refreshTokens.tokenHash, expiresAt: refreshTokens.expiresAt, revokedAt: refreshTokens.revokedAt })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);
  return (rows[0] as any) || null;
}

export async function revoke(id: string): Promise<void> {
  await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, id));
}

export async function revokeAllForUser(userId: string): Promise<void> {
  await db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

export default { create, findByHash, revoke, revokeAllForUser };