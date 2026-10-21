/**
 * Seed or update the default admin user.
 *
 * Reads DEFAULT_ADMIN_PASSWORD from environment (or .env).
 * Hashes the password with bcrypt cost 12.
 * Creates or updates username "budd" with role admin.
 * Safe to run multiple times.
 *
 * Usage: npm run seed:admin
 */

const bcrypt = require('bcrypt');
const pool = require('../db/pool');
const config = require('../config/env');

async function seedAdmin() {
  const password = config.defaultAdminPassword;

  if (!password || password === 'change-me-local') {
    console.warn('WARNING: Using default admin password "change-me-local". Set DEFAULT_ADMIN_PASSWORD in .env for production.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const username = 'budd';
  const displayName = 'Budd';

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

  const user = result.rows[0];
  console.log(`Admin user "${user.username}" (${user.role}) seeded successfully.`);
  console.log(`  ID: ${user.id}`);
  console.log(`  Password: [${config.isProd ? 'configured' : 'from .env'}]`);

  await pool.end();
}

seedAdmin().catch((err) => {
  console.error('Failed to seed admin:', err.message);
  process.exit(1);
});