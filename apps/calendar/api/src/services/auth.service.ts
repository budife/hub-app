import bcrypt from 'bcrypt';
import pool from '../db/pool';
import usersRepo from '../repositories/users.repository';
import refreshTokensRepo from '../repositories/refresh-tokens.repository';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken, hashToken } from '../utils/tokens';
import config from '../config/env';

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

  if (!user.is_active) {
    const err = new Error('Account is deactivated');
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

  if (stored.revoked_at) {
    const err = new Error('Refresh token has been revoked');
    (err as any).statusCode = 401;
    throw err;
  }

  if (new Date(stored.expires_at) < new Date()) {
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

  if (stored && !stored.revoked_at) {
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
  return user;
}

export async function register(username: string, password: string, displayName?: string) {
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
  const existingUser = await usersRepo.findByUsername(username);
  if (existingUser) {
    const err = new Error('Username is already taken');
    (err as any).statusCode = 409;
    throw err;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO users (username, display_name, role, password_hash)
     VALUES ($1, $2, 'member', $3)
     RETURNING id, username, display_name, role, created_at`,
    [username, displayName || username, passwordHash]
  );
  const user = result.rows[0];
  return { id: user.id, username: user.username, displayName: user.display_name, role: user.role };
}

export default { login, register, refresh, logout, changePassword, getMe };
