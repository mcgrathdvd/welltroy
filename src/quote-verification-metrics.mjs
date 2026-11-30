export const verificationFailures = new Set([
  'service_unavailable', 'script_unavailable', 'widget_error', 'timeout', 'unsupported', 'expired',
]);

export function createVerificationReporter(track) {
  let firstResult;
  let reportedExpiration = false;
  return result => {
    if (result !== 'passed' && !verificationFailures.has(result)) return;
    if (!firstResult) {
      firstResult = result;
      if (result === 'passed') track('quote_verification_passed');
      else track('quote_verification_failed', { verification_reason: result });
    } else if (firstResult === 'passed' && result === 'expired' && !reportedExpiration) {
      reportedExpiration = true;
      track('quote_verification_expired');
    }
  };
}
