import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountCredit} from '../../assets/ondc-credit.js';

// Small DOM harness. Does not touch any live login, account, or network.
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(k,v){this.events[k]=v;}
  flatten(){return [this,...this.children.flatMap(x=>x.flatten())];}
  querySelectorAll(tag){return this.flatten().filter(x=>x.tag===tag);}
}
globalThis.document={createElement:tag=>new Element(tag)};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const id='ondc-preprod.vorvan.co.in';
const paired={production:false,ready:true,networkEnabled:false,
  address:{subscriberId:id,subscriberUrl:'/ondc',full:'https://'+id+'/ondc'}};
const has=(root,text)=>root.flatten().some(el=>el.textContent===text);
test('admin loads the panel from an owner session and removes it on sign out',()=>{
 const source=readFileSync(new URL('../../assets/admin.js',import.meta.url),'utf8');
 assert.ok(source.includes('creditButton.hidden=state.role!=="owner"'));
 assert.ok(source.includes('state.area!==area||state.access!==token||state.role!=="owner"'));
 assert.ok(source.includes('function clearSession(){closeCreditPanel();'));
 assert.ok(source.includes('API+"/functions/v1/ondc-control/"'));
 const html=readFileSync(new URL('../../admin.html',import.meta.url),'utf8');
 assert.match(html,/data-area="ondc" type="button" hidden/);
});
test('locked, unavailable, mismatched or production servers reveal no address',async()=>{
 for(const data of [{ready:false,reason:'setup'},{...paired,production:true},{...paired,address:{...paired.address,full:'https://example.test/'}}]){
  const root=new Element('section'),calls=[];
  const stop=mountCredit(root,async a=>{calls.push(a);return data;});await settle();
  assert.equal(has(root,'Test server pending'),true);
  assert.equal(has(root,id),false);
  assert.equal(root.querySelectorAll('button').filter(b=>b.disabled).length,4);
  assert.deepEqual(calls,['state']);
  stop();assert.equal(root.children.length,0);
 }
});
test('server verification enables copy, never a loan request by default',async()=>{
 const root=new Element('section');
 const stop=mountCredit(root,async()=>paired);await settle();
 assert(has(root,id));assert(has(root,paired.address.full));
 assert.equal(root.querySelectorAll('button').filter(b=>b.disabled).length,1);
 stop();
});
test('signed test responses use text nodes and explicit requests only',async()=>{
 const root=new Element('section'),calls=[];
 const stop=mountCredit(root,async a=>{
  calls.push(a);
  return {...paired,networkEnabled:true,session:{ack:'ACK',receipts:1,
    items:[{name:'<test-lender>',product:'Personal loan',partner:'sample.test',stage:'Catalogue',canSelect:false}]}};
 });await settle();
 assert(has(root,'<test-lender>'));assert(has(root,'Needs a test receipt'));
 assert.equal(root.querySelectorAll('test-lender').length,0);
 assert.deepEqual(calls,['state']);
 const byName=s=>root.querySelectorAll('button').find(b=>b.textContent===s);
 await byName('Check replies').events.click();assert.deepEqual(calls,['state','state']);
 stop();
});
test('a response arriving after logout is discarded',async()=>{
 const root=new Element('section');let finish,signal;
 const stop=mountCredit(root,(_,__,s)=>{signal=s;return new Promise(res=>{finish=res;});});
 stop();finish(paired);await settle();
 assert(signal.aborted);assert.equal(root.children.length,0);
});

