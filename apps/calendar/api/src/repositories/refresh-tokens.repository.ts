import pool from '../db/pool';

interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

export async function create(userId: string, tokenHash: string, expiresAt: Date) {
  const result = await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id, created_at`,
    [userId, tokenHash, expiresAt]
  );
  return result.rows[0];
}

export async function findByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
  const result = await pool.query(
    'SELECT id, user_id, token_hash, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash]
  );
  return result.rows[0] || null;
}

export async function revoke(id: string): Promise<void> {
  await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [id]);
}

export async function revokeAllForUser(userId: string): Promise<void> {
  await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

export default {
  create,
  findByHash,
  revoke,
  revokeAllForUser,
};
