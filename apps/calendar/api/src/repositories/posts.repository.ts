import pool from '../db/pool';

const PUBLIC_COLUMNS = `
  id, user_id, date_key, title, content, loved_by,
  visibility, rating, review, pinned, deleted_at, deleted_by,
  created_at, updated_at, edited_by, edited_at
`;

const VALID_VISIBILITY = ['public', 'members'];

function assertValidVisibility(value) {
  if (value !== undefined && !VALID_VISIBILITY.includes(value)) {
    const err = new Error('visibility must be "public" or "members"');
    (err as any).statusCode = 400;
    throw err;
  }
}

// --- Public read: only visibility = 'public' ---

async function findAllPublic({ date, limit, offset }) {
  let query = `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE deleted_at IS NULL AND visibility = 'public'`;
  const params = [];
  let paramIndex = 1;

  if (date) {
    query += ` AND date_key = $${paramIndex}`;
    params.push(date);
    paramIndex++;
  }

  const countQuery = query.replace(`SELECT ${PUBLIC_COLUMNS}`, 'SELECT COUNT(*)');
  const countResult = await pool.query(countQuery, params);
  const count = parseInt(countResult.rows[0].count, 10);

  query += ' ORDER BY date_key DESC, created_at DESC';
  query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit || 50, offset || 0);

  const result = await pool.query(query, params);

  return { rows: result.rows, count };
}

async function findPublicById(id) {
  const result = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE id = $1 AND deleted_at IS NULL AND visibility = 'public'`,
    [id]
  );
  return result.rows[0] || null;
}

// --- Member read: visibility IN ('public', 'members') ---

async function findAllForMember({ date, limit, offset }) {
  let query = `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE deleted_at IS NULL AND visibility IN ('public', 'members')`;
  const params = [];
  let paramIndex = 1;

  if (date) {
    query += ` AND date_key = $${paramIndex}`;
    params.push(date);
    paramIndex++;
  }

  const countQuery = query.replace(`SELECT ${PUBLIC_COLUMNS}`, 'SELECT COUNT(*)');
  const countResult = await pool.query(countQuery, params);
  const count = parseInt(countResult.rows[0].count, 10);

  query += ' ORDER BY date_key DESC, created_at DESC';
  query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit || 50, offset || 0);

  const result = await pool.query(query, params);

  return { rows: result.rows, count };
}

async function findVisibleById(id, isAuthenticated) {
  const visibilityFilter = isAuthenticated
    ? `visibility IN ('public', 'members')`
    : `visibility = 'public'`;

  const result = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE id = $1 AND deleted_at IS NULL AND ${visibilityFilter}`,
    [id]
  );
  return result.rows[0] || null;
}

// --- Owner read: user's own posts (including members-only) ---

async function findAllByUser(userId, { date, limit, offset }) {
  let query = `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE user_id = $1 AND deleted_at IS NULL`;
  const params = [userId];
  let paramIndex = 2;

  if (date) {
    query += ` AND date_key = $${paramIndex}`;
    params.push(date);
    paramIndex++;
  }

  const countQuery = query.replace(`SELECT ${PUBLIC_COLUMNS}`, 'SELECT COUNT(*)');
  const countResult = await pool.query(countQuery, params);
  const count = parseInt(countResult.rows[0].count, 10);

  query += ' ORDER BY date_key DESC, created_at DESC';
  query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit || 50, offset || 0);

  const result = await pool.query(query, params);

  return { rows: result.rows, count };
}

async function findById(id) {
  const result = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM moments WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  return result.rows[0] || null;
}

// --- Create ---

async function create(userId, { dateKey, title, content, lovedBy, visibility }) {
  assertValidVisibility(visibility);

  const result = await pool.query(
    `INSERT INTO moments (user_id, date_key, title, content, loved_by, visibility)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${PUBLIC_COLUMNS}`,
    [userId, dateKey, title, content, lovedBy || null, visibility || 'public']
  );
  return result.rows[0];
}

// --- Update (owner only) ---

async function update(id, userId, { title, content, lovedBy, pinned, visibility }) {
  assertValidVisibility(visibility);

  const sets = [];
  const params = [];
  let paramIndex = 1;

  if (title !== undefined) {
    sets.push(`title = $${paramIndex}`);
    params.push(title);
    paramIndex++;
  }
  if (content !== undefined) {
    sets.push(`content = $${paramIndex}`);
    params.push(content);
    paramIndex++;
  }
  if (lovedBy !== undefined) {
    sets.push(`loved_by = $${paramIndex}`);
    params.push(lovedBy);
    paramIndex++;
  }
  if (pinned !== undefined) {
    sets.push(`pinned = $${paramIndex}`);
    params.push(pinned);
    paramIndex++;
  }
  if (visibility !== undefined) {
    sets.push(`visibility = $${paramIndex}`);
    params.push(visibility);
    paramIndex++;
  }

  if (sets.length === 0) {
    return findById(id);
  }

  sets.push(`updated_at = NOW()`);
  sets.push(`edited_at = NOW()`);
  sets.push(`edited_by = $${paramIndex}`);
  params.push(userId);
  paramIndex++;

  params.push(id);
  params.push(userId);

  const result = await pool.query(
    `UPDATE moments SET ${sets.join(', ')} WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1} AND deleted_at IS NULL
     RETURNING ${PUBLIC_COLUMNS}`,
    params
  );
  return result.rows[0] || null;
}

// --- Update any post (admin only, no user_id constraint) ---

async function updateAny(id, editorUserId, { title, content, lovedBy, pinned, visibility }) {
  assertValidVisibility(visibility);

  const sets = [];
  const params = [];
  let paramIndex = 1;

  if (title !== undefined) {
    sets.push(`title = $${paramIndex}`);
    params.push(title);
    paramIndex++;
  }
  if (content !== undefined) {
    sets.push(`content = $${paramIndex}`);
    params.push(content);
    paramIndex++;
  }
  if (lovedBy !== undefined) {
    sets.push(`loved_by = $${paramIndex}`);
    params.push(lovedBy);
    paramIndex++;
  }
  if (pinned !== undefined) {
    sets.push(`pinned = $${paramIndex}`);
    params.push(pinned);
    paramIndex++;
  }
  if (visibility !== undefined) {
    sets.push(`visibility = $${paramIndex}`);
    params.push(visibility);
    paramIndex++;
  }

  if (sets.length === 0) {
    return findById(id);
  }

  sets.push(`updated_at = NOW()`);
  sets.push(`edited_at = NOW()`);
  sets.push(`edited_by = $${paramIndex}`);
  params.push(editorUserId);
  paramIndex++;

  params.push(id);

  const result = await pool.query(
    `UPDATE moments SET ${sets.join(', ')} WHERE id = $${paramIndex} AND deleted_at IS NULL
     RETURNING ${PUBLIC_COLUMNS}`,
    params
  );
  return result.rows[0] || null;
}

// --- Delete ---

async function softDelete(id, userId) {
  const result = await pool.query(
    `UPDATE moments SET deleted_at = NOW(), deleted_by = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
     RETURNING ${PUBLIC_COLUMNS}`,
    [userId, id, userId]
  );
  return result.rows[0] || null;
}

export { findAllPublic, findPublicById, findAllForMember, findVisibleById, findAllByUser, findById, create, update, updateAny, softDelete };
export default { findAllPublic, findPublicById, findAllForMember, findVisibleById, findAllByUser, findById, create, update, updateAny, softDelete };
