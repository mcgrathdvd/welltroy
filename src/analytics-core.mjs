import {catalogueModels} from './catalogue-models.mjs';
import {customerProjects,buyerResources,mailerPathSection} from './buyer-actions.mjs';
import {packedSizeExamples} from './packed-size.mjs';
import {googleSearchDomains} from './google-search-domains.mjs';
import {quoteReceiptPath} from './quote-receipt.mjs';
import {verificationFailures} from './quote-verification-metrics.mjs';

export const productSlugs = new Set([
  'poly-mailers','biodegradable-mailers','poly-bubble-mailers','metallic-bubble-mailers',
  'zipper-bags','kraft-paper-bags','paper-gift-bags','stand-up-pouches','thermal-labels',
  'honeycomb-paper-rolls','die-cut-handle-shipping-bags','pink-handle-mailers',
  'yellow-kraft-bubble-mailers','printed-snack-pouches','custom-stand-up-pouches','custom-paper-hang-tags',
  'kraft-padded-mailers','colored-honeycomb-paper-rolls','white-nut-pouches'
]);
const formProducts = new Set([...productSlugs,'multiple-products','not-sure']);
const fixedPaths = new Set(['/', '/products/','/quote/',quoteReceiptPath,'/industries/','/why-welltroy/',
  '/about/','/faq/','/reviews/','/ordering/','/privacy/','/catalogue/','/guides/',
  '/materials-and-documents/',
  '/guides/choose-a-mailer/','/guides/mailer-size-for-clothing/',
  '/guides/verify-packaging-bag-factory/',
  '/guides/apparel-inner-bags-and-shipping-mailers/',
  '/guides/logo-artwork-checklist/',
  '/guides/kraft-vs-poly-bubble-mailers/',
  '/guides/custom-paper-bag-size-handles-printing/',
  '/guides/honeycomb-paper-wrap-bottles-gifts/',
  '/guides/custom-stand-up-pouch-specification/',
  '/guides/custom-packaging-500-pieces/',
  '/guides/custom-mailer-sample-approval/',
  '/guides/metallic-vs-holographic-bubble-mailers/',
  '/guides/compare-custom-mailer-quotes/',
  '/guides/bulk-packaging-arrival-inspection/',
  '/industries/apparel-poly-mailers/',
  '/industries/retail-event-paper-bags/',
  '/industries/retail-stand-up-pouches/',
  '/industries/homeware-gift-honeycomb-wrap/',
  '/industries/beauty-holographic-bubble-mailers/']);
const names = new Set(['page_view','view_product','quote_start','quote_submit_success',
  'quote_verification_passed','quote_verification_failed','quote_verification_expired',
  'quote_submit_error','whatsapp_click','email_click','quote_cta_click','select_size','download_catalogue','sample_interest',
  'customer_project_open','buyer_resource_download','mailer_path_click','quote_brief_start','quote_brief_continue','size_comparison','size_example_open','christmas_honeycomb_open']);
const christmasPath = '/industries/homeware-gift-honeycomb-wrap/';
const christmasSource = 'christmas-honeycomb';
const christmasProducts = new Set(['honeycomb-paper-rolls', 'colored-honeycomb-paper-rolls']);

export function christmasQuoteProduct(path, params) {
  const product = params.get('product');
  return path === '/quote/' && params.get('enquiry_source') === christmasSource && christmasProducts.has(product) ? product : null;
}
const errors = new Set(['request_rejected','service_unavailable','delivery_unconfirmed']);
const placements = new Set(['header','hero','product-hero','product-size','product-details','product-bottom','footer','sticky-desktop','sticky-mobile','content','product-project','industry-hero','industry-plan','customer-project']);
const sampleTypes = new Set(['existing','custom','none']);

export function safeTitle(value) {
  return typeof value === 'string' && /^[A-Za-z0-9 &|():,.?\u2013\u2014'/-]{1,160}$/.test(value) ? value : 'Welltroy';
}

export function safePath(path) {
  const bare = typeof path === 'string' ? path.split(/[?#]/)[0] : '';
  if (fixedPaths.has(bare)) return bare;
  const slug = bare.match(/^\/products\/([^/]+)\/$/)?.[1];
  return productSlugs.has(slug) ? `/products/${slug}/` : null;
}
export function safeProduct(value) { return formProducts.has(value) ? value : 'unknown'; }
export function validMeasurementId(value) { return typeof value === 'string' && /^G-[A-Z0-9]{5,20}$/.test(value); }

export function sourceInfo(referrer, currentOrigin) {
  // Only known public search/social/AI origins go to GA. Never send conversation
  // paths, search terms or arbitrary private referrer URLs.
  try {
    const u = new URL(referrer);
    if (u.protocol === 'android-app:') {
      // Google documents this native-app referrer. Map only its exact public
      // search route to a web origin GA can recognise; never send the app URL.
      const googleApp = u.hostname === 'com.google.android.googlequicksearchbox'
        && !u.username && !u.password && !u.port
        && ['/https/www.google.com','/https/www.google.com/'].includes(u.pathname);
      return googleApp
        ? {entry_source:'organic_search',page_referrer:'https://www.google.com'}
        : {entry_source:'direct_or_unknown',page_referrer:''};
    }
    if (!['https:','http:'].includes(u.protocol)) throw Error();
    if (u.origin === currentOrigin) return { entry_source:'internal', page_referrer:'' };
    const h = u.hostname.replace(/^www\./,'');
    const ai = /(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai|gemini\.google\.com)$/.test(h);
    const googleSearch = !u.port && !u.username && !u.password && googleSearchDomains.has(h);
    const search = googleSearch || /(^|\.)(bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(h);
    const social = /(^|\.)(linkedin\.com|pinterest\.com|facebook\.com|instagram\.com|youtube\.com|t\.co)$/.test(h);
    return {entry_source:ai ? 'ai_referral' : search ? 'organic_search' : social ? 'social' : 'referral',page_referrer:ai || search || social ? u.origin : ''};
  } catch { return {entry_source:'direct_or_unknown',page_referrer:''}; }
}

export function sanitizeEvent(name, details, path, title) {
  const cleanPath = safePath(path);
  if (!names.has(name) || !cleanPath) return null;
  const result = {page_path:cleanPath, page_location:`https://welltroy.com${cleanPath}`, page_title:safeTitle(title)};
  if (name === 'christmas_honeycomb_open' && cleanPath !== '/') return null;
  if (name.startsWith('quote_verification_')) {
    if (cleanPath !== '/quote/') return null;
    if (name === 'quote_verification_failed') {
      if (!verificationFailures.has(details?.verification_reason)) return null;
      result.verification_reason = details.verification_reason;
    }
    return result;
  }
  if (name === 'view_product') {
    if (!productSlugs.has(details?.product_slug)) return null;
    result.product_slug = details.product_slug;
  } else if (name.startsWith('quote_')) result.product_slug = safeProduct(details?.product_slug);
  const christmasQuoteEvent = (name === 'quote_cta_click' && cleanPath === christmasPath)
    || (['quote_start','quote_submit_success'].includes(name) && cleanPath === '/quote/');
  const christmas = christmasQuoteEvent && details?.placement === christmasSource && christmasProducts.has(result.product_slug);
  if (christmas) result.placement = christmasSource;
  if (['quote_brief_start','quote_brief_continue'].includes(name) && ['product','document'].includes(details?.brief_type)) {
    result.brief_type = details.brief_type;
  }
  if (name === 'quote_submit_error') result.error_category = errors.has(details?.error_category) ? details.error_category : 'delivery_unconfirmed';
  if (name === 'whatsapp_click') {
    result.contact_stage = 'outbound';
    if (cleanPath === '/quote/' && details?.contact_placement === 'quote-mobile-help') {
      result.contact_placement = details.contact_placement;
    }
  }
  if (name === 'quote_cta_click') {
    result.placement = christmas ? christmasSource : placements.has(details?.placement) ? details.placement : 'content';
    if (result.placement === 'customer-project') {
      const project = customerProjects.get(details?.project_id);
      if (project?.product === result.product_slug) result.project_id = details.project_id;
      else result.placement = 'content';
    }
  }
  if (name === 'customer_project_open') {
    const project = customerProjects.get(details?.project_id);
    if (!project) return null;
    result.project_id = details.project_id;
    result.product_slug = project.product;
  }
  if (name === 'buyer_resource_download') {
    const resource = buyerResources.get(details?.resource_id);
    if (!resource) return null;
    result.resource_id = details.resource_id;
    result.product_slug = resource.product;
  }
  if (name === 'mailer_path_click') {
    const section = mailerPathSection(cleanPath, details?.product_slug);
    if (!section) return null;
    result.product_slug = details.product_slug;
    result.destination_section = section;
  }
  if (name === 'size_comparison') {
    if (!['poly-mailers','poly-bubble-mailers','zipper-bags'].includes(details?.product_slug)) return null;
    result.product_slug = details.product_slug;
  }
  if (name === 'size_example_open') {
    const exampleId = details?.example_id;
    if (typeof exampleId !== 'string' || !Object.hasOwn(packedSizeExamples, exampleId)) return null;
    const { product } = packedSizeExamples[exampleId];
    if (cleanPath !== `/products/${product}/` || details?.product_slug !== product) return null;
    result.product_slug = product;
    result.example_id = exampleId;
  }
  if (name === 'select_size') {
    if (!productSlugs.has(details?.product_slug) || !catalogueModels[details?.product_slug]?.includes(details?.model)) return null;
    result.product_slug = details.product_slug;
    result.model = details.model;
  }
  if (name === 'download_catalogue') {
    if (!['2025-pdf','2026-pdf','current-guide-print'].includes(details?.document)) return null;
    result.document = details.document;
  }
  if (name === 'sample_interest') {
    if (!sampleTypes.has(details?.sample_type)) return null;
    result.product_slug = safeProduct(details?.product_slug);
    result.sample_type = details.sample_type;
  }
  return result;
}

export function createTracker({canSend,send,getPath,getTitle = () => 'Welltroy'}) {
  return (name, details = {}) => {
    try {
      if (!canSend()) return false;
      const payload = sanitizeEvent(name,details,getPath(),getTitle());
      if (!payload) return false;
      send(name,payload);
      return true;
    } catch { return false; } // Analytics must never break enquiries or navigation.
  };
}

export function confirmedQuote(response, result) {
  return response?.ok === true && result?.ok === true && typeof result.reference === 'string'
    && result.reference.length > 0 && result.reference.length <= 100;
}
export function errorCategory(status) {
  return status >= 400 && status < 500 ? 'request_rejected' : status === 503 ? 'service_unavailable' : 'delivery_unconfirmed';
}

export function readChoice(storage, now = Date.now()) {
  try {
    const value = JSON.parse(storage.getItem('welltroy-analytics-choice-v1'));
    if (['granted','denied'].includes(value?.choice) && Number.isFinite(value?.expires) && value.expires > now) return value.choice;
  } catch { /* unavailable storage means ask again, never imply consent */ }
  return 'unknown';
}
export function saveChoice(storage, choice, now = Date.now()) {
  if (!['granted','denied'].includes(choice)) return;
  try { storage.setItem('welltroy-analytics-choice-v1', JSON.stringify({choice,expires:now + 180 * 86400000})); } catch { /* consent still works in memory */ }
}
