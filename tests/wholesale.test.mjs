import test from 'node:test';
import assert from 'node:assert/strict';
import { addWholesaleComparison, briefQuoteFields, itemizedQuoteRequest } from '../src/quote-brief.mjs';

const fields = (main = '', other = '') => ({
  quantity: { value: main }, alternativeQuantities: { value: other }, itemizedQuote: { checked: false }
});

test('wholesale alternatives stay separate from the requested quantity and finish', () => {
  const f = fields();
  assert.equal(addWholesaleComparison(f), true);
  const quote = briefQuoteFields({
    product: 'metallic-bubble-mailers', finish: 'holographic',
    quantity: f.quantity.value, alternativeQuantities: f.alternativeQuantities.value,
    itemizedQuote: f.itemizedQuote.checked
  });
  assert.equal(quote.quantity, '500 pieces');
  assert.match(quote.message, /1,000 and 3,000 pieces/);
  assert.match(quote.message, /Holographic finish/);
  assert.ok(quote.message.includes(itemizedQuoteRequest));
  assert.equal(addWholesaleComparison(f), false);
});

test('buyer quantities are never overwritten by the example', () => {
  for (const f of [fields('800'), fields('', '2000'), fields('600', '900')]) {
    const before = structuredClone(f);
    assert.equal(addWholesaleComparison(f), false);
    assert.deepEqual(f, before);
  }
});
