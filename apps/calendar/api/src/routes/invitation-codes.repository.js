const pool = require('../db/pool');

async function create(codeHash, createdBy, expiresAt) {
  const result = await pool.query(
    `INSERT INTO invitation_codes (code_hash, created_by, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id, created_at`,
    [codeHash, createdBy, expiresAt]
  );
  return result.rows[0];
}

async function findByHash(codeHash) {
  const result = await pool.query(
    `SELECT id, code_hash, created_by, used_by, used_at, expires_at, is_active, created_at
     FROM invitation_codes WHERE code_hash = $1`,
    [codeHash]
  );
  return result.rows[0] || null;
}

async function findById(id) {
  const result = await pool.query(
    `SELECT id, code_hash, created_by, used_by, used_at, expires_at, is_active, created_at
     FROM invitation_codes WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

async function findAll() {
  const result = await pool.query(
    `SELECT ic.id, ic.code_hash, ic.created_by, u_creator.username as created_by_username,
            ic.used_by, u_used.username as used_by_username,
            ic.used_at, ic.expires_at, ic.is_active, ic.created_at
     FROM invitation_codes ic
     LEFT JOIN users u_creator ON ic.created_by = u_creator.id
     LEFT JOIN users u_used ON ic.used_by = u_used.id
     ORDER BY ic.created_at DESC`
  );
  return result.rows;
}

async function markAsUsed(id, usedBy) {
  await pool.query(
    `UPDATE invitation_codes SET used_by = $1, used_at = NOW(), is_active = false
     WHERE id = $2`,
    [usedBy, id]
  );
}

async function revoke(id) {
  await pool.query(
    `UPDATE invitation_codes SET is_active = false WHERE id = $1`,
    [id]
  );
}

module.exports = { create, findByHash, findById, findAll, markAsUsed, revoke };