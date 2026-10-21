const pool = require('../db/pool');

async function invalidateForUser(userId) {
  await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [userId]);
}

async function create(userId, tokenHash, expiresAt) {
  const result = await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3) RETURNING id`,
    [userId, tokenHash, expiresAt]
  );
  return result.rows[0];
}

async function findUsable(tokenHash) {
  const result = await pool.query(
    `SELECT id, user_id FROM password_reset_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
    [tokenHash]
  );
  return result.rows[0] || null;
}

async function consume(id) {
  const result = await pool.query(
    `UPDATE password_reset_tokens SET used_at = NOW()
     WHERE id = $1 AND used_at IS NULL AND expires_at > NOW()
     RETURNING id, user_id`,
    [id]
  );
  return result.rows[0] || null;
}

module.exports = { invalidateForUser, create, findUsable, consume };
