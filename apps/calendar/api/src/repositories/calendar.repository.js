const pool = require('../db/pool');

async function findHolidaysByYear(year) {
  const result = await pool.query(
    `SELECT id, date, name, type, year, created_at
     FROM holidays
     WHERE year = $1
     ORDER BY date ASC`,
    [year]
  );
  return result.rows;
}

async function upsertHoliday({ date, name, type, year }) {
  const result = await pool.query(
    `INSERT INTO holidays (date, name, type, year)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (date) DO UPDATE SET
       name = EXCLUDED.name,
       type = EXCLUDED.type,
       year = EXCLUDED.year
     RETURNING id, date, name, type, year, created_at`,
    [date, name, type, year]
  );
  return result.rows[0];
}

async function deleteHoliday(id) {
  const result = await pool.query(
    'DELETE FROM holidays WHERE id = $1 RETURNING id',
    [id]
  );
  return result.rows[0] || null;
}

async function findSpecialDaysByUser(userId, year) {
  const result = await pool.query(
    `SELECT id, user_id, name, type, date, year, month, day,
            repeat_yearly, icon, color, created_at
     FROM special_days
     WHERE user_id = $1
       AND (year = $2 OR repeat_yearly = true)
     ORDER BY date ASC, created_at ASC`,
    [userId, year]
  );
  return result.rows;
}

async function createSpecialDay(userId, values) {
  const result = await pool.query(
    `INSERT INTO special_days
       (user_id, name, type, date, year, month, day, repeat_yearly, icon, color)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, user_id, name, type, date, year, month, day,
               repeat_yearly, icon, color, created_at`,
    [
      userId,
      values.name,
      values.type,
      values.date,
      values.year,
      values.month,
      values.day,
      values.repeatYearly,
      values.icon || null,
      values.color || null,
    ]
  );
  return result.rows[0];
}

async function deleteSpecialDay(id, userId) {
  const result = await pool.query(
    `DELETE FROM special_days
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, userId]
  );
  return result.rows[0] || null;
}

module.exports = {
  findHolidaysByYear,
  upsertHoliday,
  deleteHoliday,
  findSpecialDaysByUser,
  createSpecialDay,
  deleteSpecialDay,
};
