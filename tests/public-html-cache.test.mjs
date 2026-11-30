import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest } from '../functions/_middleware.js';

test('the production HTML cache serves anonymous page hits and skips private or unsupported traffic', async t => {
  const entries = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const edge = {
    async match(key) { return entries.get(key.url)?.clone(); },
    async put(key, response) {
      assert.equal(response.headers.get('Cache-Control'), 'public, max-age=60');
      entries.set(key.url, response);
    },
  };
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: edge } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'caches', previous);
    else delete globalThis.caches;
  });

  const marker = 'X-Welltroy-HTML-Cache';
  let upstreamRequests = 0;
  const get = async (route, requestInit, responseInit) => {
    const writes = [];
    const response = await onRequest({
      request: new Request(new URL(route, 'https://welltroy.com'), requestInit),
      next() {
        upstreamRequests++;
        return new Response('<h1>Packaging</h1>', responseInit ?? { headers: { 'Content-Type': 'text/html' } });
      },
      waitUntil(write) { writes.push(write); },
    });
    await Promise.all(writes);
    return response;
  };

  for (const route of ['/', '/products/poly-mailers/', '/products/poly-bubble-mailers/']) {
    const miss = await get(route);
    const hit = await get(route);
    assert.equal(miss.headers.get(marker), 'MISS');
    assert.equal(hit.headers.get(marker), 'HIT');
    assert.equal(hit.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
    assert.equal(hit.headers.get('Strict-Transport-Security'), 'max-age=31536000');
    assert.equal(await hit.text(), await miss.text());
  }
  assert.equal(upstreamRequests, 3);

  const bypasses = [
    ['/?utm_source=test'], ['/quote/'], ['/quote/thank-you/'], ['/api/quote'],
    ['https://example.welltroy.pages.dev/'], ['/', { method: 'HEAD' }],
    ['/', { headers: { Cookie: 'test=1' } }], ['/', { headers: { Authorization: 'test' } }],
    ['/', { headers: { Range: 'bytes=0-10' } }], ['/', { headers: { 'If-None-Match': '"test"' } }],
  ];
  for (const [route, init] of bypasses) assert.equal((await get(route, init)).headers.get(marker), null, route);
  assert.equal(upstreamRequests, 3 + bypasses.length);

  entries.clear();
  for (const init of [
    { status: 404 },
    { headers: { 'Set-Cookie': 'test=1' } },
    { headers: { 'Cache-Control': 'private, no-store' } },
    { headers: { Vary: 'Cookie' } },
  ]) {
    const response = await get('/', undefined, { ...init, headers: { 'Content-Type': 'text/html', ...init.headers } });
    assert.equal(response.headers.get(marker), null);
    assert.equal(entries.size, 0);
  }

  edge.match = async () => { throw Error('cache unavailable'); };
  edge.put = async () => { throw Error('cache unavailable'); };
  assert.equal(await (await get('/')).text(), '<h1>Packaging</h1>');
});
