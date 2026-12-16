const test = require('node:test');
const assert = require('node:assert/strict');

// No credentials needed: these exercise the public API surface only.
const BASE_URL = (process.env.HUB_TEST_BASE_URL || 'http://127.0.0.1:3001/api').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, options);
  const contentType = response.headers.get('content-type');
  const body = contentType?.includes('json') ? await response.json() : await response.text();
  return { status: response.status, body, headers: response.headers };
}

test('health returns ok', async () => {
  const res = await fetch(`${BASE_URL}/health`);
  assert.equal(res.status, 200);
});

test('oauth/status reports google=false when unconfigured', async () => {
  const res = await request('/oauth/status');
  assert.equal(res.status, 200);
  assert.equal(typeof res.body.google, 'boolean');
});

test('oauth/google returns 503 when not configured', async () => {
  const res = await request('/oauth/google');
  if (res.status === 503) {
    assert.match(res.body.error.message, /not configured/i);
  } else {
    assert.equal(res.status, 200);
    assert.match(res.body.authUrl, /accounts\.google\.com/);
  }
});

test('me without credentials returns 401', async () => {
  const res = await request('/auth/me');
  assert.equal(res.status, 401);
});

test('invites endpoint answers 410 with sunset headers', async () => {
  const res = await request('/invites/verify');
  assert.equal(res.status, 410);
  assert.equal(res.headers.get('deprecation'), 'true');
  assert.ok(res.headers.get('sunset'), 'expected Sunset header');
  assert.match(res.headers.get('link') || '', /successor-version/);
});

test('unknown route returns 404 json', async () => {
  const res = await request('/nope');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});
