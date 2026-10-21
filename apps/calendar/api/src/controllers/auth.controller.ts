import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';
import authService from '../services/auth.service';

const registerSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(8),
  displayName: z.string().optional(),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export interface AuthRequest extends Request {
  user?: { sub: string };
}

export async function login(req: Request, res: Response) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } });
  }
  const { username, password } = parsed.data;

  const result = await authService.login(username, password);
  const cookieOpts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, maxAge: 15 * 60 * 1000 };
  res.cookie('access_token', result.accessToken, cookieOpts);
  res.cookie('refresh_token', result.refreshToken, { ...cookieOpts, maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.json(result);
}

export async function register(req: Request, res: Response) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } });
  }
  const { username, password, displayName } = parsed.data;

  const user = await authService.register(username, password, displayName);
  res.status(201).json({ message: 'Registration successful', user });
}

export async function refresh(req: Request, res: Response) {
  const refreshTokenValue = req.body?.refreshToken || req.cookies?.refresh_token;
  if (!refreshTokenValue) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Refresh token required' } });
  }

  const result = await authService.refresh(refreshTokenValue);
  const cookieOpts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, maxAge: 15 * 60 * 1000 };
  res.cookie('access_token', result.accessToken, cookieOpts);
  res.cookie('refresh_token', result.refreshToken, { ...cookieOpts, maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.json(result);
}

export async function logout(req: Request, res: Response) {
  const refreshTokenValue = req.body?.refreshToken || req.cookies?.refresh_token;
  await authService.logout(refreshTokenValue);
  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
  res.json({ message: 'Logged out successfully' });
}

export async function changePassword(req: AuthRequest, res: Response) {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req.user!.sub, currentPassword, newPassword);
  res.json({ message: 'Password changed successfully' });
}

export async function me(req: AuthRequest, res: Response) {
  const user = await authService.getMe(req.user!.sub);
  res.json({ data: user });
}

export default { login, register, refresh, logout, changePassword, me };
