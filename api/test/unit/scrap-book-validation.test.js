const test = require('node:test');
const assert = require('node:assert/strict');

const { validatePages } = require('../../dist/repositories/scrap-book.repository.js');
const { normalizePages } = require('../../dist/db/schema/scrap-books.js');

const photo = (id, size = 10) => ({
  id,
  kind: 'photo',
  cutout: 'none',
  src: `data:image/jpeg;base64,${'a'.repeat(size)}`,
  caption: 'caption',
  x: 10,
  y: 20,
  rot: 0,
  scale: 1,
});

const sticker = (id, emoji = '🌴') => ({ id, kind: 'sticker', emoji, x: 5, y: 6, rot: 0, scale: 1 });

test('accepts new items shape', () => {
  const pages = [{ id: 'p1', label: 'Halaman 1', items: [photo('i1'), sticker('i2')] }];
  assert.equal(validatePages(pages), null);
});

test('accepts legacy stamps shape', () => {
  const pages = [{ id: 'p1', stamps: [{ label: 'BALI', color: '#b45309', img: null }] }];
  assert.equal(validatePages(pages), null);
});

test('accepts empty items array', () => {
  const pages = [{ id: 'p1', label: 'Halaman 1', items: [] }];
  assert.equal(validatePages(pages), null);
});

test('rejects unknown item kind', () => {
  const pages = [{ id: 'p1', items: [{ id: 'i1', kind: 'video', x: 0, y: 0 }] }];
  assert.match(validatePages(pages), /Item kind/);
});

test('rejects missing src for photo', () => {
  const pages = [{ id: 'p1', items: [{ id: 'i1', kind: 'photo', x: 0, y: 0 }] }];
  assert.match(validatePages(pages), /data URL/);
});

test('rejects oversized photo', () => {
  const pages = [{ id: 'p1', items: [photo('i1', 4 * 1024 * 1024 + 10)] }];
  assert.match(validatePages(pages), /too large/);
});

test('rejects invalid cutout', () => {
  const pages = [{ id: 'p1', items: [{ id: 'i1', kind: 'sticker', emoji: '☕', cutout: 'melon', x: 0, y: 0 }] }];
  assert.match(validatePages(pages), /invalid cutout/);
});

test('rejects more than 120 items', () => {
  const pages = [{ id: 'p1', items: Array.from({ length: 121 }, (_, i) => sticker(`i${i}`)) }];
  assert.match(validatePages(pages), /at most 120 items/);
});

test('rejects page with neither items nor stamps', () => {
  const pages = [{ id: 'p1' }];
  assert.match(validatePages(pages), /needs items or stamps/);
});

test('normalizePages converts legacy stamps with image to photo items', () => {
  const pages = [
    {
      id: 'p1',
      stamps: [
        { label: 'BALI', color: '#b45309', img: 'data:image/jpeg;base64,abc' },
        { label: 'LAMPUNG', color: '#b45309', img: null },
      ],
    },
  ];
  const normalized = normalizePages(pages);
  assert.equal(normalized[0].label, '');
  assert.equal(normalized[0].items.length, 2);
  assert.equal(normalized[0].items[0].kind, 'photo');
  assert.equal(normalized[0].items[1].kind, 'sticker');
  assert.equal(normalized[0].items[1].emoji, 'LAMPUNG');
});