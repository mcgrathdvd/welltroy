import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {products, site} from '../src/product-data.mjs';

test('buyer index covers each product once and references sitemap pages', () => {
  const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const index = read('llms.txt');
  const sitemap = read('sitemap.xml');
  const urls = [...index.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map(m => new URL(m[1]));
  assert.ok(index.includes(site.legalName) && index.includes(site.email));
  for (const product of products) {
    assert.equal(urls.filter(u => u.pathname === '/products/' + product.slug + '/').length, 1, product.slug);
  }
  for (const url of urls) {
    assert.equal(url.origin, site.origin);
    assert.ok(sitemap.includes('<loc>' + site.origin + url.pathname + '</loc>'), url.href);
  }
});
