const pool = require('../db/pool');

async function create(userId, tokenHash, expiresAt) {
  const result = await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id, created_at`,
    [userId, tokenHash, expiresAt]
  );
  return result.rows[0];
}

async function findByHash(tokenHash) {
  const result = await pool.query(
    'SELECT id, user_id, token_hash, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash]
  );
  return result.rows[0] || null;
}

async function revoke(id) {
  await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [id]);
}

async function revokeAllForUser(userId) {
  await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

module.exports = { create, findByHash, revoke, revokeAllForUser };