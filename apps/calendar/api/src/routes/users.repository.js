const pool = require('../db/pool');

async function findByUsername(username) {
  const result = await pool.query(
    'SELECT id, username, display_name, password_hash, role, avatar_url, email, bio, is_active, last_login_at, created_at FROM users WHERE username = $1',
    [username]
  );
  return result.rows[0] || null;
}

async function findById(id) {
  const result = await pool.query(
    'SELECT id, username, display_name, role, avatar_url, email, bio, is_active, last_login_at, created_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

async function findByIdWithPassword(id) {
  const result = await pool.query(
    'SELECT id, username, display_name, password_hash, role FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

async function updateLastLogin(id) {
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [id]);
}

async function updatePassword(id, passwordHash) {
  await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, id]);
}

async function upsertAdmin(username, displayName, passwordHash) {
  const result = await pool.query(
    `INSERT INTO users (username, display_name, role, password_hash)
     VALUES ($1, $2, 'admin', $3)
     ON CONFLICT (username) DO UPDATE SET
       password_hash = EXCLUDED.password_hash,
       display_name = EXCLUDED.display_name,
       updated_at = NOW()
     RETURNING id, username, display_name, role`,
    [username, displayName, passwordHash]
  );
  return result.rows[0];
}

module.exports = { findByUsername, findById, findByIdWithPassword, updateLastLogin, updatePassword, upsertAdmin };
