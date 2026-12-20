import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../src/store.js';
import {createServers} from '../src/server.js';
import {cleanFeatures,leads} from '../src/channel.js';

const ID='4444444a-4444-4444-8444-444444444444',LIVE='https://partner-live.example.com';
test('only known feature flags are kept, as booleans',()=>{
  assert.deepEqual(cleanFeatures({leads:true,agent:'yes',bogus:true,sms:false}),{leads:true,agent:false,sms:false});
  assert.deepEqual(cleanFeatures(null),{});
});

test('a live site with leads on can post its contact form; other origins and sites without the flag cannot',async()=>{
  const store=new Store(':memory:'),sent=[];
  const job={id:ID,slug:'partner-live',domain:'partner-live.example.com',state:'approved',events:[],features:{leads:true},site:{domain:'partner-live.example.com',contact:'owner@partner-live.example.com'}};
  const off={...job,id:'5555555a-5555-4555-8555-555555555555',slug:'quiet',domain:'quiet.example.com',features:{},site:{domain:'quiet.example.com',contact:'q@quiet.example.com'}};
  const db=store.db;for(const j of [job,off])db.prepare('INSERT INTO farmhouse (id,slug,state,data) VALUES (?,?,?,?)').run(j.id,j.slug,j.state,JSON.stringify(j));
  process.env.RESEND_API_KEY='k';process.env.RESEND_FROM='Site <a@b.co>';
  const mail=async(url,init)=>{sent.push(JSON.parse(init.body));return {ok:true,json:async()=>({id:'m1'})};};
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse:{busy:false,tick(){},enqueue(){return[];}},mail});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));
  try{
    const base=`http://127.0.0.1:${app.admin.address().port}/channel/v1/lead`,post=(origin,body)=>fetch(base,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const pre=await fetch(base,{method:'OPTIONS',headers:{Origin:LIVE,'Access-Control-Request-Method':'POST'}});
    assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),LIVE);
    const www=await post('https://www.partner-live.example.com',{name:'Pat',email:'pat@buyer.co',message:'Need help'});
    assert.equal(www.status,202,'www and bare domain are the same site');
    const bad=await post(LIVE,{name:'Pat',email:'nope'});assert.equal(bad.status,400);
    const spam=await post(LIVE,{name:'Bot',email:'bot@spam.co',fax:'x'});assert.equal(spam.status,202);
    assert.equal(leads(store).length,1,'the honeypot lead is dropped and the bad one never saved');
    await new Promise(r=>setTimeout(r,50));
    assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['owner@partner-live.example.com']);assert.equal(sent[0].reply_to,'pat@buyer.co');
    const evil=await post('https://evil.example',{name:'X',email:'x@y.co'});assert.equal(evil.status,403);assert.equal(evil.headers.get('access-control-allow-origin'),null);
    const quiet=await post('https://quiet.example.com',{name:'X',email:'x@y.co'});assert.equal(quiet.status,403,'leads must be switched on for that site');
    const http1=await post('http://partner-live.example.com',{name:'X',email:'x@y.co'});assert.equal(http1.status,403,'https origins only');
    for(let i=0;i<12;i++)await post(LIVE,{name:'Pat',email:'pat@buyer.co'});
    assert.ok(leads(store).length<=10,'one visitor is capped per day');
  }finally{app.admin.closeAllConnections();await app.close();}
});
