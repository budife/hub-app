const authService = require('../services/auth.service');
const invitesService = require('../services/invites.service');

async function login(req, res) {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Username and password are required' },
    });
  }

  const result = await authService.login(username, password);
  res.json(result);
}

async function register(req, res) {
  const { inviteCode, username, password, displayName } = req.body;

  if (!inviteCode || !username || !password) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'inviteCode, username, and password are required' },
    });
  }

  const user = await invitesService.registerWithInvite(inviteCode, username, password, displayName);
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
