const test = require('node:test');
const assert = require('node:assert/strict');

const baseUrl = process.env.BUCA_FRONTEND_BASE_URL;

test('frontend same-origin proxy serves local calendar API', async () => {
  assert.ok(baseUrl, 'BUCA_FRONTEND_BASE_URL is required');

  const response = await fetch(`${baseUrl}/api/holidays?year=2026`);
  assert.equal(response.status, 200);

  const payload = await response.json();
  assert.ok(Array.isArray(payload.data));
  assert.equal(payload.year, 2026);
});
