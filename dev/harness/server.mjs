/**
 * Local harness server.
 *
 * Serves the built content script and background worker on a normal web page
 * together with a small `chrome` API stub, so the real extension code can be
 * exercised in a browser without installing the extension. The Google endpoint
 * is mocked by the harness page's fetch wrapper.
 *
 * Usage: node dev/harness/server.mjs   (after `npm run build`)
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..', '..');
const distDir = join(root, 'dist');
const harnessDir = here;
const port = Number(process.env.PORT || 5178);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const DICTIONARY = new Map(
  Object.entries({
    implemented: 'پیاده‌سازی کرد',
    company: 'شرکت',
    system: 'سیستم',
    results: 'نتایج',
    reading: 'خواندن',
    book: 'کتاب',
    language: 'زبان',
    fascinating: 'شگفت‌انگیز',
    'natural language': 'زبان طبیعی',
    'read a book': 'کتاب بخوانید',
    'the company implemented a new system': 'شرکت یک سیستم جدید را پیاده‌سازی کرد',
  }).map(([key, value]) => [key.toLowerCase(), value]),
);

let requestCount = 0;

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);

    if (url.pathname === '/mock/translate') {
      await handleMockTranslation(url, response);
      return;
    }

    if (url.pathname === '/mock/stats') {
      sendJson(response, 200, { requests: requestCount });
      return;
    }

    if (url.pathname === '/mock/reset') {
      requestCount = 0;
      sendJson(response, 200, { ok: true });
      return;
    }

    if (url.pathname === '/popup.html' || url.pathname === '/options.html') {
      const html = await readFile(join(distDir, url.pathname.slice(1)), 'utf8');
      const injected = html.replace(
        '<script type="module"',
        '<script src="/chrome-stub.js"></script>\n    <script type="module"',
      );
      send(response, 200, injected, 'text/html; charset=utf-8');
      return;
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      sendFile(response, join(harnessDir, 'index.html'));
      return;
    }

    if (url.pathname === '/harness.js' || url.pathname === '/chrome-stub.js') {
      sendFile(response, join(harnessDir, url.pathname.slice(1)));
      return;
    }

    // dist assets: content.js, background.js, assets/*, icons/*
    const distPath = normalize(join(distDir, url.pathname));
    if (distPath.startsWith(distDir)) {
      sendFile(response, distPath);
      return;
    }

    send(response, 404, 'Not found', 'text/plain; charset=utf-8');
  } catch (error) {
    console.error('[harness] request failed', error);
    if (!response.headersSent) send(response, 500, 'Server error', 'text/plain; charset=utf-8');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[harness] http://127.0.0.1:${port}/`);
});

async function handleMockTranslation(url, response) {
  requestCount += 1;
  const query = url.searchParams.get('q') ?? '';
  const target = url.searchParams.get('tl') ?? 'fa';
  const mode = url.searchParams.get('mode') ?? 'ok';

  if (mode === 'slow') {
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  if (mode === 'error') {
    sendJson(response, 500, { error: 'mock failure' });
    return;
  }
  if (mode === 'ratelimit') {
    sendJson(response, 429, { error: 'rate limited' });
    return;
  }
  if (mode === 'bad') {
    sendJson(response, 200, { unexpected: true });
    return;
  }

  const translated = translateMock(query, target);
  const payload = [[[translated, query, null, null, 10]], null, 'en'];
  sendJson(response, 200, payload);
}

function translateMock(text, target) {
  const key = text.trim().toLowerCase();
  const known = DICTIONARY.get(key);
  if (known && target === 'fa') return known;
  if (target === 'en') return text;
  if (target === 'de') return `[DE] ${text}`;
  if (target === 'ar') return `[AR] ${text}`;
  return `[${target.toUpperCase()}] ${text}`;
}

function sendJson(response, status, data) {
  send(response, status, JSON.stringify(data), 'application/json; charset=utf-8');
}

function send(response, status, body, contentType) {
  if (response.writableEnded) return;
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  response.end(body);
}

async function sendFile(response, path) {
  try {
    const data = await readFile(path);
    response.writeHead(200, {
      'Content-Type': MIME[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(data);
  } catch {
    send(response, 404, 'Not found', 'text/plain; charset=utf-8');
  }
}
