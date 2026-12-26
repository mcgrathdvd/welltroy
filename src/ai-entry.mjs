const providers = new Map([
  ['chatgpt.com','chatgpt'], ['chat.openai.com','chatgpt'],
  ['perplexity.ai','perplexity'], ['copilot.microsoft.com','copilot'],
  ['claude.ai','claude'], ['gemini.google.com','gemini'],
  ['grok.com','grok'], ['chat.deepseek.com','deepseek']
]);
const labels = new Set(providers.values());
const key = 'welltroy-ai-entry-v1';
const lifetime = 30 * 60 * 1000;

export function aiProvider(url) {
  if (url.port || url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return;
  return providers.get(url.hostname.replace(/^www\./,''));
}

export function clearAiEntry(storage) {
  try { storage?.removeItem(key); } catch { /* Storage may be disabled. */ }
}

// Called only after consent. Keep the initial expiry across same-tab navigation.
export function aiEntry(source, search, storage, campaign, now = Date.now()) {
  const params = new URLSearchParams(search);
  const tags = params.getAll('utm_source');
  let provider;
  let signal;
  if (!campaign.campaign_source && source.entry_source === 'ai_referral') {
    provider = aiProvider(new URL(source.page_referrer));
    signal = 'referrer';
  } else if (!campaign.campaign_source && source.entry_source === 'direct_or_unknown'
      && tags.length === 1 && tags[0] === 'chatgpt.com') {
    provider = 'chatgpt';
    signal = 'utm';
  } else if (!campaign.campaign_source && source.entry_source === 'internal'
      && ![...params.keys()].some(k => k.startsWith('utm_'))) {
    try {
      const saved = JSON.parse(storage?.getItem(key) || 'null');
      if (saved && labels.has(saved.provider) && ['referrer','utm'].includes(saved.signal)
          && Number.isFinite(saved.until) && saved.until > now && saved.until <= now + lifetime) {
        return {ai_provider:saved.provider,ai_signal:saved.signal};
      }
    } catch { /* Ignore invalid records. */ }
  }
  if (!provider) { clearAiEntry(storage); return {}; }
  try { storage?.setItem(key, JSON.stringify({provider,signal,until:now+lifetime})); } catch { /* Current page still works. */ }
  return {ai_provider:provider,ai_signal:signal};
}
