import { eq } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { mapStates, type MapStatePayload, validateMapState } from '../db/schema/map-state';

export const mapStateRepository = {
  async getByUser(userId: string) {
    const rows = await db.select().from(mapStates).where(eq(mapStates.userId, userId));
    return rows[0] ?? null;
  },

  async replaceForUser(userId: string, data: MapStatePayload) {
    const error = validateMapState(data);
    if (error) return { ok: false as const, error };

    const [row] = await db
      .insert(mapStates)
      .values({ userId, data })
      .onConflictDoUpdate({
        target: mapStates.userId,
        set: { data, updatedAt: new Date() },
      })
      .returning();

    return { ok: true as const, row };
  },
};