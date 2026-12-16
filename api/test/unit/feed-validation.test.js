const test = require('node:test');
const assert = require('node:assert/strict');

const { validateContent, validatePhotos } = require('../../dist/services/feed-posts.service.js');

function throwsWithStatus(fn, status = 400) {
  try {
    fn();
  } catch (err) {
    assert.equal(err.statusCode, status, `expected ${status}, got ${err.statusCode}`);
    return err.message;
  }
  throw new Error('expected function to throw');
}

test('validateContent accepts ordinary text', () => {
  validateContent('hello world');
  validateContent('a'.repeat(500)); // boundary: exactly at limit
  validateContent('text with @mention and <3 hearts is fine'); // '<3' has no '>' so not a tag
});

test('validateContent rejects empty, missing, and oversized content', () => {
  assert.equal(throwsWithStatus(() => validateContent('')), 'Content required');
  assert.equal(throwsWithStatus(() => validateContent(undefined)), 'Content required');
  assert.equal(throwsWithStatus(() => validateContent('a'.repeat(501))), 'Content must be 1-500 characters');
});

test('validateContent rejects HTML', () => {
  assert.equal(throwsWithStatus(() => validateContent('<b>bold</b>')), 'HTML not allowed');
});

test('validatePhotos accepts arrays (no item-level check)', () => {
  validatePhotos([]);
  validatePhotos(['data:image/png;base64,abc']);
  validatePhotos([12345]); // currently no item validation
  assert.equal(throwsWithStatus(() => validatePhotos('not-an-array')), 'Photos must be array');
});
