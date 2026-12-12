import { eq } from 'drizzle-orm';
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
  is_active: boolean;
  last_login_at?: Date;
  created_at?: Date;
}

export async function findByUsername(username: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt };
}

export async function findById(id: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!rows[0]) return null;
  const r = rows[0] as any;
  return { id: r.id, username: r.username, display_name: r.displayName, password_hash: r.passwordHash, role: r.role, avatar_url: r.avatarUrl, email: r.email, bio: r.bio, is_active: r.isActive, last_login_at: r.lastLoginAt, created_at: r.createdAt };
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
  data: { displayName?: string; email?: string | null; bio?: string | null; avatarUrl?: string | null }
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (data.displayName !== undefined) patch.displayName = data.displayName;
  if (data.email !== undefined) patch.email = data.email;
  if (data.bio !== undefined) patch.bio = data.bio;
  if (data.avatarUrl !== undefined) patch.avatarUrl = data.avatarUrl;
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

export default {
  findByUsername,
  findById,
  findByIdWithPassword,
  updateLastLogin,
  updatePassword,
  updateProfile,
  createUser,
  upsertAdmin,
  updateApprovalStatus,
};
