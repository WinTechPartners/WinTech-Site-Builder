import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {lower,serviceName} from '../src/farmhouse-render.js';
import {generateImage} from '../src/farmhouse-assets.js';
import {Store} from '../src/store.js';

test('lower keeps acronyms and brand names, and lower-cases ordinary words',()=>{
  for(const same of ['IT Help Desk','SaaS License Management','VoIP Phones','FinOps','Microsoft 365','AI Consulting','DevOps','ITSM'])assert.equal(lower(same),same);
  assert.equal(lower('Managed IT'),'managed IT');
  assert.equal(lower('Cloud Spend Optimisation'),'cloud Spend Optimisation');
  assert.equal(lower('Co-Managed IT'),'co-managed IT');
  assert.equal(lower(''),'');
});

test('service names get normal capitals',()=>{
  assert.equal(serviceName('databases'),'Databases');
  assert.equal(serviceName('SYSTEMS ARCHITECTURE AND DESIGN'),'Systems Architecture and Design');
  assert.equal(serviceName('IT Help Desk'),'IT Help Desk');assert.equal(serviceName('FISMA security'),'FISMA security');assert.equal(serviceName('VOIP'),'VOIP');assert.equal(serviceName('eHR Support'),'eHR Support');
});

test('a photo request that is turned away waits and tries again, one at a time, and a refusal costs nothing',async()=>{
  const before=process.env.MODEL_CALLS_ENABLED;process.env.MODEL_CALLS_ENABLED='true';
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'photos-')),store=new Store(':memory:');
  const job={id:'99999999-9999-4999-8999-999999999999',token:'cd'.repeat(24),name:'P',events:[],slug:'p',domain:'p.example.com',state:'illustrating'};store.fhCreate(job);
  let refuse=2,now=0,most=0;const webp=Buffer.concat([Buffer.alloc(8),Buffer.from('WEBP')]);
  const transport=async(url,init)=>{
    const [task]=JSON.parse(init.body);if(task.taskType!=='imageInference')return {ok:true,async json(){return {data:[]};}};
    now++;most=Math.max(most,now);await new Promise(r=>setTimeout(r,3));now--;
    if(refuse-->0)return {ok:false,status:429,async json(){return {};}};
    return {ok:true,async json(){return {data:[{taskUUID:task.taskUUID,imageURL:'https://im.runware.ai/a.webp',cost:.002}]};}};
  };
  const options={transport,download:async()=>({type:'image/webp',bytes:webp}),wait:1,config:()=>({enabled:true,key:'k',model:'m',maximum:.04,params:{}})};
  const slot=key=>({key,file:key+'.webp',alt:key,prompt:'p',width:64,height:64});
  const made=await Promise.all(['a','b','c'].map(k=>generateImage(store,job,slot(k),dir,options)));
  assert.ok(made.every(m=>m.file));assert.equal(most,1);assert.ok(Math.abs(store.budget(job.id).accounted-.006)<1e-9);
  refuse=99;await assert.rejects(generateImage(store,job,slot('d'),dir,options),/429/);
  assert.ok(Math.abs(store.budget(job.id).accounted-.006)<1e-9,'a refusal is not charged');
  refuse=0;assert.equal((await generateImage(store,job,slot('d'),dir,options)).file,'d.webp','and it is asked for again next time');
  fs.rmSync(dir,{recursive:true,force:true});if(before===undefined)delete process.env.MODEL_CALLS_ENABLED;else process.env.MODEL_CALLS_ENABLED=before;
});
