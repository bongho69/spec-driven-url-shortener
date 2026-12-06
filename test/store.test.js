const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LinkStore } = require('../src/store');

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkstore-'));
  return path.join(dir, 'links.json');
}

test('create and get a link', () => {
  const store = new LinkStore(tempFile());
  store.create('abc123', { url: 'https://example.com', clicks: 0, createdAt: new Date().toISOString(), expiresAt: null });
  const link = store.get('abc123');
  assert.equal(link.url, 'https://example.com');
  assert.equal(link.clicks, 0);
});

test('data persists across reload (atomic write-through)', () => {
  const file = tempFile();
  const store = new LinkStore(file);
  store.create('abc123', { url: 'https://example.com', clicks: 0, createdAt: '2026-01-01T00:00:00.000Z', expiresAt: null });
  store.incrementClicks('abc123');
  assert.equal(fs.existsSync(file), true);

  const reloaded = new LinkStore(file);
  const link = reloaded.get('abc123');
  assert.equal(link.url, 'https://example.com');
  assert.equal(link.clicks, 1);
});

test('starts empty when file does not exist', () => {
  const store = new LinkStore(tempFile());
  assert.equal(store.has('nope'), false);
  assert.equal(store.links.size, 0);
});
