import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import relationshipsService from './relationships.service';
import usersRepo from '../repositories/users.repository';
import refreshTokensRepo from '../repositories/refresh-tokens.repository';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken, hashToken } from '../utils/tokens';
import { db } from '../db/drizzle';
import { users } from '../db/schema/users';
import config from '../config/env';
import { avatarRef, coverRef } from '../utils/media';
import { isConfigured, sendPasswordResetEmail } from './mail.service';

interface User {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  is_active: boolean;
  created_at?: Date;
}

interface RefreshToken {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at?: Date | null;
}

interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    role: string;
  };
}

export async function login(username: string, password: string): Promise<LoginResult> {
  const user = await usersRepo.findByUsername(username);
  if (!user) {
    const err = new Error('Invalid credentials');
    (err as any).statusCode = 401;
    throw err;
  }

  // Approval gate: only 'active' (or legacy 'approved') accounts may log in.
  // Checked before password so blocked accounts get a clear reason.
  const approval = (user.approval_status || 'approved').toLowerCase();
  if (approval !== 'active' && approval !== 'approved') {
    const message =
      approval === 'pending'
        ? 'Akun Anda masih menunggu persetujuan admin'
        : approval === 'rejected'
          ? 'Pendaftaran akun Anda ditolak oleh admin'
          : approval === 'banned'
            ? 'Akun Anda telah diblokir oleh admin'
            : 'Akun Anda belum dapat digunakan';
    const err = new Error(message);
    (err as any).statusCode = 403;
    (err as any).code = 'ACCOUNT_NOT_APPROVED';
    throw err;
  }

  if (!user.is_active) {
    const err = new Error('Akun Anda telah dinonaktifkan');
    (err as any).statusCode = 403;
    throw err;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const err = new Error('Invalid credentials');
    (err as any).statusCode = 401;
    throw err;
  }

  await usersRepo.updateLastLogin(user.id);

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const tokenHash = hashToken(refreshToken);

  const decoded = verifyRefreshToken(refreshToken);
  const expiresAt = new Date((decoded as { exp: number }).exp * 1000);

  await refreshTokensRepo.create(user.id, tokenHash, expiresAt);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
    },
  };
}

export async function refresh(refreshTokenValue: string) {
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshTokenValue);
  } catch {
    const err = new Error('Invalid or expired refresh token');
    (err as any).statusCode = 401;
    throw err;
  }

  const tokenHash = hashToken(refreshTokenValue);
  const stored = await refreshTokensRepo.findByHash(tokenHash);

  if (!stored) {
    const err = new Error('Refresh token not found');
    (err as any).statusCode = 401;
    throw err;
  }

  if (stored.revokedAt) {
    const err = new Error('Refresh token has been revoked');
    (err as any).statusCode = 401;
    throw err;
  }

  if (new Date(stored.expiresAt) < new Date()) {
    const err = new Error('Refresh token has expired');
    (err as any).statusCode = 401;
    throw err;
  }

  // Revoke old token (rotation)
  await refreshTokensRepo.revoke(stored.id);

  const user = await usersRepo.findById((decoded as { sub: string }).sub);
  if (!user) {
    const err = new Error('User not found');
    (err as any).statusCode = 401;
    throw err;
  }

  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);
  const newTokenHash = hashToken(newRefreshToken);
  const newDecoded = verifyRefreshToken(newRefreshToken);

  await refreshTokensRepo.create(user.id, newTokenHash, new Date((newDecoded as { exp: number }).exp * 1000));

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn: config.jwtAccessExpiry,
  };
}

export async function logout(refreshTokenValue: string) {
  if (!refreshTokenValue) {
    return;
  }

  const tokenHash = hashToken(refreshTokenValue);
  const stored = await refreshTokensRepo.findByHash(tokenHash);

  if (stored && !stored.revokedAt) {
    await refreshTokensRepo.revoke(stored.id);
  }
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  if (!currentPassword || !newPassword) {
    const err = new Error('currentPassword and newPassword are required');
    (err as any).statusCode = 400;
    throw err;
  }

  if (newPassword.length < 8) {
    const err = new Error('newPassword must be at least 8 characters');
    (err as any).statusCode = 400;
    throw err;
  }

  const user = await usersRepo.findByIdWithPassword(userId);
  if (!user) {
    const err = new Error('User not found');
    (err as any).statusCode = 404;
    throw err;
  }

  const valid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!valid) {
    const err = new Error('Current password is incorrect');
    (err as any).statusCode = 401;
    throw err;
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  await usersRepo.updatePassword(userId, newPasswordHash);
}

export async function getMe(userId: string) {
  const user = await usersRepo.findById(userId);
  if (!user) {
    const err = new Error('User not found');
    (err as any).statusCode = 404;
    throw err;
  }
  // Approval gate: blocked accounts cannot read their own profile/session.
  const approval = (user.approval_status || 'approved').toLowerCase();
  if (approval !== 'active' && approval !== 'approved') {
    const message =
      approval === 'pending'
        ? 'Akun Anda masih menunggu persetujuan admin'
        : approval === 'rejected'
          ? 'Pendaftaran akun Anda ditolak oleh admin'
          : approval === 'banned'
            ? 'Akun Anda telah diblokir oleh admin'
            : 'Akun Anda belum dapat digunakan';
    const err = new Error(message);
    (err as any).statusCode = 403;
    (err as any).code = 'ACCOUNT_NOT_APPROVED';
    throw err;
  }
  // Never expose password_hash to the client
  const base = {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    email: user.email,
    bio: user.bio,
    role: user.role,
    avatarUrl: avatarRef(user.id, user.avatar_url),
    coverUrl: coverRef(user.id, user.cover_url),
    coverColor: user.cover_color,
    relationshipStatus: user.relationship_status || 'none',
    partnerUserId: user.partner_user_id ?? null,
    partnerSince: user.partner_since ?? null,
    partnerRequestType: user.partner_request_type ?? null,
    partnerRequestSince: user.partner_request_since ?? null,
    partnerUsername: null as string | null,
    partnerDisplayName: null as string | null,
    partnerAvatarUrl: null as string | null,
    isActive: user.is_active,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
    approvalStatus: user.approval_status,
  };
  // Partner display info for /me (confirmed partner only).
  const partnerIdForMe = user.relationship_status === 'pending_partner'
    ? user.partner_request_type && user.partner_user_id ? user.partner_user_id : null
    : user.partner_user_id;
  if (partnerIdForMe) {
    try {
      const partner = await usersRepo.findById(partnerIdForMe);
      if (partner) {
        (base as any).partnerUsername = partner.username;
        (base as any).partnerDisplayName = partner.display_name;
        (base as any).partnerAvatarUrl = partner.avatar_url ? avatarRef(partner.id, partner.avatar_url) : null;
      }
    } catch {}
  }
  if (user.role === 'admin') {
    const userApprovalsRepo = await import('../repositories/user-approvals.repository');
    const pending = await userApprovalsRepo.default.findPending();
    return { ...base, pendingRequests: pending.length };
  }
  return base;
}

export async function updateProfile(
  userId: string,
  input: { displayName?: string; email?: string | null; bio?: string | null; avatarUrl?: string | null; coverUrl?: string | null; coverColor?: string | null; relationshipStatus?: string; partnerUserId?: string | null; partnerSince?: string | null }
) {
  const patch: { displayName?: string; email?: string | null; bio?: string | null; avatarUrl?: string | null; coverUrl?: string | null; coverColor?: string | null } = {};

  if (input.relationshipStatus !== undefined) {
    const rel = await relationshipsService.setRelationship(userId, {
      status: input.relationshipStatus,
      partnerUserId: input.partnerUserId,
      partnerSince: input.partnerSince,
    });
    return getMe(userId);
  }

  if (input.displayName !== undefined) {
    const displayName = input.displayName.trim();
    if (!displayName || displayName.length > 100) {
      const err = new Error('Display name must be 1-100 characters');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.displayName = displayName;
  }

  if (input.email !== undefined) {
    const email = input.email?.trim() || null;
    if (email && (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      const err = new Error('Invalid email address');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.email = email;
  }

  if (input.bio !== undefined) {
    const bio = input.bio?.trim() || null;
    if (bio && bio.length > 1000) {
      const err = new Error('Bio must be at most 1000 characters');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.bio = bio;
  }

  if (input.avatarUrl !== undefined) {
    const avatarUrl = input.avatarUrl?.trim() || null;
    const isDataUrl =
      avatarUrl?.startsWith('data:image/png;base64,') ||
      avatarUrl?.startsWith('data:image/jpeg;base64,') ||
      avatarUrl?.startsWith('data:image/webp;base64,');
    if (avatarUrl && !isDataUrl && (avatarUrl.length > 500 || !/^https?:\/\/\S+$/i.test(avatarUrl))) {
      const err = new Error('Avatar URL must be a valid http(s) URL or image data URL');
      (err as any).statusCode = 400;
      throw err;
    }
    if (isDataUrl && avatarUrl.length > 400_000) {
      const err = new Error('Avatar image too large');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.avatarUrl = avatarUrl;
  }

  if (input.coverUrl !== undefined) {
    const coverUrl = input.coverUrl?.trim() || null;
    const isDataUrl = coverUrl?.startsWith('data:image/');
    if (coverUrl && !isDataUrl && (coverUrl.length > 500 || !/^https?:\/\/\S+$/i.test(coverUrl))) {
      const err = new Error('Cover URL must be a valid http(s) URL or image data URL');
      (err as any).statusCode = 400;
      throw err;
    }
    if (isDataUrl && coverUrl.length > 400_000) {
      const err = new Error('Cover image too large');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.coverUrl = coverUrl;
  }

  if (input.coverColor !== undefined) {
    const coverColor = input.coverColor?.trim() || null;
    if (coverColor && !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(coverColor)) {
      const err = new Error('Cover color must be a hex color like #2563eb');
      (err as any).statusCode = 400;
      throw err;
    }
    patch.coverColor = coverColor;
  }

  await usersRepo.updateProfile(userId, patch);
  return getMe(userId);
}

export async function register(username: string, password: string, displayName?: string, email?: string) {
  if (!email || !email.includes('@')) {
    const err = new Error('Email is required');
    (err as any).statusCode = 400;
    throw err;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    const err = new Error('Invalid email');
    (err as any).statusCode = 400;
    throw err;
  }
  if (!username || username.length < 3 || username.length > 50) {
    const err = new Error('Username must be 3-50 characters');
    (err as any).statusCode = 400;
    throw err;
  }
  if (username !== username.toLowerCase()) {
    const err = new Error('Username must be lowercase');
    (err as any).statusCode = 400;
    throw err;
  }
  if (!password || password.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    (err as any).statusCode = 400;
    throw err;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (existing[0]) {
      const err = new Error('Username is already taken');
      (err as any).statusCode = 409;
      throw err;
    }
    const existingEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existingEmail[0]) {
      const err = new Error('Email is already registered');
      (err as any).statusCode = 409;
      throw err;
    }

    const inserted = await db
      .insert(users)
      .values({ username, displayName: displayName || username, role: 'member', passwordHash, email: normalizedEmail, approvalStatus: 'pending' })
      .returning({ id: users.id, username: users.username, displayName: users.displayName, role: users.role });

    const created = inserted[0];
    const { default: userApprovalsRepo } = await import('../repositories/user-approvals.repository');
    await userApprovalsRepo.create(created.id, `local:${created.id}`, normalizedEmail);
    return { id: created.id, username: created.username, displayName: created.displayName, role: created.role, approvalStatus: 'pending' };
  } catch (err: any) {
    if (err?.code === '23505') {
      const dup = new Error('Username is already taken');
      (dup as any).statusCode = 409;
      throw dup;
    }
    throw err;
  }
}

function emailDeliveryError(): { message: string } {
  console.error('[auth] forgotPassword: email delivery not available (SMTP not configured)');
  return { message: 'If email exists in system, password reset link has been sent' };
}

export async function forgotPassword(email: string) {
  if (!email || !email.includes('@')) {
    const err = new Error('Valid email is required');
    (err as any).statusCode = 400;
    throw err;
  }

  const generic = { message: 'If email exists in system, password reset link has been sent' };

  if (!isConfigured()) {
    return emailDeliveryError();
  }

  const user = await usersRepo.findByEmail(email);
  if (!user) {
    // Don't leak email existence; just return success
    return generic;
  }

  // Generate reset token; store only its SHA-256 hash so a DB leak can't be replayed
  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

  await usersRepo.setResetToken(user.id, hashToken(resetToken), resetTokenExpiry);

  const resetUrl = `${config.frontendUrl}/reset-password?token=${resetToken}`;
  try {
    await sendPasswordResetEmail({ to: user.email, resetUrl, expiresAt: resetTokenExpiry });
  } catch (err: any) {
    console.error('[auth] forgotPassword: failed to send reset email', { to: user.email, error: err?.message });
  }

  const response: any = { ...generic };

  if (config.isDev) {
    response.dev_resetUrl = `${config.frontendUrl}/reset-password?token=${resetToken}`;
    response.dev_expiresAt = resetTokenExpiry.toISOString();
  }

  return response;
}

export async function resetPassword(token: string, newPassword: string) {
  if (!token) {
    const err = new Error('Reset token is required');
    (err as any).statusCode = 400;
    throw err;
  }

  if (!newPassword || newPassword.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    (err as any).statusCode = 400;
    throw err;
  }

  // Hash incoming token to match DB-stored hash
  const tokenHash = hashToken(token);
  
  // Find user by hashed token
  const user = await usersRepo.findByResetToken(tokenHash);
  if (!user) {
    const err = new Error('Invalid or expired reset token');
    (err as any).statusCode = 401;
    throw err;
  }

  // Check expiry — reject if missing or past
  if (!user.reset_token_expiry || new Date(user.reset_token_expiry) < new Date()) {
    const err = new Error('Reset token has expired');
    (err as any).statusCode = 401;
    throw err;
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  await usersRepo.updatePassword(user.id, newPasswordHash);
  await usersRepo.clearResetToken(user.id);

  return { message: 'Password reset successfully' };
}

export default { login, register, refresh, logout, changePassword, getMe, updateProfile, forgotPassword, resetPassword };
