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
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Refresh token is required' } });
  }

  const result = await authService.refresh(refreshToken);
  res.json(result);
}

export async function logout(req: Request, res: Response) {
  const { refreshToken } = req.body;
  await authService.logout(refreshToken);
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
