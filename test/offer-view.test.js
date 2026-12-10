import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Store} from '../src/store.js';
import {WORK} from '../src/farmhouse.js';
import {leads} from '../src/offer.js';
import {createServers} from '../src/server.js';

// Preview landing page: the page, its data, the contact form and a preview that may be framed by it.
test('the landing page, its data, the contact form and a frameable preview are served',async()=>{
  const store=new Store(':memory:'),token='cd'.repeat(24),slug='view-example-com',dir=path.join(WORK,slug,'out','desktop');
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><title>x</title><h1>Preview</h1>');
  store.fhCreate({id:'22222222-2222-4222-8222-222222222222',token,slug,name:'View Example',domain:'view.example.com',state:'ready',request:{email:'owner@view.example.com'},events:[],preview:`/fh/${token}/`});
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},mail:async()=>({ok:true,async json(){return {};}})});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));try{
  const origin=`http://127.0.0.1:${app.admin.address().port}`,post=body=>fetch(origin+'/offer/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const page=await fetch(`${origin}/v/${token}`);assert.equal(page.status,200);assert.match(await page.text(),/Buy now/);
  assert.equal((await fetch(`${origin}/v/${'ef'.repeat(24)}`)).status,404);
  assert.equal((await (await fetch(`${origin}/offer/view?token=${token}`)).json()).domain,'view.example.com');
  assert.equal((await fetch(origin+'/offer/view?token=nope')).status,404);
  for(const p of ['/lead.js','/view.js','/wt-symbol.png'])assert.equal((await fetch(origin+p)).status,200,p);
  const site=await fetch(`${origin}/fh/${token}/`);assert.equal(site.status,200);assert.match(site.headers.get('content-security-policy'),/frame-ancestors 'self'/);assert.equal(site.headers.get('x-frame-options'),'SAMEORIGIN');
  assert.equal((await post({kind:'buy',name:'Pat',email:'pat@b.co',token})).status,202);
  assert.equal((await post({kind:'buy',name:'Pat',email:'bad',token})).status,400);
  assert.equal((await post({kind:'talk',name:'Bot',email:'bot@b.co',fax:'x'})).status,202);
  assert.equal((await post({kind:'opened',token})).status,202);
  const kinds=leads(store).map(l=>l.kind);assert.deepEqual(kinds,['opened','buy'],'the honeypot and a forged open signal are dropped');
  }finally{app.admin.closeAllConnections();await app.close();fs.rmSync(path.join(WORK,slug),{recursive:true,force:true});}
});
