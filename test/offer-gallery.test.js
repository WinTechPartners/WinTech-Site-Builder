import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Store} from '../src/store.js';
import {createServers} from '../src/server.js';
import {WORK} from '../src/farmhouse.js';
import {requestSite,previewEmail} from '../src/offer.js';
import {pictureNext,galleryFeed} from '../src/offer-gallery.js';
import {closeBrowser} from '../src/checks.js';

const site=(store,n,extra={})=>{
  const id=`5555555${n}-5555-4555-8555-555555555555`,job={id,token:String(n).repeat(48),slug:`gallery-test-${n}`,name:`Partner ${n}`,domain:`partner${n}.example.com`,url:`https://partner${n}.example.com/`,state:'ready',preview:'/fh/x/',options:[1,2],created:`2026-12-2${n}T00:00:00Z`,events:[],request:{email:`owner@partner${n}.example.com`,gallery:true},...extra};
  store.fhCreate(job);
  for(const d of ['out/desktop','options/2']){const dir=path.join(WORK,job.slug,d);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><title>x</title><h1>New site</h1>');}
  return job;
};
test('finished visitor previews land in the examples as pictures only; earlier, own, staff-requested, vendor and demo-generator sites do not',async()=>{
  const store=new Store(':memory:');
  const first=site(store,1);site(store,2);
  site(store,3,{request:{email:'a@b.co'}});site(store,4,{hub:true});site(store,5,{domain:'www.wintechpartners.com'});site(store,6,{state:'reviewing'});
  site(store,8,{request:{email:'Steve.Winfield@wintechpartners.com',gallery:true}});site(store,9,{domain:'www.ninjaone.com'});
  const seen=[],take=async(url,o)=>{seen.push(url);if(o?.guarded&&url.includes('partner2'))throw new Error('blocked');return Buffer.from('jpg');};
  while(await pictureNext(store,take));
  assert.equal(seen.length,6,'two designs and the current site, for two sites');
  const {runs}=galleryFeed(store);
  assert.deepEqual(runs.map(r=>[r.previews.length,Boolean(r.original)]),[[2,false],[2,true]],'newest first, and shown without a current picture when the site does not open');
  assert.doesNotMatch(JSON.stringify(runs),/partner|owner@|Partner|\/fh\/|1{48}/);
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse:{busy:true,tick(){}}});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));
  try{
    const base=`http://127.0.0.1:${app.admin.address().port}`;
    assert.equal((await(await fetch(base+'/offer/gallery.json')).json()).runs.length,2);
    const pic=await fetch(base+new URL(runs[1].original).pathname);assert.equal(pic.status,200);assert.equal(pic.headers.get('content-type'),'image/jpeg');
    assert.equal((await fetch(base+new URL(runs[0].previews[0].thumb).pathname.replace('/1.jpg','/today.jpg'))).status,404);
    assert.equal((await fetch(base+new URL(runs[0].previews[0].thumb).pathname.replace('/1.jpg','/3.jpg'))).status,404);
    // A redesign gets new pictures; the row stays up meanwhile.
    const again=store.fhGet(first.id);again.request.redesignedAt='2026-12-28T00:00:00Z';store.fhSave(again);
    assert.equal(galleryFeed(store).runs.length,2);assert.ok(await pictureNext(store,take));assert.equal(await pictureNext(store,take),null);
  }finally{app.admin.closeAllConnections();await app.close();}
});
test('a new request is marked for the examples and the email says so',()=>{
  const store=new Store(':memory:');let made;
  requestSite({enqueue:([e])=>{made=e;return [{id:'x'}];}},store,{email:'pat@newpartner.example.com',domain:'newpartner.example.com',visitor:'v'});
  assert.equal(made.request.gallery,true);
  const mail=r=>previewEmail({domain:'a.co',name:'A',token:'1'.repeat(48),request:{email:'x@a.co',...r}});
  assert.match(mail({gallery:true}).text,/examples on our website/);assert.match(mail({gallery:true}).html,/examples on our website/);
  assert.doesNotMatch(mail({}).text,/examples/);assert.doesNotMatch(mail({gallery:true}).html,/private/i);
});
test('the real browser takes a picture of a built site',async()=>{
  const store=new Store(':memory:');site(store,7,{url:'http://127.0.0.1:9/'});
  try{const job=await pictureNext(store);assert.deepEqual(job.gallery.designs,[1,2]);assert.equal(job.gallery.today,false,'a private address is never opened');}finally{await closeBrowser();}
});
