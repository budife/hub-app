import pool from '../db/pool';

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  avatar_url?: string;
  email?: string;
  bio?: string;
  is_active: boolean;
  last_login_at?: Date;
  created_at?: Date;
}

export async function findByUsername(username: string): Promise<UserRow | null> {
  const result = await pool.query(
    'SELECT id, username, display_name, password_hash, role, avatar_url, email, bio, is_active, last_login_at, created_at FROM users WHERE username = $1',
    [username]
  );
  return result.rows[0] || null;
}

export async function findById(id: string): Promise<UserRow | null> {
  const result = await pool.query(
    'SELECT id, username, display_name, role, avatar_url, email, bio, is_active, last_login_at, created_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function findByIdWithPassword(id: string): Promise<UserRow | null> {
  const result = await pool.query(
    'SELECT id, username, display_name, password_hash, role FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function updateLastLogin(id: string): Promise<void> {
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [id]);
}

export async function updatePassword(id: string, passwordHash: string): Promise<void> {
  await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, id]);
}

export async function upsertAdmin(username: string, displayName: string, passwordHash: string) {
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

export default {
  findByUsername,
  findById,
  findByIdWithPassword,
  updateLastLogin,
  updatePassword,
  upsertAdmin,
};
