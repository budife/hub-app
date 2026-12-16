/**
 * Set (or reset) a user's password from stdin.
 *
 * The password is read from stdin so it never appears in argv, shell
 * history, or process listings. Nothing is echoed back.
 *
 * Usage:
 *   printf '%s' 'new-password' | npm run set-password -- budd
 *   docker exec -i hub-api node dist/scripts/set-password.js budd < /path/to/file
 *
 * Exit codes: 0 ok, 1 bad usage / unknown user / DB error.
 */

import bcrypt from 'bcrypt';
import pool from '../db/pool';

const MIN_LENGTH = 8;

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) {
    throw new Error('Password must be piped on stdin; interactive input is not supported');
  }

  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  // Strip a single trailing newline only — passwords may contain spaces,
  // and `echo` (unlike `printf`/`< file`) appends one.
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main() {
  const username = process.argv[2] || 'budd';
  const password = await readStdin();

  if (password.length < MIN_LENGTH) {
    throw new Error(`Password must be at least ${MIN_LENGTH} characters`);
  }

  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `UPDATE users SET password_hash = $1, updated_at = NOW()
      WHERE username = $2
      RETURNING id, username, role`,
    [hash, username]
  );

  if (result.rowCount === 0) {
    throw new Error(`User "${username}" not found`);
  }

  const user = result.rows[0];
  console.log(`Password updated for "${user.username}" (${user.role}).`);

  await pool.end();
}

main().catch(async (err) => {
  console.error(`Failed: ${err.message}`);
  await pool.end().catch(() => {});
  process.exit(1);
});
