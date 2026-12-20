const test = require('node:test');
const assert = require('node:assert/strict');

const { RateLimiter, RATE_RULES } = require('../../dist/middleware/rate-limit.js');
const { extractMentions } = require('../../dist/services/notifications.service.js');

// The rate limiter reads headers off a Hono Context. Build a minimal fake
// that only exposes what clientIp() touches.
function ctxWith(headers) {
  return { req: { header: (name) => headers[name.toLowerCase()] }, get: () => null };
}

test('clientIp takes the LAST X-Forwarded-For entry, never the first', () => {
  const limiter = new RateLimiter();
  // NPM appends $remote_addr: "client-supplied, real-proxy-ip"
  assert.equal(limiter.clientIp(ctxWith({ 'x-forwarded-for': '1.2.3.4, 10.0.0.5' })), '10.0.0.5');
  // Single entry, no proxy
  assert.equal(limiter.clientIp(ctxWith({ 'x-forwarded-for': '203.0.113.9' })), '203.0.113.9');
  // Whitespace/tabs in the chain are trimmed
  assert.equal(limiter.clientIp(ctxWith({ 'x-forwarded-for': ' 1.1.1.1 ,  10.9.9.9 ' })), '10.9.9.9');
  // No XFF → real IP header, then a fallback (not undefined)
  assert.equal(limiter.clientIp(ctxWith({ 'x-real-ip': '10.1.2.3' })), '10.1.2.3');
  assert.equal(limiter.clientIp(ctxWith({})), 'unknown');
});

test('spoofing X-Forwarded-For does not create a new bucket', async () => {
  const limiter = new RateLimiter();
  const realIp = '10.0.0.5';

  // Drive the actual handler through the real rule table.
  const responses = [];
  const fakeContext = (ipHeader) => ({
    req: {
      path: '/api/auth/login',
      method: 'POST',
      header: (name) => (name === 'x-forwarded-for' ? ipHeader : undefined),
    },
    get: () => null,
    header: () => {},
    json: (body, status) => ({ status, body }),
  });

  const rule = RATE_RULES['POST /login'];
  assert.ok(rule, 'login must be in RATE_RULES');
  assert.equal(rule.max, 30);

  // rule.max + 1 requests all from the real IP, each with a spoofed first entry
  for (let i = 0; i <= rule.max; i++) {
    responses.push(await limiter.handle(fakeContext(`9.9.9.${i % 250}, ${realIp}`), async () => {}));
  }
  const blocked = responses.filter((r) => r && r.status === 429);
  assert.equal(blocked.length, 1, `expected exactly one 429 after ${rule.max} requests, got ${blocked.length}`);

  // A spoofed header that changes the last entry SHOULD change the bucket —
  // that is the server-side IP, not attacker-controlled.
  const res2 = await limiter.handle(fakeContext('9.9.9.99, 10.0.0.99'), async () => {});
  assert.ok(!res2 || res2.status !== 429, 'a different real proxy IP is a different client');
});

test('geo search has a separate, larger quota for signed-in users', async () => {
  const limiter = new RateLimiter();
  const rule = RATE_RULES['GET /geo/search'];
  assert.ok(rule, 'geo search must be in RATE_RULES');
  assert.equal(rule.max, 30);
  assert.equal(rule.userMax, 120);

  const fakeContext = (user, ip = '10.0.0.5') => ({
    req: {
      path: '/api/geo/search',
      method: 'GET',
      header: (name) => (name === 'x-forwarded-for' ? ip : undefined),
    },
    get: (name) => (name === 'user' ? user : null),
    header: () => {},
    json: (body, status) => ({ status, body }),
  });

  const userA = fakeContext({ sub: 'user-a' });
  const responses = [];
  for (let i = 0; i <= rule.userMax; i++) {
    responses.push(await limiter.handle(userA, async () => {}));
  }
  assert.equal(responses.filter((r) => r && r.status === 429).length, 1);

  const userB = fakeContext({ sub: 'user-b' });
  for (let i = 0; i < 40; i++) {
    const res = await limiter.handle(userB, async () => {});
    assert.ok(!res || res.status !== 429, 'another user must have its own bucket');
  }

  const anonymous = fakeContext(null, '10.0.0.99');
  const anonResponses = [];
  for (let i = 0; i <= rule.max; i++) {
    anonResponses.push(await limiter.handle(anonymous, async () => {}));
  }
  assert.equal(anonResponses.filter((r) => r && r.status === 429).length, 1);
});

test('non-limited endpoints pass through without touching buckets', async () => {
  const limiter = new RateLimiter();
  const fake = {
    req: { path: '/api/me', method: 'GET', header: () => undefined },
    get: () => null,
    header: () => {},
  };
  let called = false;
  const res = await limiter.handle(fake, async () => {
    called = true;
  });
  assert.equal(called, true);
  assert.equal(res, undefined);
});

test('oauth isConfigured rejects placeholder credentials', () => {
  // config is a module-level singleton built from process.env at import time,
  // so re-require a fresh copy per case by busting the cache.
  const reload = (env) => {
    for (const k of Object.keys(require.cache)) {
      if (k.includes('dist/config/env.js') || k.includes('dist/services/oauth.service.js')) delete require.cache[k];
    }
    Object.assign(process.env, env);
    return require('../../dist/services/oauth.service.js').isConfigured();
  };

  const unset = { GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', GOOGLE_CALLBACK_URL: '' };
  const real = {
    GOOGLE_CLIENT_ID: 'real-client-id',
    GOOGLE_CLIENT_SECRET: 'real-client-secret',
    GOOGLE_CALLBACK_URL: 'https://hub.budd.my.id/api/oauth/callback',
  };
  const placeholders = {
    GOOGLE_CLIENT_ID: '***',
    GOOGLE_CLIENT_SECRET: '***',
    GOOGLE_CALLBACK_URL: '***',
  };
  const angleBrackets = {
    GOOGLE_CLIENT_ID: '<your-client-id>',
    GOOGLE_CLIENT_SECRET: '***',
    GOOGLE_CALLBACK_URL: real.GOOGLE_CALLBACK_URL,
  };

  assert.equal(reload(unset), false, 'empty credentials must be unconfigured');
  assert.equal(reload(placeholders), false, '*** placeholders must be unconfigured');
  assert.equal(reload(angleBrackets), false, 'angle-bracket placeholders must be unconfigured');
  assert.equal(reload({ ...real, GOOGLE_CLIENT_ID: 'changeme' }), false, 'changeme placeholder must be unconfigured');
  assert.equal(reload(real), true, 'real credentials must be configured');
});

test('extractMentions lowercases, de-duplicates, and drops short/illegal tags', () => {
  assert.deepEqual(extractMentions('Hi @Budi and @budi and @budi_2'), ['budi', 'budi_2']);
  assert.deepEqual(extractMentions('plain text, no mentions'), []);
  // 1-2 char handles are not valid usernames (min 3)
  assert.deepEqual(extractMentions('@ab and @abc'), ['abc']);
  // A trailing period/punctuation must not be captured as part of the handle
  assert.deepEqual(extractMentions('@budi. Next'), ['budi']);
});
