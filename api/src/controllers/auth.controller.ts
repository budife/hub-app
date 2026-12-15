import { Context } from 'hono';
import { z } from 'zod';
import { setCookie, deleteCookie, getCookie } from 'hono/cookie';
import authService from '../services/auth.service';
import { verifyRefreshToken, hashToken } from '../utils/tokens';
import refreshTokensRepo from '../repositories/refresh-tokens.repository';

const registerSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(8),
  displayName: z.string().optional(),
  email: z.string().min(3).email('Email tidak valid'),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

function cookieOpts() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: 15 * 60,
  };
}

async function login(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }, 400);
  }
  const { username, password } = parsed.data;

  const result = await authService.login(username, password);
  setCookie(c, 'access_token', result.accessToken, cookieOpts());
  setCookie(c, 'refresh_token', result.refreshToken, { ...cookieOpts(), maxAge: 7 * 24 * 60 * 60 });
  return c.json(result);
}

async function register(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }, 400);
  }
  const { username, password, displayName, email } = parsed.data;

  const user = await authService.register(username, password, displayName, email);
  return c.json({ message: 'Registration successful', user }, 201);
}

async function refresh(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const refreshTokenValue = body?.refreshToken || getCookie(c, 'refresh_token');
  if (!refreshTokenValue) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Refresh token required' } }, 400);
  }

  const result = await authService.refresh(refreshTokenValue);
  setCookie(c, 'access_token', result.accessToken, cookieOpts());
  setCookie(c, 'refresh_token', result.refreshToken, { ...cookieOpts(), maxAge: 7 * 24 * 60 * 60 });
  return c.json(result);
}

async function logout(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const refreshTokenValue = body?.refreshToken || getCookie(c, 'refresh_token');
  await authService.logout(refreshTokenValue);
  deleteCookie(c, 'access_token', { path: '/' });
  deleteCookie(c, 'refresh_token', { path: '/' });
  return c.json({ message: 'Logged out successfully' });
}

async function changePassword(c: Context) {
  const user = c.get('user') as any;
  const body = await c.req.json().catch(() => ({}));
  const { currentPassword, newPassword } = body;
  await authService.changePassword(user.sub, currentPassword, newPassword);
  return c.json({ message: 'Password changed successfully' });
}

async function me(c: Context) {
  let userId: string | null = (c.get('user') as any)?.sub ?? null;
  // SSR page loads send an expired access token (15 min) but still have a
  // valid refresh cookie. Accept the refresh token read-only here so SSR can
  // render; we do NOT rotate it (rotation would orphan the browser's cookie).
  if (!userId) {
    const cookieHeader = c.req.header('cookie') || '';
    const rt = cookieHeader.split('refresh_token=')[1]?.split(';')[0];
    if (rt) {
      try {
        const decoded: any = verifyRefreshToken(rt);
        const stored = await refreshTokensRepo.findByHash(hashToken(rt));
        if (stored && !stored.revokedAt && new Date(stored.expiresAt) > new Date()) {
          userId = decoded.sub;
        }
      } catch {
        // fall through to 401
      }
    }
  }
  if (!userId) {
    return c.json({ error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, 401);
  }
  try {
    const data = await authService.getMe(userId);
    return c.json({ data });
  } catch (err: any) {
    // Blocked/pending accounts get the reason, not a bare 401, so the
    // frontend can explain it and keep the session out of internal routes.
    if ((err as any).code === 'ACCOUNT_NOT_APPROVED' || err.statusCode === 403) {
      return c.json({ error: { code: 'ACCOUNT_NOT_APPROVED', message: err.message } }, 403);
    }
    throw err;
  }
}

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  email: z.string().max(255).nullable().optional(),
  bio: z.string().max(1000).nullable().optional(),
  avatarUrl: z.string().max(400_000).nullable().optional(),
  coverUrl: z.string().max(400_000).nullable().optional(),
  coverColor: z.string().max(20).nullable().optional(),
  relationshipStatus: z.enum(['none', 'single', 'in_relationship', 'engaged', 'married', 'complicated', 'pending_partner']).optional(),
  partnerUserId: z.string().uuid().nullable().optional(),
  partnerSince: z.string().nullable().optional(),
});

async function updateProfile(c: Context) {
  const user = c.get('user') as any;
  const body = await c.req.json().catch(() => ({}));
  const parsed = updateProfileSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }, 400);
  }
  const data = await authService.updateProfile(user.sub, parsed.data);
  return c.json({ data });
}

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

async function forgotPassword(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Valid email required' } }, 400);
  }
  const result = await authService.forgotPassword(parsed.data.email);
  return c.json(result);
}

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

async function resetPassword(c: Context) {
  const body = await c.req.json().catch(() => ({}));
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }, 400);
  }
  const result = await authService.resetPassword(parsed.data.token, parsed.data.newPassword);
  return c.json(result);
}

export default { login, register, refresh, logout, changePassword, me, updateProfile, forgotPassword, resetPassword };
