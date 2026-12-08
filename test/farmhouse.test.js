import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Store} from '../src/store.js';
import {FarmhouseBuilder,builderIds,modelEntry,assignBuilder,stripDashes,groupFailures,parseBuild,validatePlan,brandColors,WORK} from '../src/farmhouse.js';
import {facts,researchFixture} from './fixtures.js';

// tick() runs only when a builder slot is set and the worker is enabled (.env.example ships it disabled).
process.env.OPENROUTER_BUILDER_ID_1||='fixture/builder';process.env.WORKER_ENABLED='true';
const EM=String.fromCharCode(0x2014),EN=String.fromCharCode(0x2013);
const listing=(id,extra={})=>({id,name:id,pricing:{prompt:'0.0000002',completion:'0.0000008'},supported_parameters:['response_format','max_tokens'],...extra});

test('builder IDs come from the five env slots in order, skipping blanks',()=>{
  assert.deepEqual(builderIds({OPENROUTER_BUILDER_ID_1:'a/one',OPENROUTER_BUILDER_ID_3:' c/three ',OPENROUTER_BUILDER_ID_5:'e/five'}),['a/one','c/three','e/five']);
  assert.throws(()=>builderIds({OPENROUTER_BUILDER_ID_2:'not a model'}),/not a provider\/model ID/);
});
test('price ceilings come from the OpenRouter listing with headroom, and unusable models are explained',()=>{
  const m=modelEntry('a/one',1,listing('a/one'));assert.equal(m.usable,true);assert.equal(m.input,0.21);assert.equal(m.output,0.84);assert.equal(m.reasoning,undefined);
  assert.deepEqual(modelEntry('a/one',1,listing('a/one',{supported_parameters:['response_format','reasoning']})).reasoning,{effort:'low'});
  assert.equal(modelEntry('x/y',2,undefined).usable,false);
  assert.match(modelEntry('a/one',1,listing('a/one',{supported_parameters:['max_tokens']})).reason,/JSON/);
});
test('rotation moves one slot per site, skips unusable slots and survives a new store reader',()=>{
  const store=new Store(':memory:'),models=[{id:'a/1',slot:1,usable:true},{id:'b/2',slot:2,usable:false},{id:'c/3',slot:3,usable:true}];
  assert.deepEqual([1,2,3,4].map(()=>assignBuilder(store,models)),['a/1','c/3','a/1','c/3']);
  assert.throws(()=>assignBuilder(store,[{id:'b/2',slot:1,usable:false}]),/FARMHOUSE_NO_BUILDERS/);
});
test('dash sanitizer removes em and en dashes and their entities',()=>{
  const out=stripDashes(`Fast ${EM} friendly. 9${EN}5 daily. A &m${'dash;'} B`);
  assert.equal(out,'Fast, friendly. 9-5 daily. A, B');
});
test('build failures map back to the source file that needs repair',()=>{
  const g=groupFailures(['home: <title> is 70 characters (needs 10 to 60)','services: page needs exactly one <h1>','--muted #999999 on --bg #ffffff is 2.85:1 (needs 4.5)',`2 em/en dash(es) in about/index.html. Use commas.`,'unfilled [[placeholders]] in llms.txt']);
  assert.deepEqual([...g.keys()].sort(),['brand.css','index.html','llms.txt','pages/about.html','pages/services.html']);
  const r=parseBuild('built x\n  6 page(s), 80 KB html\n  home 1001, services 990\n  WARN one\n  FAIL two\nRESULT: FAIL (1 fail, 1 warn)',1);
  assert.equal(r.passed,false);assert.deepEqual(r.fails,['two']);assert.deepEqual(r.warns,['one']);assert.equal(r.summary[1],'home 1001, services 990');
});
test('the plan keeps only verbatim FAQs and reviews, real site colors, and the pages the content supports',()=>{
  const plan=validatePlan({services:[{name:'Managed IT'},{name:'Managed IT'}],industries:[{name:'Retail'}],faqs:[{question:'What?',answer:facts[0].quote},{question:'Made up?',answer:'We guarantee a 5 minute response.'}],reviews:[{text:'Invented praise for the team',name:'A'}],colors:{primary:'#1D4E89',accent:'#ff00ff'},steps:[{title:'a',text:'b'}]},researchFixture,brandColors('<i style="color:#1d4e89">'));
  assert.deepEqual(plan.services.map(s=>s.id),['managed-it','managed-it-2']);
  assert.equal(plan.faqs.length,1);assert.equal(plan.reviews.length,0);assert.deepEqual(plan.colors,{primary:'#1d4e89'});
  assert.deepEqual(plan.pages,['services','about','contact']);
});
test('a site runs research to gates on its rotated builder, falls back on a provider error, and repairs failing files',async()=>{
  const store=new Store(':memory:'),calls=[];let builds=0;
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose,messages){
    calls.push({model,purpose});
    if(model==='a/1'&&purpose==='Farmhouse file fill'&&!calls.some(c=>c.fellBack)){calls.at(-1).fellBack=true;throw new Error('OpenRouter 503: provider down');}
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    const file=JSON.parse(messages[1].content).FILE;return {content:`<p>${file} filled ${EM} with care</p>`};
  }};
  const fh=new FarmhouseBuilder(store,router,{research:async()=>researchFixture,models:async()=>[{id:'a/1',slot:1,usable:true,input:1,output:1},{id:'b/2',slot:2,usable:true,input:1,output:1}],fetcher:async()=>({url:'https://example.org/',text:'<b style="color:#123456">'}),
    build:async()=>(++builds===1?{passed:false,fails:['home: page needs exactly one <h1>'],warns:[],summary:[]}:{passed:true,fails:[],warns:['no fonts'],summary:['built','pages','home 1000']})});
  const slug='fixture-farmhouse-'+process.pid,other='fixture-other-'+process.pid;
  for(const s of [slug,other])fs.rmSync(path.join(WORK,s),{recursive:true,force:true});
  const [job]=fh.enqueue([{name:'Fixture IT',domain:slug+'.example.org'}]);assert.equal(job.slug,slug);
  const [second]=fh.enqueue([{name:'Other',domain:other+'.example.net'},{name:'Duplicate',domain:'www.'+slug+'.example.org'}]);
  assert.equal(store.fhList().length,2);
  await fh.tick();
  const done=store.fhGet(job.id);
  assert.equal(done.state,'ready',done.error);assert.equal(done.builder,'a/1');assert.equal(done.gate.passed,true);
  assert.ok(calls.some(c=>c.fellBack)&&calls.some(c=>c.model==='b/2'&&c.purpose==='Farmhouse file fill'),'a failed call moves to the next slot');
  assert.deepEqual(calls.filter(c=>c.purpose==='Farmhouse file repair').length,1);
  const home=fs.readFileSync(path.join(WORK,slug,'src','index.html'),'utf8');assert.ok(!home.includes(EM));
  assert.equal(fs.existsSync(path.join(WORK,slug,'src','pages','industries.html')),false);
  await fh.tick();assert.equal(store.fhGet(second.id).builder,'b/2','the next site takes the next slot');
  for(const s of [slug,other])fs.rmSync(path.join(WORK,s),{recursive:true,force:true});
});
test('a budget stop is not retried on another builder',async()=>{
  const store=new Store(':memory:'),models=[];
  const router={resume(){},cancel(){},async call(jobId,model){models.push(model);throw new Error('BUDGET_CAP: $0.50 prospect allowance exhausted');}};
  const fh=new FarmhouseBuilder(store,router,{research:async()=>researchFixture,models:async()=>[{id:'a/1',slot:1,usable:true},{id:'b/2',slot:2,usable:true}],fetcher:async()=>({url:'https://example.org/',text:''}),build:async()=>({passed:true,fails:[],warns:[],summary:[]})});
  const [job]=fh.enqueue([{name:'Budget',domain:'budget-fixture.example.com'}]);
  await fh.tick();
  assert.equal(store.fhGet(job.id).state,'failed');assert.deepEqual(models,['a/1']);
  fs.rmSync(path.join(WORK,'budget-fixture'),{recursive:true,force:true});
});
