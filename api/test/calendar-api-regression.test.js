const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BUCA_TEST_BASE_URL || 'http://127.0.0.1:3001/api';

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, options);
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

test('holidays endpoint returns year data without Supabase', async () => {
  const { response, body } = await request('/holidays?year=2026');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body.data));
});

test('special days endpoint requires local API authentication', async () => {
  const { response, body } = await request('/special-days?year=2026');
  assert.equal(response.status, 401);
  assert.equal(body.error.code, 'UNAUTHORIZED');
});
