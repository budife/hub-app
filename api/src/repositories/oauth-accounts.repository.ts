import { eq, and } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { oauthAccounts } from '../db/schema/oauth-accounts';

export async function create(
  userId: string,
  provider: string,
  oauthId: string,
  oauthEmail: string
) {
  const result = await db
    .insert(oauthAccounts)
    .values({
      userId,
      provider,
      oauthId,
      oauthEmail,
    })
    .returning();
  return result[0];
}

export async function findByOAuthId(provider: string, oauthId: string) {
  const result = await db
    .select()
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, provider),
        eq(oauthAccounts.oauthId, oauthId)
      )
    )
    .limit(1);
  return result[0] || null;
}

export async function findByUserId(userId: string) {
  const result = await db
    .select()
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, userId));
  return result;
}

export default {
  create,
  findByOAuthId,
  findByUserId,
};
