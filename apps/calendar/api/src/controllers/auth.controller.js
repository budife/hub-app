const { z } = require('zod');
const authService = require('../services/auth.service');

const registerSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(8),
  displayName: z.string().optional(),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } });
  }
  const { username, password } = parsed.data;

  const result = await authService.login(username, password);
  res.json(result);
}

async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } });
  }
  const { username, password, displayName } = parsed.data;

  const user = await authService.register(username, password, displayName);
  res.status(201).json({ message: 'Registration successful', user });
}

async function refresh(req, res) {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Refresh token is required' },
    });
  }

  const result = await authService.refresh(refreshToken);
  res.json(result);
}

async function logout(req, res) {
  const { refreshToken } = req.body;
  await authService.logout(refreshToken);
  res.json({ message: 'Logged out successfully' });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req.user.sub, currentPassword, newPassword);
  res.json({ message: 'Password changed successfully' });
}

async function me(req, res) {
  const user = await authService.getMe(req.user.sub);
  res.json({ data: user });
}

module.exports = { login, register, refresh, logout, changePassword, me };
