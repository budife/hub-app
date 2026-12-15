import { and, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm';
import { db } from '../db/drizzle';
import { users } from '../db/schema/users';

export interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  avatar_url?: string;
  email?: string;
  bio?: string;
  cover_url?: string;
  cover_color?: string;
  relationship_status?: string;
  partner_user_id?: string | null;
  partner_since?: string | null;
  partner_request_type?: string | null;
  partner_request_since?: string | null;
  is_active: boolean;
  last_login_at?: Date;
  created_at?: Date;
  approval_status?: string;
  reset_token?: string;
  reset_token_expiry?: Date;
}

export async function findByUsername(username: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt, approval_status: r.approvalStatus, cover_url: r.coverUrl, cover_color: r.coverColor, relationship_status: r.relationshipStatus, partner_user_id: r.partnerUserId, partner_since: r.partnerSince, partner_request_type: r.partnerRequestType, partner_request_since: r.partnerRequestSince };
}

export async function findByUsernames(usernames: string[]): Promise<UserRow[]> {
  if (usernames.length === 0) return [];
  const rows = await db
    .select()
    .from(users)
    .where(inArray(users.username, usernames));
  return rows.map((r: any) => ({
    id: r.id,
    username: r.username,
    display_name: r.displayName,
    password_hash: r.passwordHash,
    role: r.role,
    avatar_url: r.avatarUrl,
    email: r.email,
    bio: r.bio,
    is_active: r.isActive,
    last_login_at: r.lastLoginAt,
    created_at: r.createdAt,
    cover_url: r.coverUrl,
    cover_color: r.coverColor,
    relationship_status: r.relationshipStatus || 'none',
    partner_user_id: r.partnerUserId ?? null,
    partner_since: r.partnerSince ?? null,
    partner_request_type: r.partnerRequestType ?? null,
    partner_request_since: r.partnerRequestSince ?? null,
  }));
}

export async function findActiveUserIdsExcept(excludeUserId: string): Promise<string[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.isActive, true), ne(users.id, excludeUserId)));
  return rows.map((r) => r.id);
}

export async function findById(id: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt, approval_status: r.approvalStatus, cover_url: r.coverUrl, cover_color: r.coverColor, relationship_status: r.relationshipStatus, partner_user_id: r.partnerUserId, partner_since: r.partnerSince, partner_request_type: r.partnerRequestType, partner_request_since: r.partnerRequestSince };
}

export async function findByIdWithPassword(id: string): Promise<UserRow | null> {
  const rows = await db.select({ id: users.id, username: users.username, displayName: users.displayName, passwordHash: users.passwordHash, role: users.role, isActive: users.isActive }).from(users).where(eq(users.id, id)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, is_active: r.isActive };
}

export async function updateLastLogin(id: string): Promise<void> {
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, id));
}

export async function updatePassword(id: string, passwordHash: string): Promise<void> {
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, id));
}

export async function updateProfile(
  id: string,
  data: { displayName?: string; email?: string | null; bio?: string | null; avatarUrl?: string | null; coverUrl?: string | null; coverColor?: string | null }
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (data.displayName !== undefined) patch.displayName = data.displayName;
  if (data.email !== undefined) patch.email = data.email;
  if (data.bio !== undefined) patch.bio = data.bio;
  if (data.avatarUrl !== undefined) patch.avatarUrl = data.avatarUrl;
  if (data.coverUrl !== undefined) patch.coverUrl = data.coverUrl;
  if (data.coverColor !== undefined) patch.coverColor = data.coverColor;
  await db.update(users).set(patch).where(eq(users.id, id));
}

export async function createUser(username: string, displayName: string, passwordHash: string) {
  const result = await db
    .insert(users)
    .values({ username, displayName, role: 'member', passwordHash })
    .returning({ id: users.id, username: users.username, displayName: users.displayName, role: users.role, createdAt: users.createdAt });
  return result[0];
}

export async function upsertAdmin(username: string, displayName: string, passwordHash: string) {
  const result = await db
    .insert(users)
    .values({ username, displayName, role: 'admin', passwordHash })
    .onConflictDoUpdate({ target: users.username, set: { passwordHash, displayName, updatedAt: new Date() } })
    .returning({ id: users.id, username: users.username, displayName: users.displayName, role: users.role });
  return result[0];
}

export async function updateApprovalStatus(id: string, status: string): Promise<void> {
  await db.update(users).set({ approvalStatus: status, updatedAt: new Date() }).where(eq(users.id, id));
}

export async function findByEmail(email: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt };
}

export async function setResetToken(id: string, token: string, expiresAt: Date): Promise<void> {
  await db.update(users).set({ resetToken: token, resetTokenExpiry: expiresAt }).where(eq(users.id, id));
}

export async function findByResetToken(token: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.resetToken, token)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt, reset_token: r.resetToken, reset_token_expiry: r.resetTokenExpiry };
}

export async function clearResetToken(id: string): Promise<void> {
  await db.update(users).set({ resetToken: null, resetTokenExpiry: null }).where(eq(users.id, id));
}

export async function findAll(): Promise<UserRow[]> {
  const rows = await db.select().from(users);
  return rows.map((r: any) => ({
    id: r.id,
    username: r.username,
    display_name: r.displayName,
    password_hash: r.passwordHash,
    role: r.role,
    avatar_url: r.avatarUrl,
    email: r.email,
    bio: r.bio,
    is_active: r.isActive,
    last_login_at: r.lastLoginAt,
    created_at: r.createdAt,
    approval_status: r.approvalStatus,
  }));
}


export async function updateRelationship(
  userId: string,
  patch: {
    relationshipStatus?: string;
    partnerUserId?: string | null;
    partnerSince?: string | null;
    partnerRequestType?: string | null;
    partnerRequestSince?: string | null;
  }
): Promise<void> {
  const values: any = { updatedAt: new Date() };
  if (patch.relationshipStatus !== undefined) values.relationshipStatus = patch.relationshipStatus;
  if (patch.partnerUserId !== undefined) values.partnerUserId = patch.partnerUserId;
  if (patch.partnerSince !== undefined) values.partnerSince = patch.partnerSince;
  if (patch.partnerRequestType !== undefined) values.partnerRequestType = patch.partnerRequestType;
  if (patch.partnerRequestSince !== undefined) values.partnerRequestSince = patch.partnerRequestSince;
  await db.update(users).set(values).where(eq(users.id, userId));
}

export async function searchUsers(query: string, excludeId: string, limit = 10) {
  const q = `%${query.trim()}%`;
  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.isActive, true),
        ne(users.id, excludeId),
        or(ilike(users.username, q), ilike(users.displayName, q))
      )
    )
    .orderBy(desc(users.createdAt))
    .limit(limit);
  return rows.map((r: any) => ({
    id: r.id,
    username: r.username,
    displayName: r.displayName,
    avatarUrl: r.avatarUrl,
  }));
}

export default {
  findByUsername,
  findByUsernames,
  findActiveUserIdsExcept,
  findById,
  findByIdWithPassword,
  updateLastLogin,
  updatePassword,
  updateProfile,
  createUser,
  upsertAdmin,
  updateApprovalStatus,
  findByEmail,
  setResetToken,
  findByResetToken,
  clearResetToken,
  findAll,
  updateRelationship,
  searchUsers,
};
