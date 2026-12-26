import test from 'node:test';
import assert from 'node:assert/strict';
import {compareQuotes} from '../src/compare-quotes.mjs';
const a = {quantity:'500',unit:'0.125',extras:'10.00'};
const b = {quantity:'1000',unit:'0.11',extras:'12'};
test('order totals and effective prices account for separate charges once',()=>{
  assert.deepEqual(compareQuotes(a,b),[{total:72.5,perPiece:0.145},{total:122,perPiece:0.122}]);
});
test('round goods to cents after multiplying, including half cents',()=>{
  assert.deepEqual(compareQuotes({...a,unit:'0.00001',extras:'0'},{...b,unit:'0.005005',extras:'0'}).map(q=>q.total),[0.01,5.01]);
});
test('reject missing charges, negative costs and invalid quantities',()=>{
  for (const bad of [{extras:''},{extras:'-1'},{quantity:'0'},{quantity:'2.5'},{unit:'Infinity'},{unit:'0'},{unit:'0.1234567'}]){
    assert.throws(()=>compareQuotes(a,{...b,...bad}),RangeError);
  }
});
