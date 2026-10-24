import { Context } from 'hono';
import crypto from 'crypto';
import { z } from 'zod';
import config from '../config/env';
import invitesRepo from '../repositories/invites.repository';
import { hashToken } from '../utils/tokens';
import { db } from '../db/drizzle';
import { invites } from '../db/schema/invites';
import { and, eq, gt, isNull } from 'drizzle-orm';

const createSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).optional(),
  note: z.string().max(200).optional(),
});

const DEFAULT_EXPIRY_HOURS = 7 * 24;
const MAX_EXPIRY_HOURS = 30 * 24;

async function create(c: Context) {
  const user = c.get('user') as any;
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }, 400);
  }

  const hours = Math.min(parsed.data.expiresInHours ?? DEFAULT_EXPIRY_HOURS, MAX_EXPIRY_HOURS);
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  await invitesRepo.createInvite(tokenHash, user.sub, expiresAt, parsed.data.note);

  const base = (config.frontendUrl || '').replace(/\/+$/, '');
  return c.json(
    {
      data: {
        token,
        url: `${base}/register?invite=${token}`,
        expiresAt,
      },
    },
    201
  );
}

async function list(c: Context) {
  const rows = await invitesRepo.listRecent(20);
  const now = Date.now();
  return c.json({
    data: rows.map((r) => ({
      id: r.id,
      note: r.note,
      status: r.usedAt ? 'used' : new Date(r.expiresAt).getTime() < now ? 'expired' : 'active',
      expiresAt: r.expiresAt,
      usedAt: r.usedAt,
      createdAt: r.createdAt,
    })),
  });
}

async function verify(c: Context) {
  const token = c.req.query('token') || '';
  if (!token || token.length > 200) {
    return c.json({ valid: false });
  }
  const tokenHash = hashToken(token);
  const rows = await db
    .select({ expiresAt: invites.expiresAt })
    .from(invites)
    .where(and(eq(invites.tokenHash, tokenHash), isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
    .limit(1);

  if (!rows[0]) return c.json({ valid: false });
  return c.json({ valid: true, expiresAt: rows[0].expiresAt });
}

async function remove(c: Context) {
  const id = c.req.param('id');
  if (!id) return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid id' } }, 400);
  await invitesRepo.deleteById(id);
  return c.json({ message: 'Invite revoked' });
}

export default { create, list, verify, remove };
