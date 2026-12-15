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

test('admin: get pending approvals', async () => {
  const result = await request('/admin/approvals', { method: 'GET' });
  assert.equal(result.status, 200);
  assert.ok(Array.isArray(result.body.approvals));
});

test('admin: approve user (guard: skip if no pending)', async () => {
  const approvalsResult = await request('/admin/approvals', { method: 'GET' });
  if (!approvalsResult.body.approvals || approvalsResult.body.approvals.length === 0) {
    console.log('  (skip: no pending approvals to test)');
    return;
  }

  const approval = approvalsResult.body.approvals[0];
  const result = await request(`/admin/approvals/${approval.id}/approve`, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.status, 'approved');
});

test('admin: reject user (guard: skip if no pending)', async () => {
  const approvalsResult = await request('/admin/approvals', { method: 'GET' });
  if (!approvalsResult.body.approvals || approvalsResult.body.approvals.length === 0) {
    console.log('  (skip: no pending approvals to test)');
    return;
  }

  const approval = approvalsResult.body.approvals[0];
  const result = await request(`/admin/approvals/${approval.id}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: 'Test rejection' }),
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.status, 'rejected');
  assert.equal(result.body.reason, 'Test rejection');
});

test('oauth: start flow returns auth URL', async () => {
  const result = await request('/oauth/google', { method: 'GET' });
  // 503 expected if not configured; 200 if configured
  if (result.status === 200) {
    assert.ok(result.body.authUrl);
    assert.match(result.body.authUrl, /accounts\.google\.com/);
  } else if (result.status === 503) {
    assert.equal(result.body.error.message, 'Google OAuth not configured');
  } else {
    assert.fail(`Unexpected status: ${result.status}`);
  }
});
