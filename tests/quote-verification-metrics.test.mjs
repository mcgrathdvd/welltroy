import assert from 'node:assert/strict';
import test from 'node:test';
import { createTracker, sanitizeEvent } from '../src/analytics-core.mjs';
import { createVerificationReporter } from '../src/quote-verification-metrics.mjs';

test('verification records only the first result for each initialization', () => {
  const events = [];
  const track = (...args) => events.push(args);
  const first = createVerificationReporter(track);
  first('timeout');
  first('widget_error');
  first('passed');
  const retry = createVerificationReporter(track);
  retry('passed');
  retry('expired');
  retry('expired');
  assert.deepEqual(events, [
    ['quote_verification_failed', { verification_reason: 'timeout' }],
    ['quote_verification_passed'],
    ['quote_verification_expired'],
  ]);
});

test('verification analytics require consent and keep only the failure category', () => {
  const events = [];
  let consent = false;
  const tracker = createTracker({ canSend: () => consent, getPath: () => '/quote/?private=1', send: (name, data) => events.push([name, data]) });
  createVerificationReporter(tracker)('passed');
  assert.deepEqual(events, []);
  consent = true;
  assert.equal(tracker('quote_verification_failed', { verification_reason: 'script_unavailable', token: 'private', email: 'buyer@example.test' }), true);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0][1], {
    page_path: '/quote/', page_location: 'https://welltroy.com/quote/', page_title: 'Welltroy', verification_reason: 'script_unavailable',
  });
  assert.equal(sanitizeEvent('quote_verification_failed', { verification_reason: 'buyer@example.test' }, '/quote/'), null);
  assert.equal(sanitizeEvent('quote_verification_passed', {}, '/'), null);
});
