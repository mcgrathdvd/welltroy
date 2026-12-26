import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {createTracker,sanitizeEvent,safePath,confirmedQuote,errorCategory,readChoice,saveChoice,sourceInfo,productSlugs} from '../src/analytics-core.mjs';
import {products} from '../src/product-data.mjs';
import {buyerLinkAction,projectForQuote,buyerResources} from '../src/buyer-actions.mjs';

test('product allowlist matches all actual catalogue pages',()=>{
  assert.deepEqual([...productSlugs].sort(),products.map(p=>p.slug).sort());
});
test('WhatsApp help records only the allowlisted quote-page outbound placement', () => {
  const details = {contact_placement:'quote-mobile-help',message:'buyer@example.com'};
  const event = sanitizeEvent('whatsapp_click', details, '/quote/');
  assert.equal(event.contact_stage, 'outbound');
  assert.equal(event.contact_placement, 'quote-mobile-help');
  assert.equal(Object.hasOwn(event, 'message'), false);
  assert.equal(Object.hasOwn(sanitizeEvent('whatsapp_click', details, '/'), 'contact_placement'), false);
  assert.equal(Object.hasOwn(sanitizeEvent('whatsapp_click', {contact_placement:'buyer@example.com'}, '/quote/'), 'contact_placement'), false);
});
test('events discard arbitrary personal data, query strings, fragments and enquiry references',()=>{
  const data=sanitizeEvent('quote_submit_success',{product_slug:'poly-mailers',email:'buyer@example.com',phone:'123',message:'private',files:['logo.ai'],reference:'internal-id',page_location:'https://evil.invalid/?email=buyer'},'/quote/?email=buyer@example.com#secret');
  assert.deepEqual(data,{page_path:'/quote/',page_location:'https://welltroy.com/quote/',page_title:'Welltroy',product_slug:'poly-mailers'});
});
test('unrecognised events, paths and product identifiers never enter analytics',()=>{
  assert.equal(sanitizeEvent('upload_personal_file',{},'/quote/'),null);
  assert.equal(sanitizeEvent('page_view',{},'/customer/buyer@example.com/'),null);
  assert.equal(sanitizeEvent('view_product',{product_slug:'buyer@example.com'},'/products/poly-mailers/'),null);
  assert.equal(sanitizeEvent('quote_start',{product_slug:'buyer@example.com'},'/quote/').product_slug,'unknown');
  assert.equal(safePath('/quote/?token=secret'),'/quote/');
});
test('no consent means no provider call; withdrawal immediately blocks later events',()=>{
 let granted=false;const events=[];
 const track=createTracker({canSend:()=>granted,send:(...args)=>events.push(args),getPath:()=>'/quote/'});
 assert.equal(track('quote_start'),false);assert.equal(events.length,0);
 granted=true;assert.equal(track('quote_start'),true);assert.equal(events.length,1);
 granted=false;assert.equal(track('quote_submit_success'),false);assert.equal(events.length,1);
});
test('provider exceptions are contained and do not propagate into the form',()=>{
 const track=createTracker({canSend:()=>true,send:()=>{throw Error('blocked provider');},getPath:()=>'/quote/'});
 assert.doesNotThrow(()=>assert.equal(track('quote_submit_success'),false));
});
test('success requires HTTP success, exact ok=true and a bounded nonempty server reference',()=>{
 assert.equal(confirmedQuote({ok:true},{ok:true,reference:'abc123'}),true);
 for(const result of [{ok:false,reference:'abc'},{ok:1,reference:'abc'},{ok:true},{ok:true,reference:''},{ok:true,reference:'x'.repeat(101)}])assert.equal(confirmedQuote({ok:true},result),false);
 assert.equal(confirmedQuote({ok:false},{ok:true,reference:'abc123'}),false);
 assert.equal(confirmedQuote({ok:true},{ready:true}),false);
});
test('errors use categories without raw service messages',()=>{
 assert.equal(errorCategory(403),'request_rejected');assert.equal(errorCategory(503),'service_unavailable');
 assert.equal(errorCategory(502),'delivery_unconfirmed');assert.equal(errorCategory(undefined),'delivery_unconfirmed');
 assert.equal(sanitizeEvent('quote_submit_error',{error_category:'SMTP private details'},'/quote/').error_category,'delivery_unconfirmed');
});
test('no stored choice defaults to unknown; choices expire and storage errors do not grant consent',()=>{
 let stored=null;const storage={getItem:()=>stored,setItem:(k,v)=>{stored=v;}};
 assert.equal(readChoice(storage,100),'unknown');saveChoice(storage,'granted',100);
 assert.equal(readChoice(storage,101),'granted');assert.equal(readChoice(storage,181*86400000),'unknown');
 assert.equal(readChoice({getItem(){throw Error();}}),'unknown');
 assert.doesNotThrow(()=>saveChoice({setItem(){throw Error();}},'denied'));
});
test('referrers lose search terms; arbitrary private referrer paths and hosts are withheld',()=>{
 assert.deepEqual(sourceInfo('https://www.google.com/search?q=buyer@example.com','https://welltroy.com'),{entry_source:'organic_search',page_referrer:'https://www.google.com'});
 assert.deepEqual(sourceInfo('https://private.example/client/buyer?token=secret','https://welltroy.com'),{entry_source:'referral',page_referrer:''});
 assert.equal(sourceInfo('https://google.com.evil.invalid/search','https://welltroy.com').entry_source,'referral');
});

test('Google country search origins are recognised without sending search terms',()=>{
 for (const host of ['www.google.com','www.google.co.uk','www.google.com.au','www.google.de','www.google.fr','www.google.nl','www.google.it','www.google.es','www.google.ie','www.google.com.hk','www.google.co.jp','google.co.nz']) {
  assert.deepEqual(sourceInfo(`https://${host}/search?q=buyer@example.com#private`,'https://welltroy.com'),{entry_source:'organic_search',page_referrer:`https://${host}`});
 }
});

test('Google Search matching rejects lookalikes, unknown domains and non-search services',()=>{
 for (const referrer of ['https://google.nl.evil.invalid/search','https://fakegoogle.nl/','https://google.example/','https://google.not-a-real-country/','https://google.com.au.private.example/','https://docs.google.com/document/private','https://sites.google.com/customer/private','https://accounts.google.com/private','https://www.google.nl:8443/search','https://buyer:secret@www.google.nl/search']) {
  assert.deepEqual(sourceInfo(referrer,'https://welltroy.com'),{entry_source:'referral',page_referrer:''});
 }
});

test('Google Android app referrers use a fixed public search origin only for the documented app route',()=>{
 for (const suffix of ['', '/', '?q=buyer@example.com#private']) {
  assert.deepEqual(sourceInfo(`android-app://com.google.android.googlequicksearchbox/https/www.google.com${suffix}`,'https://welltroy.com'),{entry_source:'organic_search',page_referrer:'https://www.google.com'});
 }
 for (const referrer of ['android-app://com.google.android.googlequicksearchbox.evil/https/www.google.com','android-app://com.google.android.googlequicksearchbox/https/www.google.com.evil.invalid','android-app://com.google.android.googlequicksearchbox/https/private.example','android-app://com.other.app/https/www.google.com']) {
  assert.deepEqual(sourceInfo(referrer,'https://welltroy.com'),{entry_source:'direct_or_unknown',page_referrer:''});
 }
});

test('recognised AI referrals retain only public origins and reject lookalike domains',()=>{
 for(const origin of ['https://chatgpt.com','https://chat.openai.com','https://www.perplexity.ai','https://copilot.microsoft.com','https://claude.ai','https://gemini.google.com']){
  assert.deepEqual(sourceInfo(`${origin}/conversation/private-id?q=buyer@example.com#private`,'https://welltroy.com'),{entry_source:'ai_referral',page_referrer:origin});
 }
 for(const referrer of ['https://chatgpt.com.evil.invalid/conversation','https://fakeperplexity.ai/private','https://copilot.microsoft.com.evil.invalid/']){
  assert.deepEqual(sourceInfo(referrer,'https://welltroy.com'),{entry_source:'referral',page_referrer:''});
 }
 assert.deepEqual(sourceInfo('javascript:alert(1)','https://welltroy.com'),{entry_source:'direct_or_unknown',page_referrer:''});
 assert.deepEqual(sourceInfo('https://welltroy.com/products/poly-mailers/','https://welltroy.com'),{entry_source:'internal',page_referrer:''});
});

async function environment({id='G-TEST12345',hostname='welltroy.com',choice=null,search='',pathname='/quote/',hash='',referrer='https://www.google.com/search?q=private',session=new Map()}={}) {
 const saved={window:globalThis.window,document:globalThis.document,location:globalThis.location};
 const node=()=>({hidden:true,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;},focus(){this.focused=true;}});
 const accept=node(),reject=node(),settings=node(),banner=node();
 banner.querySelector=(s)=>s==='[data-analytics-accept]'?accept:s==='[data-analytics-reject]'?reject:reject;
 const scripts=[],deletedCookies=[],sessionReads=[],listeners={};let stored=choice?JSON.stringify({choice,expires:Date.now()+100000}):null;
 globalThis.window={localStorage:{getItem:()=>stored,setItem:(k,v)=>{stored=v;}},get sessionStorage(){sessionReads.push(true);return {getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)};}};
 globalThis.location={hostname,origin:`https://${hostname}`,pathname,search,hash,reload(){this.reloaded=true;}};
 globalThis.document={referrer,
  querySelector:(s)=>s==='[data-analytics-config]'?{dataset:{measurementId:id,pageTitle:'Request a Packaging Quote | Welltroy'}}:s==='[data-analytics-banner]'?banner:s==='[data-analytics-settings]'?settings:null,
  createElement:()=>({}),head:{append(s){scripts.push(s);}},addEventListener(name,fn){listeners[name]=fn;},
  get cookie(){return '_ga=abc; _ga_TEST12345=xyz';},set cookie(v){deletedCookies.push(v);}
 };
 const mod=await import(`../src/analytics.js?test=${Math.random()}`);
 mod.initializeAnalytics();
 return {mod,scripts,accept,reject,banner,settings,deletedCookies,sessionReads,session,listeners,restore(){for(const [key,val] of Object.entries(saved)){if(val===undefined)delete globalThis[key];else globalThis[key]=val;}}};
}
test('runtime loads no script with missing ID or on a preview host',async()=>{
 for(const input of [{id:''},{hostname:'preview.welltroy.pages.dev'}]){
  const env=await environment(input);try{assert.equal(env.scripts.length,0);assert.equal(env.settings.hidden,true);}finally{env.restore();}
 }
});
test('a catalogue example open is consent-gated, separate from comparison and sent once per page load',async()=>{
 const env=await environment({pathname:'/products/poly-bubble-mailers/',search:'?size_example=boxed-accessory&width=private',hash:'#size-comparison'});
 try {
   assert.equal(env.scripts.length,0);
   env.accept.listeners.click();
   env.accept.listeners.click();
   const events=window.dataLayer.map(row=>Array.from(row)).filter(row=>row[0]==='event');
   const examples=events.filter(row=>row[1]==='size_example_open');
   assert.equal(examples.length,1);
   assert.equal(examples[0][2].example_id,'boxed-accessory');
   assert.equal(examples[0][2].page_location,'https://welltroy.com/products/poly-bubble-mailers/');
   assert.equal(events.some(row=>row[1]==='size_comparison'),false);
   assert(!JSON.stringify(examples).includes('private'));
   assert.equal(env.mod.track('size_example_open',{example_id:'folded-garment-0',product_slug:'poly-bubble-mailers'}),false);
 } finally {env.restore();}
});
test('Christmas entry and quote events respect consent and use fixed placement and product values',async()=>{
 const gift='/industries/homeware-gift-honeycomb-wrap/';
 const product='colored-honeycomb-paper-rolls';
 const quote=`/quote/?product=${product}&enquiry_source=christmas-honeycomb#quote-form`;
 const origin='https://welltroy.com';
 const event=(href,dataset)=>({isTrusted:true,button:0,target:{closest:s=>s==='a[href]'?{href:origin+href,dataset}:null}});
 const recorded = name => window.dataLayer.map(row=>Array.from(row)).filter(row=>row[0]==='event'&&row[1]===name).map(row=>row[2]);
 let env=await environment({pathname:'/'});
 try {
   const link=event(`${gift}#christmas-gift-packaging`,{christmasEntry:''});
   env.listeners.click(link);await Promise.resolve();assert.equal(env.scripts.length,0);
   env.accept.listeners.click();env.listeners.click(link);await Promise.resolve();
   assert.equal(recorded('christmas_honeycomb_open').length,1);
 } finally {env.restore();}
 env=await environment({pathname:gift,choice:'granted'});
 try {
   env.listeners.click(event(quote,{quotePlacement:'christmas-honeycomb'}));await Promise.resolve();
   assert.equal(recorded('quote_cta_click')[0].placement,'christmas-honeycomb');
 } finally {env.restore();}
 env=await environment({search:quote.slice(7).split('#')[0]+'&postalCode=private'});
 try {
   assert.equal(env.mod.track('quote_start',{product_slug:product}),false);
   env.accept.listeners.click();
   env.mod.track('quote_start',{product_slug:product});
   env.mod.track('quote_submit_success',{product_slug:product,arrivalDate:'private'});
   env.mod.track('quote_submit_success',{product_slug:'poly-mailers'});
   assert.equal(recorded('quote_start')[0].placement,'christmas-honeycomb');
   assert.deepEqual(recorded('quote_submit_success').map(e=>e.placement),['christmas-honeycomb',undefined]);
   assert(!JSON.stringify(recorded('quote_submit_success')).includes('private'));
 } finally {env.restore();}
});
test('runtime waits for explicit acceptance, queues one page view, and never duplicates the script',async()=>{
 const env=await environment();try{
  assert.equal(env.scripts.length,0);assert.equal(env.banner.hidden,false);
  assert.equal(env.mod.track('quote_start'),false);
  env.accept.listeners.click();assert.equal(env.scripts.length,1);
  env.accept.listeners.click();assert.equal(env.scripts.length,1);
  const queue=window.dataLayer.map(x=>Array.from(x));
  assert.equal(queue.filter(x=>x[0]==='event'&&x[1]==='page_view').length,1);
  assert.equal(JSON.stringify(queue).includes('q=private'),false);
  assert.equal(queue.find(x=>x[0]==='config')[2].send_page_view,false);
 }finally{env.restore();}
});
test('runtime rejection never loads GA; revocation stops events and reloads with cleared GA cookies',async()=>{
 let env=await environment();try{env.reject.listeners.click();assert.equal(env.scripts.length,0);assert.equal(env.mod.track('page_view'),false);}finally{env.restore();}
 env=await environment({choice:'granted'});try{
  assert.equal(env.scripts.length,1);env.reject.listeners.click();
  assert.equal(window['ga-disable-G-TEST12345'],true);assert.equal(location.reloaded,true);
  assert.equal(env.mod.track('quote_start'),false);assert.equal(window.dataLayer.length,0);
  assert.ok(env.deletedCookies.every(x=>x.includes('Max-Age=0')));
 }finally{env.restore();}
});

test('runtime AI attribution waits for consent and never includes conversation paths',async()=>{
 const env=await environment({referrer:'https://chatgpt.com/c/private-conversation?email=buyer@example.com#private'});
 try {
  assert.equal(env.scripts.length,0);
  assert.equal(env.mod.track('quote_start'),false);
  env.accept.listeners.click();
  const queue=window.dataLayer.map(x=>Array.from(x));
  const page=queue.find(x=>x[0]==='event'&&x[1]==='page_view')[2];
  assert.equal(page.entry_source,'ai_referral');
  assert.equal(page.page_referrer,'https://chatgpt.com');
  assert.equal(JSON.stringify(queue).includes('private-conversation'),false);
  assert.equal(JSON.stringify(queue).includes('buyer@example.com'),false);
  env.reject.listeners.click();
  assert.equal(env.mod.track('quote_start'),false);
 } finally {env.restore();}
});

test('runtime country and Android search attribution waits for consent and emits one sanitized page view',async()=>{
 for (const [referrer,origin] of [['https://www.google.nl/search?q=buyer@example.com#private','https://www.google.nl'],['https://www.google.it/search?q=private','https://www.google.it'],['android-app://com.google.android.googlequicksearchbox/https/www.google.com?q=buyer@example.com','https://www.google.com']]) {
  const env=await environment({referrer});
  try {
   assert.equal(env.scripts.length,0);assert.equal(window.dataLayer,undefined);
   env.accept.listeners.click();env.accept.listeners.click();
   const queue=window.dataLayer.map(x=>Array.from(x));
   const pages=queue.filter(x=>x[0]==='event'&&x[1]==='page_view');
   assert.equal(env.scripts.length,1);assert.equal(pages.length,1);
   assert.equal(pages[0][2].entry_source,'organic_search');assert.equal(pages[0][2].page_referrer,origin);
   assert.equal(queue.find(x=>x[0]==='set')[1].page_referrer,origin);
   assert.equal(JSON.stringify(queue).includes('buyer@example.com'),false);
   assert.equal(JSON.stringify(queue).includes('q=private'),false);
   env.reject.listeners.click();assert.equal(env.mod.track('quote_start'),false);assert.equal(window.dataLayer.length,0);
  } finally {env.restore();}
 }
});

test('runtime reads campaign storage only after consent and configures public attribution before events',async()=>{
 const env=await environment({search:'?utm_source=google&utm_medium=cpc&utm_campaign=poly-mailers&email=buyer@example.com&gclid=private'});
 try {
  assert.equal(env.sessionReads.length,0);assert.equal(env.session.size,0);
  env.accept.listeners.click();
  assert.ok(env.sessionReads.length>0);assert.equal(env.session.size,1);
  const queue=window.dataLayer.map(x=>Array.from(x));
  const set=queue.findIndex(x=>x[0]==='set'),config=queue.findIndex(x=>x[0]==='config');
  assert.ok(set<config);assert.equal(queue[set][1].campaign_source,'google');
  const page=queue.find(x=>x[0]==='event'&&x[1]==='page_view')[2];
  assert.equal(page.campaign_name,'poly-mailers');assert.equal(page.entry_source,'campaign');
  assert.equal(page.page_title,'Request a Packaging Quote | Welltroy');
  assert.equal(page.page_location,'https://welltroy.com/quote/');
  assert.equal(JSON.stringify(queue).includes('buyer@example.com'),false);
  assert.equal(JSON.stringify(queue).includes('gclid'),false);
  env.reject.listeners.click();assert.equal(env.session.size,0);
 } finally {env.restore();}
});

test('runtime size and catalogue clicks produce filtered funnel events without breaking navigation',async()=>{
 const env=await environment({choice:'granted',pathname:'/products/poly-mailers/'});
 try {
  const link={href:'https://welltroy.com/quote/?product=poly-mailers&size=P03%20private',dataset:{quotePlacement:'product-size',model:'P03'}};
  const click=()=>({isTrusted:true,button:0,defaultPrevented:false,target:{closest:selector=>selector==='a[href]'?link:null}});
  const event=click();env.listeners.click(event);await Promise.resolve();
  const sent=window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event');
  assert.equal(sent.filter(x=>x[1]==='quote_cta_click').length,1);
  const model=sent.find(x=>x[1]==='select_size')[2];assert.equal(model.model,'P03');
  assert.equal(JSON.stringify(sent).includes('private'),false);assert.equal(event.defaultPrevented,false);
  link.href='https://welltroy.com/catalog/Welltroy-Product-Catalog-2025.pdf';link.dataset={};
  env.listeners.click(click());await Promise.resolve();
  link.href='https://welltroy.com/catalog/Welltroy-Product-Catalog-2026.pdf';
  env.listeners.click(click());await Promise.resolve();
  const downloads=window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'&&x[1]==='download_catalogue');
  assert.deepEqual(downloads.map(([, , details])=>details.document),['2025-pdf','2026-pdf']);
 } finally {env.restore();}
});

test('new buying guides track only public paths and still require consent',()=>{
  for(const path of ['/guides/','/materials-and-documents/','/guides/verify-packaging-bag-factory/','/guides/custom-mailer-sample-approval/','/guides/compare-custom-mailer-quotes/','/guides/metallic-vs-holographic-bubble-mailers/','/guides/bulk-packaging-arrival-inspection/']) {
    const events=[]; let consent=false;
    const track=createTracker({canSend:()=>consent,send:(name,data)=>events.push({name,data}),getPath:()=>`${path}?email=buyer@example.com#private-approval`});
    assert.equal(track('page_view'),false);
    assert.equal(events.length,0);
    consent=true;
    assert.equal(track('page_view'),true);
    assert.deepEqual(events,[{name:'page_view',data:{page_path:path,page_location:`https://welltroy.com${path}`,page_title:'Welltroy'}}]);
    consent=false;
    assert.equal(track('quote_cta_click'),false);
    assert.equal(events.length,1);
  }
  assert.equal(sanitizeEvent('page_view',{},'/guides/private-buyer-approval/'),null);
});

test('buyer actions recognise only exact same-origin public destinations',()=>{
  const origin='https://welltroy.com';
  assert.deepEqual(buyerLinkAction(`${origin}/products/poly-mailers/?email=private#poly-mailer-case`,origin),{name:'customer_project_open',details:{project_id:'strawberry-apparel'}});
  assert.deepEqual(buyerLinkAction('/products/poly-bubble-mailers/#lumiere-case',origin),{name:'customer_project_open',details:{project_id:'lumiere'}});
  assert.deepEqual(buyerLinkAction('/products/poly-bubble-mailers/#verdant-case',origin),{name:'customer_project_open',details:{project_id:'verdant-studio'}});
  for(const href of [
    'https://welltroy.com.evil.invalid/products/poly-mailers/#poly-mailer-case',
    'https://other.invalid/downloads/clothing-mailer-fit-record.txt',
    '/products/poly-mailers/#lumiere-case','/products/poly-mailers/#poly-mailer-printing',
    '/products/poly-mailers/','/downloads/private-buyer-file.txt',
    'mailto:buyer@example.com','javascript:alert(1)','https://['
  ]) assert.equal(buyerLinkAction(href,origin),null);
  assert.deepEqual(buyerLinkAction('/downloads/clothing-mailer-fit-record.txt?email=private#private',origin),{name:'buyer_resource_download',details:{resource_id:'clothing-fit-record'}});
  assert.equal(projectForQuote('lumiere-case','poly-bubble-mailers'),'lumiere');
  assert.equal(projectForQuote('lumiere-case','poly-mailers'),null);
});

test('project and resource events derive public products and discard private metadata',()=>{
  const privateData={product_slug:'buyer@example.com',email:'buyer@example.com',href:'https://private.invalid/file',filename:'buyer-logo.ai',message:'private'};
  assert.deepEqual(sanitizeEvent('customer_project_open',{...privateData,project_id:'lumiere'},'/?email=private#private'),{
    page_path:'/',page_location:'https://welltroy.com/',page_title:'Welltroy',project_id:'lumiere',product_slug:'poly-bubble-mailers'
  });
  assert.deepEqual(sanitizeEvent('buyer_resource_download',{...privateData,resource_id:'clothing-fit-record'},'/guides/?email=private#private'),{
    page_path:'/guides/',page_location:'https://welltroy.com/guides/',page_title:'Welltroy',resource_id:'clothing-fit-record',product_slug:'poly-mailers'
  });
  for(const id of ['buyer@example.com','constructor','toString','',null]){
    assert.equal(sanitizeEvent('customer_project_open',{project_id:id},'/'),null);
    assert.equal(sanitizeEvent('buyer_resource_download',{resource_id:id},'/'),null);
  }
  const quote=sanitizeEvent('quote_cta_click',{product_slug:'poly-mailers',placement:'customer-project',project_id:'strawberry-apparel',...{email:'private'}},'/products/poly-mailers/');
  assert.equal(quote.placement,'customer-project');assert.equal(quote.project_id,'strawberry-apparel');assert.equal(quote.email,undefined);
  const mismatch=sanitizeEvent('quote_cta_click',{product_slug:'poly-mailers',placement:'customer-project',project_id:'lumiere'},'/products/poly-mailers/');
  assert.equal(mismatch.placement,'content');assert.equal(mismatch.project_id,undefined);
});

test('mailer path clicks require an approved source and exact destination section',()=>{
  const origin = 'https://welltroy.com';
  const action = buyerLinkAction('/products/poly-bubble-mailers/?email=private#specification-checks', origin, '/products/');
  assert.deepEqual(action, {name:'mailer_path_click', details:{product_slug:'poly-bubble-mailers'}});
  assert.deepEqual(sanitizeEvent(action.name, {...action.details, destination_section:'private', email:'buyer@example.com'}, '/products/?private'), {
    page_path:'/products/', page_location:origin+'/products/', page_title:'Welltroy',
    product_slug:'poly-bubble-mailers', destination_section:'specification-checks'
  });
  assert.equal(buyerLinkAction('/products/poly-bubble-mailers/#quote-brief', origin, '/products/'), null);
  assert.equal(buyerLinkAction('/products/poly-bubble-mailers/#specification-checks', origin, '/guides/choose-a-mailer/'), null);
  assert.equal(buyerLinkAction('https://other.invalid/products/poly-bubble-mailers/#specification-checks', origin, '/products/'), null);
  assert.equal(sanitizeEvent(action.name, action.details, '/quote/'), null);
  const clothing = '/guides/mailer-size-for-clothing/';
  const sizeTool = buyerLinkAction('/products/poly-mailers/#size-comparison', origin, clothing);
  assert.deepEqual(sizeTool, {name:'mailer_path_click', details:{product_slug:'poly-mailers'}});
  assert.equal(sanitizeEvent(sizeTool.name, sizeTool.details, clothing).destination_section, 'size-comparison');
  assert.equal(buyerLinkAction('/products/poly-mailers/#quote-brief', origin, clothing), null);
});

test('same-tab brief links send once from the destination with the original attribution',async()=>{
  const env = await environment({pathname:'/guides/choose-a-mailer/'});
  try {
    const link = {
      href:'https://welltroy.com/products/metallic-bubble-mailers/#quote-brief', dataset:{},
      hasAttribute:()=>false, relList:{contains:()=>false}
    };
    const click = {isTrusted:true, button:0, defaultPrevented:false, target:{closest:s=>s==='a[href]'?link:null}};
    env.listeners.click(click);
    await Promise.resolve();
    assert.equal(window.dataLayer, undefined);
    assert.equal(env.session.size, 0);
    env.accept.listeners.click();
    env.listeners.click(click);
    await Promise.resolve();
    assert.equal(window.dataLayer.some(x=>x[1]==='mailer_path_click'), false);
    assert.ok(env.session.has('welltroy:mailer-path-click'));
    assert.doesNotMatch(env.session.get('welltroy:mailer-path-click'), /q=private/);
    assert.equal(click.defaultPrevented, false);
    env.listeners.click({...click,ctrlKey:true});
    await Promise.resolve();
    assert.equal(window.dataLayer.filter(x=>x[1]==='mailer_path_click').length, 1);
  } finally {env.restore();}
  const destination = {
    pathname:'/products/metallic-bubble-mailers/', hash:'#quote-brief', choice:'granted',
    referrer:'https://welltroy.com/guides/choose-a-mailer/', session:env.session
  };
  for (const [run, expected] of [[0,1],[1,0]]) {
    const page = await environment(destination);
    try {
      const events = window.dataLayer.filter(x=>x[0]==='event' && x[1]==='mailer_path_click');
      assert.equal(events.length, expected, `visit ${run}`);
      if (expected) assert.deepEqual(events[0][2], {
        page_path:'/guides/choose-a-mailer/', page_location:'https://welltroy.com/guides/choose-a-mailer/',
        page_title:'Request a Packaging Quote | Welltroy', product_slug:'metallic-bubble-mailers',
        destination_section:'quote-brief', entry_source:'organic_search', page_referrer:'https://www.google.com',
        send_to:'G-TEST12345'
      });
      assert.equal(window.dataLayer.some(x=>x[1]==='quote_brief_start'), false);
    } finally {page.restore();}
  }
});

test('runtime buyer link events require consent and trusted uncancelled clicks',async()=>{
  const env=await environment({pathname:'/'});
  try {
    const link={href:'https://welltroy.com/products/poly-mailers/#poly-mailer-case',dataset:{}};
    const click=(overrides={})=>({isTrusted:true,button:0,defaultPrevented:false,target:{closest:s=>s==='a[href]'?link:null},...overrides});
    env.listeners.click(click());await Promise.resolve();assert.equal(env.scripts.length,0);assert.equal(window.dataLayer,undefined);
    env.accept.listeners.click();
    env.listeners.click(click({isTrusted:false}));
    env.listeners.click(click({button:2}));
    const cancelled=click();env.listeners.click(cancelled);cancelled.defaultPrevented=true;
    await Promise.resolve();
    const sent=()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event');
    assert.equal(sent().filter(x=>x[1]==='customer_project_open').length,0);
    const active=click();env.listeners.click(active);await Promise.resolve();
    assert.equal(active.defaultPrevented,false);
    assert.equal(sent().filter(x=>x[1]==='customer_project_open').length,1);
    link.href='https://welltroy.com/downloads/poly-mailer-logo-quote-brief.txt?email=private';
    env.listeners.click(click());await Promise.resolve();
    const download=sent().find(x=>x[1]==='buyer_resource_download')[2];
    assert.equal(download.resource_id,'poly-mailer-logo-brief');assert.equal(download.product_slug,'poly-mailers');
    assert.equal(JSON.stringify(sent()).includes('email=private'),false);
    link.href='https://other.invalid/downloads/poly-mailer-logo-quote-brief.txt';
    env.listeners.click(click());await Promise.resolve();
    assert.equal(sent().filter(x=>x[1]==='buyer_resource_download').length,1);
    env.reject.listeners.click();
    env.listeners.click(click());await Promise.resolve();assert.equal(window.dataLayer.length,0);
  } finally {env.restore();}
});

test('all published buyer templates have one fixed download identifier and packaging scope',()=>{
  const expected = [
    ['supplier-verification-record','multiple-products','packaging-supplier-verification-record.txt'],
    ['poly-mailer-logo-brief','poly-mailers','poly-mailer-logo-quote-brief.txt'],
    ['clothing-fit-record','poly-mailers','clothing-mailer-fit-record.txt'],
    ['bubble-mailer-brief','poly-bubble-mailers','bubble-mailer-quote-brief.txt'],
    ['artwork-approval','multiple-products','packaging-artwork-approval.txt'],
    ['packaging-quality-brief','multiple-products','packaging-quality-review-brief.txt'],
    ['mailer-sample-check','multiple-products','mailer-label-and-sample-check.txt'],
    ['mailer-reorder-record','multiple-products','mailer-reorder-and-change-record.txt'],
    ['bubble-quote-comparison','poly-bubble-mailers','bubble-mailer-quote-comparison.txt'],
    ['garment-selection-brief','multiple-products','garment-bag-selection-brief.txt'],
    ['garment-sample-record','zipper-bags','garment-bag-sample-approval.txt'],
    ['garment-pack-quote-comparison','multiple-products','garment-inner-outer-quote-comparison.txt'],
    ['bulk-packaging-arrival-inspection','multiple-products','bulk-packaging-arrival-inspection.txt'],
    ['single-wall-film-thickness','multiple-products','single-wall-film-thickness-record.txt'],
    ['thermal-label-print-trial','thermal-labels','thermal-label-print-trial.txt'],
    ['stand-up-pouch-fill-trial','custom-stand-up-pouches','stand-up-pouch-fill-trial.txt'],
    ['retail-paper-bag-loaded-sample','multiple-products','retail-paper-bag-loaded-sample.txt'],
    ['bubble-mailer-finish-sample-comparison','metallic-bubble-mailers','bubble-mailer-finish-sample-comparison.txt'],
    ['honeycomb-paper-packing-trial','honeycomb-paper-rolls','honeycomb-paper-packing-trial.txt']
  ];
  assert.deepEqual([...buyerResources].map(([id,r])=>[id,r.product,r.path.split('/').pop()]),expected);
  assert.deepEqual(readdirSync(new URL('../public/downloads/',import.meta.url)).sort(),expected.map(x=>x[2]).sort());
  assert.equal(new Set([...buyerResources.values()].map(r=>r.path)).size,buyerResources.size);
  for (const [id,product,file] of expected) {
    const action=buyerLinkAction(`/downloads/${file}?email=private@example.com#artwork`,'https://welltroy.com');
    assert.deepEqual(action,{name:'buyer_resource_download',details:{resource_id:id}});
    const event=sanitizeEvent(action.name,{...action.details,product_slug:'buyer@example.com',filename:'private.pdf'},'/guides/?token=private');
    assert.equal(event.product_slug,product);
    assert.deepEqual(Object.keys(event).sort(),['page_path','page_location','page_title','resource_id','product_slug'].sort());
    assert.equal(JSON.stringify(event).includes('private'),false);
  }
});

test('brief kinds accept only fixed product/document labels on brief events',()=>{
  for (const name of ['quote_brief_start','quote_brief_continue']) {
    for (const brief_type of ['product','document']) {
      const event=sanitizeEvent(name,{brief_type,product_slug:'zipper-bags',categories:['private category'],notes:'private notes',postalCode:'private destination'},'/materials-and-documents/?email=private#private');
      assert.deepEqual(event,{page_path:'/materials-and-documents/',page_location:'https://welltroy.com/materials-and-documents/',page_title:'Welltroy',product_slug:'zipper-bags',brief_type});
    }
    for (const brief_type of [undefined,null,'','buyer@example.com','constructor','Product',['product']]) {
      assert.equal(Object.hasOwn(sanitizeEvent(name,{brief_type},'/quote/'),'brief_type'),false);
    }
  }
  assert.equal(Object.hasOwn(sanitizeEvent('quote_submit_success',{brief_type:'document'},'/quote/'),'brief_type'),false);
});

test('runtime covers every buyer resource after consent and blocks them again on withdrawal',async()=>{
  const env=await environment({pathname:'/guides/'});
  try {
    const link={href:'',dataset:{}};
    const click=()=>({isTrusted:true,button:0,defaultPrevented:false,target:{closest:s=>s==='a[href]'?link:null}});
    const fire=async()=>{env.listeners.click(click());await Promise.resolve();};
    for (const resource of buyerResources.values()) {link.href=`https://welltroy.com${resource.path}?buyer=private#private`;await fire();}
    assert.equal(env.scripts.length,0);assert.equal(window.dataLayer,undefined);
    env.accept.listeners.click();
    for (const resource of buyerResources.values()) {link.href=`https://welltroy.com${resource.path}?buyer=private#private`;await fire();}
    const sent=()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'&&x[1]==='buyer_resource_download');
    assert.deepEqual(sent().map(x=>x[2].resource_id),[...buyerResources.keys()]);
    assert.equal(JSON.stringify(sent()).includes('private'),false);
    for (const href of ['https://other.invalid/downloads/garment-bag-sample-approval.txt','https://welltroy.com/downloads/private.pdf']) {link.href=href;await fire();}
    assert.equal(sent().length,buyerResources.size);
    env.reject.listeners.click();
    for (const resource of buyerResources.values()) {link.href=`https://welltroy.com${resource.path}`;await fire();}
    assert.equal(window.dataLayer.length,0);
  } finally {env.restore();}
});

test('runtime brief categories share the existing consent gate without transmitting request text',async()=>{
  const env=await environment({pathname:'/materials-and-documents/'});
  try {
    const details={product_slug:'zipper-bags',brief_type:'document',categories:['Private certification request'],requirement:'Private notes',destination:'Private address'};
    assert.equal(env.mod.track('quote_brief_start',details),false);assert.equal(env.scripts.length,0);
    env.accept.listeners.click();
    for (const brief_type of ['product','document']) for (const name of ['quote_brief_start','quote_brief_continue']) assert.equal(env.mod.track(name,{...details,brief_type}),true);
    const sent=window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'&&x[1].startsWith('quote_brief_'));
    assert.deepEqual(sent.map(x=>x[2].brief_type),['product','product','document','document']);
    assert.equal(JSON.stringify(sent).includes('Private'),false);
    env.reject.listeners.click();assert.equal(env.mod.track('quote_brief_continue',details),false);
  } finally {env.restore();}
});

test('runtime identifies quote buttons inside a matching case without duplicate events',async()=>{
  const env=await environment({choice:'granted',pathname:'/products/poly-bubble-mailers/'});
  try {
    let section='lumiere-case';
    const link={href:'https://welltroy.com/quote/?product=poly-bubble-mailers&email=private',dataset:{quotePlacement:'product-details'},closest:()=>({id:section})};
    const click=()=>({isTrusted:true,button:0,defaultPrevented:false,target:{closest:s=>s==='a[href]'?link:null}});
    env.listeners.click(click());await Promise.resolve();
    const quotes=()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'&&x[1]==='quote_cta_click');
    assert.equal(quotes().length,1);assert.equal(quotes()[0][2].placement,'customer-project');assert.equal(quotes()[0][2].project_id,'lumiere');
    assert.equal(JSON.stringify(quotes()).includes('email=private'),false);
    section='buyer-project';env.listeners.click(click());await Promise.resolve();
    assert.equal(quotes().length,2);assert.equal(quotes()[1][2].placement,'product-details');assert.equal(quotes()[1][2].project_id,undefined);
  } finally {env.restore();}
});

test('AI visit labels travel to a quote after consent without leaking conversation data', async()=>{
 const session=new Map();
 const landing=await environment({session,pathname:'/products/poly-mailers/',referrer:'https://chatgpt.com/c/secret?q=private'});
 try {
  assert.equal(session.size,0);
  landing.accept.listeners.click();
  assert.equal(session.size,1);
  assert.doesNotMatch(JSON.stringify([...session]),/secret|private/);
 } finally {landing.restore();}
 const quote=await environment({session,referrer:'https://welltroy.com/products/poly-mailers/',choice:'granted'});
 try {
  quote.mod.track('quote_submit_success',{product_slug:'poly-mailers'});
  const data=window.dataLayer.find(x=>x[1]==='quote_submit_success')[2];
  assert.equal(data.ai_provider,'chatgpt');
  assert.equal(data.ai_signal,'referrer');
  assert.equal(data.entry_source,'internal');
  quote.reject.listeners.click();
  assert.equal(session.size,0);
 } finally {quote.restore();}
});

test('ChatGPT tag without referrer stays distinguishable from a verified domain', async()=>{
 const env=await environment({referrer:'',search:'?utm_source=chatgpt.com&query=private',choice:'granted'});
 try {
  const data=window.dataLayer.find(x=>x[1]==='page_view')[2];
  assert.equal(data.ai_provider,'chatgpt');
  assert.equal(data.ai_signal,'utm');
  assert.equal(data.page_referrer,'');
  assert.doesNotMatch(JSON.stringify(data),/private/);
 } finally {env.restore();}
});
