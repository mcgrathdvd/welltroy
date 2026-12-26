import test from 'node:test';
import assert from 'node:assert/strict';
import {aiEntry} from '../src/ai-entry.mjs';
import {sourceInfo} from '../src/analytics-core.mjs';
test('AI labels expire without refresh and cannot overwrite campaigns or new sources',()=>{
 let raw;
 const storage={setItem:(_,value)=>{raw=value},getItem:()=>raw,removeItem:()=>{raw=null}};
 const get=(ref,now=0,query='',campaign={})=>aiEntry(sourceInfo(ref,'https://welltroy.com'),query,storage,campaign,now);
 const home='https://welltroy.com/products/';
 const start=()=>get('https://chat.deepseek.com/a/secret');
 assert.equal(start().ai_provider,'deepseek');
 assert.equal(get(home,1799999).ai_provider,'deepseek');
 assert.deepEqual(get(home,1800000),{});
 for(const ref of ['','https://google.com','https://private.chatgpt.com','https://grok.com.evil.org']) {
  start();assert.deepEqual(get(ref),{});assert.deepEqual(get(home),{});
 }
 assert.equal(get('https://grok.com/').ai_provider,'grok');
 assert.deepEqual(get(home,1,'',{campaign_source:'google'}),{});
 assert.deepEqual(get('',1,'?utm_source=chatgpt.com&utm_source=chatgpt.com'),{});
 raw=JSON.stringify({provider:'secret',signal:'referrer',until:10});
 assert.deepEqual(get(home),{});
});
