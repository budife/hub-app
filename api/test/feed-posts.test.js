const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.HUB_TEST_BASE_URL || 'http://localhost:3001/api';
const ADMIN_USER = { username: 'budd', password: process.env.API_TEST_ADMIN_PASSWORD || 'dev-not-a-real-secret' };

let adminToken = '';

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'content-type': 'application/json',
    ...(adminToken ? { authorization: `Bearer ${adminToken}` } : {}),
    ...options.headers,
  };
  const response = await fetch(url, { ...options, headers });
  const contentType = response.headers.get('content-type');
  const body = contentType?.includes('json') ? await response.json() : await response.text();
  return { status: response.status, body };
}

test('setup: admin login', async () => {
  const result = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(ADMIN_USER),
  });
  assert.equal(result.status, 200);
  assert.ok(result.body.accessToken);
  adminToken = result.body.accessToken;
});

test('feed: create post', async () => {
  const result = await request('/feed', {
    method: 'POST',
    body: JSON.stringify({
      content: 'Test post for integration',
      placeMention: null,
      trackToCalendar: false,
    }),
  });
  assert.equal(result.status, 201);
  assert.ok(result.body.id);
  assert.equal(result.body.content, 'Test post for integration');
});

test('feed: list posts', async () => {
  const result = await request('/feed?limit=10&offset=0', { method: 'GET' });
  assert.equal(result.status, 200);
  assert.ok(Array.isArray(result.body.posts));
  assert.ok(result.body.pagination);
});

test('feed: react to post', async () => {
  // Create post first
  const createResult = await request('/feed', {
    method: 'POST',
    body: JSON.stringify({ content: 'React test post', placeMention: null, trackToCalendar: false }),
  });
  const postId = createResult.body.id;

  // React with emoji
  const reactResult = await request(`/feed/${postId}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ emoji: '👍' }),
  });
  assert.equal(reactResult.status, 201);
  assert.equal(reactResult.body.emoji, '👍');
});

test('feed: unreact from post', async () => {
  // Create and react
  const createResult = await request('/feed', {
    method: 'POST',
    body: JSON.stringify({ content: 'Unreact test post', placeMention: null, trackToCalendar: false }),
  });
  const postId = createResult.body.id;

  await request(`/feed/${postId}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ emoji: '❤️' }),
  });

  // Unreact
  const unreactResult = await request(`/feed/${postId}/reactions/%E2%9D%A4%EF%B8%8F`, {
    method: 'DELETE',
  });
  assert.equal(unreactResult.status, 200);
});

test('feed: delete post', async () => {
  const createResult = await request('/feed', {
    method: 'POST',
    body: JSON.stringify({ content: 'Delete test post', placeMention: null, trackToCalendar: false }),
  });
  const postId = createResult.body.id;

  const deleteResult = await request(`/feed/${postId}`, { method: 'DELETE' });
  assert.equal(deleteResult.status, 200);

  // Verify deleted
  const getResult = await request(`/feed/${postId}`, { method: 'GET' });
  assert.equal(getResult.status, 404);
});
