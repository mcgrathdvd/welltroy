export const quoteReceiptPath = '/quote/thank-you/';
const storageKey = 'welltroy:quote-receipt';
const receiptLifetime = 30 * 60 * 1000;
const referencePattern = /^WT-\d{6}-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/;

export function isEnquiryReference(value) {
  return typeof value === 'string' && value.length === 21 && referencePattern.test(value);
}

export function storeQuoteReceipt(storage, reference, now = Date.now()) {
  if (!isEnquiryReference(reference)) return false;
  try {
    storage.setItem(storageKey, JSON.stringify({ reference, at: now }));
    return true;
  } catch {
    return false;
  }
}

export function readQuoteReceipt(storage, now = Date.now()) {
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const receipt = JSON.parse(raw);
    const age = now - receipt.at;
    if (isEnquiryReference(receipt.reference) && Number.isFinite(receipt.at)
      && age >= 0 && age <= receiptLifetime) return receipt.reference;
    storage.removeItem(storageKey);
  } catch {
    // A missing or unavailable receipt leaves the generic status page visible.
  }
  return null;
}
