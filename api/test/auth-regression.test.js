const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BUCA_TEST_BASE_URL || 'https://api.buca-dev.budd.my.id/api';

async function post(path, body) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('admin login returns tokens and user profile', async () => {
  const result = await post('/auth/login', {
    username: 'budd',
    password: process.env.API_TEST_ADMIN_PASSWORD || 'dev-not-a-real-secret',
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.user.username, 'budd');
  assert.equal(result.body.user.role, 'admin');
  assert.match(result.body.accessToken, /^ey/);
  assert.match(result.body.refreshToken, /^ey/);
});
