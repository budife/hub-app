const crypto = require('crypto');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const usersRepo = require('../repositories/users.repository');
const resetRepo = require('../repositories/password-reset.repository');
const refreshTokensRepo = require('../repositories/refresh-tokens.repository');
const config = require('../config/env');

const GENERIC_MESSAGE = 'If the account exists, a password reset email has been sent.';

function getTransporter() {
  if (!config.smtp.host || !config.smtp.user || !config.smtp.password || !config.smtp.from) {
    const err = new Error('Password reset email is not configured');
    err.statusCode = 503;
    throw err;
  }
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: config.smtp.password },
  });
}

async function requestReset(email) {
  const user = await usersRepo.findByEmail(email.toLowerCase());
  if (!user || !user.is_active || !user.email) return GENERIC_MESSAGE;

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + config.passwordResetExpiry * 1000);
  await resetRepo.invalidateForUser(user.id);
  await resetRepo.create(user.id, tokenHash, expiresAt);

  const resetUrl = `${config.frontendUrl}/?resetToken=${encodeURIComponent(rawToken)}`;
  await getTransporter().sendMail({
    from: config.smtp.from,
    to: user.email,
    subject: 'Reset your buca password',
    text: `Use this link to reset your buca password. It expires in 1 hour:\n\n${resetUrl}`,
    html: `<p>Use the link below to reset your buca password. It expires in 1 hour.</p><p><a href="${resetUrl}">Reset password</a></p>`,
  });
  return GENERIC_MESSAGE;
}

async function resetPassword(rawToken, newPassword) {
  if (!rawToken || !newPassword || newPassword.length < 8) {
    const err = new Error('A reset token and a password of at least 8 characters are required');
    err.statusCode = 400;
    throw err;
  }
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const token = await resetRepo.findUsable(tokenHash);
  if (!token || !(await resetRepo.consume(token.id))) {
    const err = new Error('Reset token is invalid or expired');
    err.statusCode = 400;
    throw err;
  }
  await usersRepo.updatePassword(token.user_id, await bcrypt.hash(newPassword, 12));
  await refreshTokensRepo.revokeAllForUser(token.user_id);
}

module.exports = { requestReset, resetPassword };
