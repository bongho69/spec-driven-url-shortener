const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LinkStore } = require('../src/store');
const { createApp } = require('../src/app');

async function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shortener-'));
  const store = new LinkStore(path.join(dir, 'links.json'));
  const server = createApp({ store, baseUrl: 'http://127.0.0.1' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, store, base };
}

function post(base, body) {
  return fetch(`${base}/api/links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// --- skeleton ---

test('GET / serves the web UI', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<form/i);
});

// --- POST /api/links ---

test('rejects non-http(s) schemes with 400', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'not a url']) {
    const res = await post(base, { url });
    assert.equal(res.status, 400, url);
  }
});

test('creates a link with a unique base62 code', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const res = await post(base, { url: 'https://example.com/' });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.match(data.code, /^[a-zA-Z0-9]{7}$/);
  assert.equal(data.url, 'https://example.com/');
  assert.ok(data.shortUrl.endsWith(`/${data.code}`));
});

test('creates a link with a custom alias', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const res = await post(base, { url: 'https://example.com/', alias: 'my-link' });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).code, 'my-link');
});

test('rejects invalid alias with 400, duplicate/reserved alias with 409', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());

  assert.equal((await post(base, { url: 'https://a.com/', alias: 'bad alias!' })).status, 400);
  assert.equal((await post(base, { url: 'https://a.com/', alias: 'x'.repeat(65) })).status, 400);
  assert.equal((await post(base, { url: 'https://a.com/', alias: 'api' })).status, 409);

  await post(base, { url: 'https://a.com/', alias: 'taken' });
  assert.equal((await post(base, { url: 'https://b.com/', alias: 'taken' })).status, 409);
});

test('stores expiresAt when ttlSeconds is given; permanent link otherwise', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());

  const withTtl = await (await post(base, { url: 'https://a.com/', ttlSeconds: 3600 })).json();
  assert.ok(withTtl.expiresAt);
  assert.ok(new Date(withTtl.expiresAt) > new Date());

  const noTtl = await (await post(base, { url: 'https://b.com/' })).json();
  assert.equal(noTtl.expiresAt, null);

  assert.equal((await post(base, { url: 'https://c.com/', ttlSeconds: -5 })).status, 400);
});

test('resubmitting the same URL issues a new code', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const first = await (await post(base, { url: 'https://dup.com/' })).json();
  const second = await (await post(base, { url: 'https://dup.com/' })).json();
  assert.notEqual(first.code, second.code);
});

// --- GET /:code redirect ---

test('redirects registered code with 302 and Location header', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const { code } = await (await post(base, { url: 'https://example.com/' })).json();

  const res = await fetch(`${base}/${code}`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://example.com/');
});

test('returns 404 for unknown code and 410 for expired code', async (t) => {
  const { server, store, base } = await startServer();
  t.after(() => server.close());

  assert.equal((await fetch(`${base}/missing`, { redirect: 'manual' })).status, 404);

  store.create('old-link', {
    url: 'https://example.com/',
    clicks: 0,
    createdAt: '2020-01-01T00:00:00.000Z',
    expiresAt: '2020-01-02T00:00:00.000Z',
  });
  assert.equal((await fetch(`${base}/old-link`, { redirect: 'manual' })).status, 410);
});

test('increments clicks only on successful redirects', async (t) => {
  const { server, store, base } = await startServer();
  t.after(() => server.close());
  const { code } = await (await post(base, { url: 'https://example.com/' })).json();
  store.create('expired', {
    url: 'https://example.com/',
    clicks: 0,
    createdAt: '2020-01-01T00:00:00.000Z',
    expiresAt: '2020-01-02T00:00:00.000Z',
  });

  await fetch(`${base}/${code}`, { redirect: 'manual' });
  await fetch(`${base}/${code}`, { redirect: 'manual' });
  await fetch(`${base}/missing`, { redirect: 'manual' });
  await fetch(`${base}/expired`, { redirect: 'manual' });

  assert.equal(store.get(code).clicks, 2);
  assert.equal(store.get('expired').clicks, 0);
});

test('/api prefix is routed before /:code redirect', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const res = await fetch(`${base}/api/links/whatever`, { redirect: 'manual' });
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('location'), null);
});

// --- GET /api/links/:code stats ---

test('returns link stats as JSON and 404 for unknown code', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const { code } = await (await post(base, { url: 'https://example.com/', ttlSeconds: 60 })).json();

  const res = await fetch(`${base}/api/links/${code}`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.url, 'https://example.com/');
  assert.equal(data.clicks, 0);
  assert.ok(data.createdAt);
  assert.ok(data.expiresAt);

  assert.equal((await fetch(`${base}/api/links/nope`)).status, 404);
});

test('stats reflect accumulated clicks', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());
  const { code } = await (await post(base, { url: 'https://example.com/' })).json();
  for (let i = 0; i < 3; i++) await fetch(`${base}/${code}`, { redirect: 'manual' });
  const data = await (await fetch(`${base}/api/links/${code}`)).json();
  assert.equal(data.clicks, 3);
});
