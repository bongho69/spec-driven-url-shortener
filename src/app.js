const http = require('node:http');
const { generateUniqueCode } = require('./codegen');

const ALIAS_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const RESERVED_CODES = new Set(['api']);

function isValidTargetUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const INDEX_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>URL Shortener</title>
<style>
  body { font-family: sans-serif; max-width: 640px; margin: 2rem auto; padding: 0 1rem; }
  input, button { font-size: 1rem; padding: 0.4rem; }
  #url { width: 100%; box-sizing: border-box; }
  #result { margin-top: 1rem; display: none; }
  #error { color: #c00; margin-top: 1rem; display: none; }
</style>
</head>
<body>
<h1>URL Shortener</h1>
<form id="form">
  <p><input id="url" type="text" placeholder="https://example.com/very/long/url" required></p>
  <p>
    <input id="alias" type="text" placeholder="alias (optional)">
    <input id="ttl" type="number" min="1" placeholder="TTL seconds (optional)">
    <button type="submit">Shorten</button>
  </p>
</form>
<div id="result">
  <p>Short URL: <a id="short-url" href="#" target="_blank"></a></p>
  <p>Clicks: <span id="clicks">0</span> <button id="refresh" type="button">Refresh</button></p>
</div>
<p id="error"></p>
<script>
const form = document.getElementById('form');
const result = document.getElementById('result');
const errorEl = document.getElementById('error');
const shortUrlEl = document.getElementById('short-url');
const clicksEl = document.getElementById('clicks');
let currentCode = null;

async function refreshClicks() {
  if (!currentCode) return;
  const res = await fetch('/api/links/' + encodeURIComponent(currentCode));
  if (res.ok) {
    const data = await res.json();
    clicksEl.textContent = data.clicks;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorEl.style.display = 'none';
  const body = { url: document.getElementById('url').value };
  const alias = document.getElementById('alias').value.trim();
  const ttl = document.getElementById('ttl').value;
  if (alias) body.alias = alias;
  if (ttl) body.ttlSeconds = Number(ttl);
  const res = await fetch('/api/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    errorEl.textContent = 'Error: ' + (data.error || res.status);
    errorEl.style.display = 'block';
    result.style.display = 'none';
    return;
  }
  currentCode = data.code;
  shortUrlEl.href = data.shortUrl;
  shortUrlEl.textContent = data.shortUrl;
  result.style.display = 'block';
  refreshClicks();
});

document.getElementById('refresh').addEventListener('click', refreshClicks);
</script>
</body>
</html>
`;

function linkResponse(baseUrl, code, link) {
  return {
    code,
    shortUrl: `${baseUrl}/${code}`,
    url: link.url,
    clicks: link.clicks,
    createdAt: link.createdAt,
    expiresAt: link.expiresAt ?? null,
  };
}

async function handleCreateLink(req, res, store, baseUrl) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return sendJson(res, 400, { error: 'request body must be valid JSON' });
  }

  const { url: target, alias, ttlSeconds } = body ?? {};
  if (!isValidTargetUrl(target)) {
    return sendJson(res, 400, { error: 'url must be a valid http/https URL' });
  }

  const createdAt = new Date();
  let expiresAt = null;
  if (ttlSeconds !== undefined && ttlSeconds !== null) {
    if (typeof ttlSeconds !== 'number' || !Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      return sendJson(res, 400, { error: 'ttlSeconds must be a positive number' });
    }
    expiresAt = new Date(createdAt.getTime() + ttlSeconds * 1000).toISOString();
  }

  const isTaken = (code) => RESERVED_CODES.has(code) || store.has(code);
  let code;
  if (alias !== undefined && alias !== null && alias !== '') {
    if (typeof alias !== 'string' || !ALIAS_PATTERN.test(alias)) {
      return sendJson(res, 400, { error: 'alias must match ^[a-zA-Z0-9_-]{1,64}$' });
    }
    if (isTaken(alias)) {
      return sendJson(res, 409, { error: 'alias is already in use' });
    }
    code = alias;
  } else {
    code = generateUniqueCode(isTaken);
  }

  const link = { url: target, clicks: 0, createdAt: createdAt.toISOString(), expiresAt };
  store.create(code, link);
  return sendJson(res, 201, linkResponse(baseUrl, code, link));
}

function createApp({ store, baseUrl }) {
  return http.createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, baseUrl);

      if (pathname === '/api/links' || pathname.startsWith('/api/links/')) {
        if (pathname === '/api/links' && req.method === 'POST') {
          return await handleCreateLink(req, res, store, baseUrl);
        }
        const code = decodeURIComponent(pathname.slice('/api/links/'.length));
        if (req.method === 'GET' && code && !code.includes('/')) {
          const link = store.get(code);
          if (!link) return sendJson(res, 404, { error: 'link not found' });
          return sendJson(res, 200, linkResponse(baseUrl, code, link));
        }
        return sendJson(res, 404, { error: 'not found' });
      }

      if (pathname === '/' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(INDEX_HTML);
      }

      const code = decodeURIComponent(pathname.slice(1));
      if (req.method === 'GET' && code && !code.includes('/')) {
        const link = store.get(code);
        if (!link) return sendJson(res, 404, { error: 'link not found' });
        if (link.expiresAt && Date.now() > new Date(link.expiresAt).getTime()) {
          return sendJson(res, 410, { error: 'link has expired' });
        }
        store.incrementClicks(code);
        res.writeHead(302, { Location: link.url });
        return res.end();
      }

      return sendJson(res, 404, { error: 'not found' });
    } catch (err) {
      return sendJson(res, 500, { error: 'internal server error' });
    }
  });
}

module.exports = { createApp, ALIAS_PATTERN, RESERVED_CODES, isValidTargetUrl };
