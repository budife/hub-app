const crypto = require('crypto');
const bcrypt = require('bcrypt');
const pool = require('../db/pool');
const invitesRepo = require('../repositories/invitation-codes.repository');
const usersRepo = require('../repositories/users.repository');
const { hashToken } = require('../utils/tokens');

function generateInviteCode() {
  const part1 = crypto.randomBytes(3).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BUCA-${part1}-${part2}`;
}

async function createInvite(adminUserId, expiresInDays) {
  const plainCode = generateInviteCode();
  const codeHash = hashToken(plainCode);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + (expiresInDays || 7));

  await invitesRepo.create(codeHash, adminUserId, expiresAt);

  return {
    code: plainCode,
    expiresAt: expiresAt.toISOString(),
  };
}

async function listInvites() {
  const invites = await invitesRepo.findAll();
  return invites.map((inv) => ({
    id: inv.id,
    createdBy: inv.created_by_username,
    usedBy: inv.used_by_username || null,
    usedAt: inv.used_at ? inv.used_at.toISOString() : null,
    expiresAt: inv.expires_at.toISOString(),
    isActive: inv.is_active,
    createdAt: inv.created_at.toISOString(),
  }));
}

async function revokeInvite(inviteId) {
  const invite = await invitesRepo.findById(inviteId);
  if (!invite) {
    const err = new Error('Invitation code not found');
    err.statusCode = 404;
    throw err;
  }
  if (!invite.is_active) {
    const err = new Error('Invitation code is already inactive');
    err.statusCode = 400;
    throw err;
  }
  if (invite.used_by) {
    const err = new Error('Cannot revoke an already used invitation code');
    err.statusCode = 400;
    throw err;
  }
  await invitesRepo.revoke(inviteId);
}

async function registerWithInvite(inviteCode, username, password, displayName) {
  // Validate username
  if (!username || username.length < 3 || username.length > 50) {
    const err = new Error('Username must be 3-50 characters');
    err.statusCode = 400;
    throw err;
  }
  if (username !== username.toLowerCase()) {
    const err = new Error('Username must be lowercase');
    err.statusCode = 400;
    throw err;
  }

  // Validate password
  if (!password || password.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    err.statusCode = 400;
    throw err;
  }

  // Check duplicate username
  const existingUser = await usersRepo.findByUsername(username);
  if (existingUser) {
    const err = new Error('Username is already taken');
    err.statusCode = 409;
    throw err;
  }

  // Validate invite code
  const codeHash = hashToken(inviteCode);
  const invite = await invitesRepo.findByHash(codeHash);

  if (!invite) {
    const err = new Error('Invalid invitation code');
    err.statusCode = 400;
    throw err;
  }

  if (!invite.is_active) {
    const err = new Error('Invitation code is no longer active');
    err.statusCode = 400;
    throw err;
  }

  if (invite.used_by) {
    const err = new Error('Invitation code has already been used');
    err.statusCode = 400;
    throw err;
  }

  if (new Date(invite.expires_at) < new Date()) {
    const err = new Error('Invitation code has expired');
    err.statusCode = 400;
    throw err;
  }

  // Hash password and create user
  const passwordHash = await bcrypt.hash(password, 12);

  const newUser = await pool.query(
    `INSERT INTO users (username, display_name, role, password_hash)
     VALUES ($1, $2, 'member', $3)
     RETURNING id, username, display_name, role, created_at`,
    [username, displayName || username, passwordHash]
  );

  const user = newUser.rows[0];

  // Mark invite as used
  await invitesRepo.markAsUsed(invite.id, user.id);

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
  };
}

module.exports = { createInvite, listInvites, revokeInvite, registerWithInvite };