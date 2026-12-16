import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import config from '../config/env';
import oauthAccountsRepo from '../repositories/oauth-accounts.repository';
import userApprovalsRepo from '../repositories/user-approvals.repository';
import usersRepo from '../repositories/users.repository';
import { db } from '../db/drizzle';
import { users } from '../db/schema/users';
import { eq } from 'drizzle-orm';

const STATE_TTL_SECONDS = 600;

const PLACEHOLDER = /^(changeme|change-me|xxx+|\*+|<.*>)$/i;

function real(value: string | undefined): boolean {
  return Boolean(value && value.trim() && !PLACEHOLDER.test(value.trim()));
}

export function isConfigured(): boolean {
  return (
    real(config.google.clientId) &&
    real(config.google.clientSecret) &&
    real(config.google.callbackUrl)
  );
}

/** Signed, expiring state token — stateless CSRF + replay protection. */
export function createState(): string {
  return jwt.sign(
    { purpose: 'google_oauth', nonce: crypto.randomUUID() },
    config.jwtSecret,
    { expiresIn: STATE_TTL_SECONDS }
  );
}

export function verifyState(state: string | null | undefined): boolean {
  if (!state) return false;
  try {
    const decoded: any = jwt.verify(state, config.jwtSecret, { algorithms: ['HS256'] });
    return decoded?.purpose === 'google_oauth';
  } catch {
    return false;
  }
}

export function buildAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: config.google.clientId!,
    redirect_uri: config.google.callbackUrl!,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCode(code: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.google.clientId!,
      client_secret: config.google.clientSecret!,
      redirect_uri: config.google.callbackUrl!,
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err: any = new Error('Google token exchange failed');
    err.statusCode = 401;
    err.detail = text;
    throw err;
  }

  const tokens: any = await res.json();

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });

  if (!infoRes.ok) {
    const err: any = new Error('Google userinfo fetch failed');
    err.statusCode = 401;
    throw err;
  }

  const info: any = await infoRes.json();
  if (!info?.sub || !info?.email) {
    const err: any = new Error('Google profile missing sub/email');
    err.statusCode = 401;
    throw err;
  }

  return {
    oauthId: String(info.sub),
    email: String(info.email),
    name: info.name || String(info.email).split('@')[0],
    avatarUrl: info.picture || null,
    emailVerified: info.email_verified === true,
  };
}

/** Existing oauth link → login. Else create (or link by email) with pending approval. */
export async function resolveOAuthUser(profile: {
  oauthId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}) {
  const linked = await oauthAccountsRepo.findByOAuthId('google', profile.oauthId);
  if (linked) {
    const user = await usersRepo.findById(linked.userId);
    if (!user) {
      const err: any = new Error('Linked user missing');
      err.statusCode = 500;
      throw err;
    }
    return { user, approval: await userApprovalsRepo.findByOAuthId(profile.oauthId), isNew: false };
  }

  // Match an existing account by email (traditional signup) → link, keep approved status
  const existingRows = await db.select().from(users).where(eq(users.email, profile.email)).limit(1);
  const existing: any = existingRows[0];

  if (existing) {
    await oauthAccountsRepo.create(existing.id, 'google', profile.oauthId, profile.email);
    await db.update(users).set({ oauthEnabled: true, updatedAt: new Date() }).where(eq(users.id, existing.id));
    const user = await usersRepo.findById(existing.id);
    return { user, approval: await userApprovalsRepo.findByOAuthId(profile.oauthId), isNew: false };
  }

  // New user → pending admin approval
  const username = await uniqueUsername(profile.email, profile.name);
  const randomHash = crypto.randomBytes(32).toString('hex'); // no password login until set

  const inserted = await db
    .insert(users)
    .values({
      username,
      displayName: profile.name,
      email: profile.email,
      passwordHash: randomHash,
      role: 'member',
      avatarUrl: profile.avatarUrl,
      oauthEnabled: true,
      approvalStatus: 'pending',
    })
    .returning();
  const newUser: any = inserted[0];

  await oauthAccountsRepo.create(newUser.id, 'google', profile.oauthId, profile.email);
  const approval = await userApprovalsRepo.create(newUser.id, profile.oauthId, profile.email);

  const user = await usersRepo.findById(newUser.id);
  return { user, approval, isNew: true };
}

async function uniqueUsername(email: string, name: string): Promise<string> {
  const base = (email.split('@')[0] || name || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 40) || 'user';

  let candidate = base;
  for (let i = 0; i < 20; i++) {
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).limit(1);
    if (!rows[0]) return candidate;
    candidate = `${base}${i + 1}`.slice(0, 50);
  }
  return `${base}${crypto.randomBytes(3).toString('hex')}`.slice(0, 50);
}

export default { isConfigured, createState, verifyState, buildAuthUrl, exchangeCode, resolveOAuthUser };
