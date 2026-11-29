import assert from 'node:assert/strict';
import test from 'node:test';
import { safePath, sanitizeEvent } from '../src/analytics-core.mjs';
import { quoteReceiptPath, readQuoteReceipt, storeQuoteReceipt } from '../src/quote-receipt.mjs';

const reference = 'WT-261129-ABCDE-23456';

function session() {
  const values = new Map();
  return {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('the receipt displays a fresh same-tab reference and supports a reload', () => {
  const storage = session();
  assert.equal(readQuoteReceipt(storage, 100), null);
  assert.equal(storeQuoteReceipt(storage, reference, 100), true);
  assert.equal(readQuoteReceipt(storage, 101), reference);
  assert.equal(readQuoteReceipt(storage, 102), reference);
  assert.equal(readQuoteReceipt(storage, 31 * 60 * 1000), null);
  assert.equal(readQuoteReceipt(storage, 102), null);
});

test('invalid references and blocked storage leave the confirmation fallback available', () => {
  const storage = session();
  assert.equal(storeQuoteReceipt(storage, 'buyer@example.com', 100), false);
  assert.equal(readQuoteReceipt(storage, 101), null);
  assert.equal(storeQuoteReceipt(null, reference, 100), false);
  assert.equal(readQuoteReceipt(null, 101), null);
});

test('the receipt has a public page-view path and excludes any enquiry reference', () => {
  assert.equal(safePath(quoteReceiptPath + '?reference=' + reference), quoteReceiptPath);
  const params = sanitizeEvent('page_view', { reference }, quoteReceiptPath);
  assert.equal(params.page_path, quoteReceiptPath);
  assert.equal(JSON.stringify(params).includes(reference), false);
});
