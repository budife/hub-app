import pool from './pool';

async function checkDatabaseHealth() {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch {
    return false;
  }
}

export { checkDatabaseHealth };
export default { checkDatabaseHealth };
