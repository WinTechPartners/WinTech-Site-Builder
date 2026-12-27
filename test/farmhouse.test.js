import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Store} from '../src/store.js';
import {FarmhouseBuilder,builderIds,modelEntry,assignBuilder,stripDashes,parseBuild,validatePlan,brandColors,budgetOverride,WORK} from '../src/farmhouse.js';
import {facts,researchFixture} from './fixtures.js';

// tick() runs only when a builder slot is set and the worker is enabled (.env.example ships it disabled).
process.env.OPENROUTER_BUILDER_ID_1||='fixture/builder';process.env.WORKER_ENABLED='true';process.env.FARMHOUSE_PARALLEL='1';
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
test('the plan keeps only verbatim FAQs and reviews, real site colors, and the pages the content supports',()=>{
  const plan=validatePlan({services:[{name:'Managed IT'},{name:'Managed IT'}],industries:[{name:'Retail'}],faqs:[{question:'What?',answer:facts[0].quote},{question:'Made up?',answer:'We guarantee a 5 minute response.'}],reviews:[{text:'Invented praise for the team',name:'A'}],colors:{primary:'#1D4E89',accent:'#ff00ff'},steps:[{title:'a',text:'b'}]},researchFixture,brandColors('<i style="color:#1d4e89">'));
  assert.deepEqual(plan.services.map(s=>s.id),['managed-it','managed-it-2']);
  assert.equal(plan.faqs.length,1);assert.equal(plan.reviews.length,0);assert.deepEqual(plan.colors,{primary:'#1d4e89'});
  assert.equal(plan.steps.length,3,'neutral steps fill in when the partner publishes none');assert.equal(plan.homeUrl,'https://example.org/');
});
test('a site runs research to gates on its rotated builder, falls back on a provider error, and rebuilds with plain copy when a gate fails',async()=>{
  const store=new Store(':memory:'),calls=[];let builds=0;
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose,messages){
    calls.push({model,purpose});
    if(model==='a/1'&&purpose==='Farmhouse home copy'&&!calls.some(c=>c.fellBack)){calls.at(-1).fellBack=true;throw new Error('OpenRouter 503: provider down');}
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    return {home:{headline:`Managed IT ${EM} with care`}};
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
  assert.ok(calls.some(c=>c.fellBack)&&calls.some(c=>c.model==='b/2'&&c.purpose==='Farmhouse home copy'),'a failed call moves to the next slot');
  assert.equal(done.gate.round,1,'a failing gate triggers one rebuild');
  const home=fs.readFileSync(path.join(WORK,slug,'src','index.html'),'utf8');assert.ok(!home.includes(EM));assert.ok(!home.includes('heroCanvas'),'no shared network overlay in the hero');for(const id of ['services','calc','start','advantage','contact-cta'])assert.ok(home.includes(`id="${id}"`),id+' section is always rendered');
  {
    const {renderSite:render,completeCopy,DESIGN_KEYS}=await import('../src/farmhouse-render.js');const {buildTheme}=await import('../src/farmhouse-theme.js');
    const J=n=>JSON.parse(fs.readFileSync(path.join(WORK,slug,n),'utf8')),plan=J('plan-v2.json'),copy=completeCopy(plan,J('copy-v2.json'));
    {
      const files=render({plan,copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}}).files,data=JSON.parse(files['data.json']);
      for(const bot of ['OAI-SearchBot','Claude-SearchBot','PerplexityBot'])assert.ok(files['robots.txt'].includes('User-agent: '+bot),bot+' is welcomed by name');
      assert.ok(!/Disallow/.test(files['robots.txt'])&&/Sitemap: https?:/.test(files['robots.txt']));
      assert.equal(data.name,plan.partnerName);assert.equal(data.services.length,plan.services.length);
      assert.ok(files['llms.txt'].includes('llms-full.txt')&&files['llms.txt'].includes('data.json')&&files['llms-full.txt'].startsWith('# '+plan.partnerName));
      const shown=data.services.filter(s=>s.description);assert.equal((files['pages/services.html'].match(/"@type": "Service"/g)||[]).length,shown.length,'one Service entry per service shown');
      for(const s of shown)assert.ok(files['pages/services.html'].includes(s.description.replace(/&/g,'&amp;').replace(/"/g,'&quot;')),'schema and facts use the words the page shows');
      if(plan.cities.length||plan.address.city){
        assert.ok(files['pages/service-area.html'],'a Cities we serve page is built');assert.ok(files['partials/footer.html'].includes('{{U:service-area}}'),'the footer links to it');
        const cityPages=Object.keys(files).filter(f=>/^pages\/[a-z0-9-]+-[a-z]{2}\.html$/.test(f));assert.ok(cityPages.length>=1,'each city gets its own page');
        for(const f of cityPages)assert.ok(files[f].includes('"FAQPage"')&&files[f].includes('<h1>IT services in '),f);
      }
    }
    {
      const args={copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}};
      const off=render({plan,...args}).files,on=render({plan:{...plan,channel:{endpoint:'https://sitebuilder.example.com/channel/v1/lead'}},...args}).files;
      for(const f of ['index.html','pages/contact.html']){
        assert.ok(off[f].includes('data-preview-msg=')&&!off[f].includes('data-channel='),f+': without leads the form stays preview-only');
        assert.ok(on[f].includes('data-channel="https://sitebuilder.example.com/channel/v1/lead"')&&!on[f].includes('data-preview-msg='),f+': with leads the form posts to the Channel Services origin');
      }
    }
    for(const v of [1,2]){
      const page=render({plan,copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design:Object.fromEntries(DESIGN_KEYS.map(k=>[k,v]))}).files['index.html'];
      assert.ok(!page.includes(EM)&&!page.includes(EN));for(const id of ['services','calc','start','advantage','contact-cta'])assert.ok(page.includes(`id="${id}"`),`version ${v}: ${id} section is rendered`);
      assert.equal(['id="staff"','id="hcForm"','id="pickForm"'].filter(x=>page.includes(x)).length,1,'exactly one tool is rendered');
      if(page.includes('id="staff"'))for(const id of ['mins','salary','share','money'])assert.ok(page.includes(`id="${id}"`),`the savings calculator has its ${id} field`);
      assert.ok(!/yearly cost|46\.89|Every default comes from a cited source/.test(page),'the calculator is monthly and has no old wording');
      if(plan.services.length<3)assert.ok(page.includes('id="staff"'),'too few services for the self-check or shortlist falls back to the calculator');
    }
  }
  assert.equal(fs.existsSync(path.join(WORK,slug,'src','pages','industries.html')),false);
  await fh.tick();assert.equal(store.fhGet(second.id).builder,'b/2','the next site takes the next slot');
  {
    const done=store.fhList().find(j=>j.slug===slug);assert.ok(done.qa&&done.design);
    const spent=calls.length;done.refresh=true;done.state='queued';store.fhSave(done);await fh.tick();
    const after=store.fhGet(done.id);assert.equal(after.state,'ready',after.error);assert.equal(after.refresh,undefined);assert.equal(calls.length,spent,'a refresh asks no model');assert.deepEqual(after.qa,done.qa);
  }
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
test('one named site can be given a higher budget, up to the ninety-cent ceiling, and the rest keep the default',async()=>{
  const env={FARMHOUSE_BUDGET_OVERRIDES:' raise-fixture.example.com:0.90, greedy.example.com:5 ,bad.example.com:x'};
  assert.equal(budgetOverride('raise-fixture.example.com',env),900000);assert.equal(budgetOverride('greedy.example.com',env),900000);
  assert.equal(budgetOverride('bad.example.com',env),0);assert.equal(budgetOverride('other.example.com',env),0);assert.equal(budgetOverride('other.example.com',{}),0);
  const store=new Store(':memory:'),router={resume(){},cancel(){},async call(){throw new Error('BUDGET_CAP: stop here');}};
  const fh=new FarmhouseBuilder(store,router,{research:async()=>researchFixture,models:async()=>[{id:'a/1',slot:1,usable:true}],fetcher:async()=>({url:'https://example.org/',text:''})});
  const [raised,plain]=fh.enqueue([{domain:'raise-fixture.example.com'},{domain:'plain-fixture.example.com'}]);
  process.env.FARMHOUSE_BUDGET_OVERRIDES=env.FARMHOUSE_BUDGET_OVERRIDES;
  try{await fh.tick();}finally{delete process.env.FARMHOUSE_BUDGET_OVERRIDES;}
  assert.equal(store.cap(raised.id),900000);assert.equal(store.cap(plain.id),500000);
  for(const j of [raised,plain])fs.rmSync(path.join(WORK,j.slug),{recursive:true,force:true});
});

// Public offer page: limits, waiting list, QA hold and the email guard.
const {emailMatchesSite,requestSite,promoteWaiting,deliverable,deliverPending,publicStatus}=await import('../src/offer.js');
const quiet={capture:async()=>[],research:async()=>researchFixture,models:async()=>[{id:'a/1',slot:1,usable:true,input:1,output:1},{id:'b/2',slot:2,usable:true,input:1,output:1}],fetcher:async()=>({url:'https://example.org/',text:''}),build:async()=>({passed:true,fails:[],warns:[],summary:[]})};
test('one site per domain, the daily total is capped, and the rest wait until the allowance opens',()=>{
  const store=new Store(':memory:'),fh=new FarmhouseBuilder(store,{resume(){},cancel(){}},quiet),day1=new Date('2026-12-10T15:00:00Z');
  assert.throws(()=>requestSite(fh,store,{email:'nope',domain:'one.example.com',visitor:'v1'},day1),/valid email/);
  assert.throws(()=>requestSite(fh,store,{email:'a@one.example.com',domain:'not a domain',visitor:'v1'},day1),/website address/);
  assert.throws(()=>requestSite(fh,store,{email:'someone@gmail.com',domain:'one.example.com',visitor:'v1'},day1),/work email at one\.example\.com/,'a mismatched email is refused with a reason');
  assert.equal(emailMatchesSite('Steve.Winfield@WinTechPartners.com','any.example.org'),true,'staff addresses pass for any site');
  assert.equal(emailMatchesSite('it@mail.one.example.com','one.example.com'),true,'a subdomain email matches');
  const first=requestSite(fh,store,{email:'a@one.example.com',domain:'https://www.one.example.com/about',visitor:'v1'},day1);
  assert.equal(first.status,'building');assert.equal(store.fhGet(first.id).state,'queued');assert.equal(store.fhGet(first.id).domain,'one.example.com');
  const second=requestSite(fh,store,{email:'steve.winfield@wintechpartners.com',domain:'two.example.com',visitor:'v9'},day1);
  assert.equal(second.status,'building','staff may request any domain the same day');
  assert.equal(requestSite(fh,store,{email:'b@one.example.com',domain:'one.example.com',visitor:'v2'},day1).id,null,'another person never gets a handle on an existing domain');
  // Asking again for a built site sends the link again instead of doing nothing.
  const built=store.fhGet(first.id);built.state='ready';built.delivered={at:'2026-12-10T00:00:00Z'};store.fhSave(built);
  const stopped=store.fhGet(first.id);stopped.state='failed';stopped.delivered=null;stopped.error='x';store.fhSave(stopped);
  requestSite(fh,store,{email:'a@one.example.com',domain:'one.example.com',visitor:'v1'},day1);
  assert.equal(store.fhGet(first.id).state,'queued','the same person asking again restarts a stopped build');
  const back=store.fhGet(first.id);back.state='ready';back.delivered={at:'2026-12-10T00:00:00Z'};store.fhSave(back);
  assert.equal(requestSite(fh,store,{email:'a@one.example.com',domain:'one.example.com',visitor:'v1'},day1).id,first.id);
  assert.equal(store.fhGet(first.id).delivered,null,'the same person asking again gets the link sent again');
  assert.equal(deliverable(store.fhGet(first.id)),true);
  store.fhCreate({id:'55555555-5555-4555-8555-555555555555',token:'cd'.repeat(24),slug:'staff-built',name:'Staff',domain:'staffbuilt.example.com',state:'ready',events:[],preview:'/fh/x/'});
  requestSite(fh,store,{email:'o@staffbuilt.example.com',domain:'staffbuilt.example.com',visitor:'v5'},day1);
  assert.equal(store.fhGet('55555555-5555-4555-8555-555555555555').request.email,'o@staffbuilt.example.com','a site built earlier by staff is delivered to the person who asks for it');
  assert.equal(deliverable(store.fhGet('55555555-5555-4555-8555-555555555555')),true);
  for(let i=0;i<48;i++)assert.equal(requestSite(fh,store,{email:`p${i}@site${i}.example.com`,domain:`site${i}.example.com`,visitor:'w'+i},day1).status,'building');
  const over=requestSite(fh,store,{email:'late@late.example.com',domain:'late.example.com',visitor:'late'},day1);
  assert.equal(over.status,'waitlist','the 51st build of the day waits');assert.equal(publicStatus(store.fhGet(over.id)),'waitlist');
  assert.equal(promoteWaiting(store,day1).length,0,'nothing starts while the day is full');
  const promoted=promoteWaiting(store,new Date('2026-12-11T00:05:00Z')).map(j=>j.domain);
  assert.deepEqual(promoted,['late.example.com']);assert.equal(store.fhGet(over.id).state,'queued');
});
test('a requested build interrupted by a restart resumes by itself, a staff build does not',()=>{
  const store=new Store(':memory:');const base={token:'ab'.repeat(24),name:'N',events:[],preview:'/fh/x/'};
  store.fhCreate({...base,id:'66666666-6666-4666-8666-666666666666',slug:'a',domain:'a.example.com',state:'building',request:{email:'o@a.example.com'}});
  store.fhCreate({...base,id:'77777777-7777-4777-8777-777777777777',slug:'b',domain:'b.example.com',state:'building'});
  new FarmhouseBuilder(store,{extraModels:null,resume(){},cancel(){},async call(){return {};}},quiet);
  assert.equal(store.fhGet('66666666-6666-4666-8666-666666666666').state,'queued','the customer build resumes');
  assert.equal(store.fhGet('77777777-7777-4777-8777-777777777777').state,'failed','a staff build waits for a person');
});
test('QA findings are fixed with best guesses that the email lists; a site that stays blocked is still sent, with the open findings as notes',async()=>{
  const store=new Store(':memory:');const blocked={pass:false,issues:[{severity:'block',page:'home',text:'Invented award'}]};let verdict=blocked,fixable=false,repairs=0;
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose){
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    if(purpose==='Farmhouse QA review'){assert.equal(model,'b/2','QA uses a different slot than the builder');return verdict;}
    if(purpose==='Farmhouse QA repair'){repairs++;if(fixable)verdict={pass:true,issues:[]};return {fixes:[{find:'Managed IT',replace:'Managed IT support',note:'We guessed the wording of your main service.'},{find:'text that is nowhere',replace:'x',note:'Never shown'}]};}
    return {};
  }};
  const slug='qa-fixture-'+process.pid,dir=path.join(WORK,slug);fs.rmSync(dir,{recursive:true,force:true});
  const page='<main>'+['top','services','calc','start','advantage','contact-cta','heroCanvas'].map(id=>`<section id="${id}">`).join('')+' word'.repeat(300)+'</main>';
  const fh=new FarmhouseBuilder(store,router,{...quiet,build:async()=>{fs.mkdirSync(path.join(dir,'out/desktop/img'),{recursive:true});fs.writeFileSync(path.join(dir,'out/desktop/index.html'),page);for(const f of ['hero.webp','start.webp','about.webp'])fs.writeFileSync(path.join(dir,'out/desktop/img',f),'x');return {passed:true,fails:[],warns:[],summary:[]};}});
  const {id}=requestSite(fh,store,{email:'owner@'+slug+'.example.com',domain:slug+'.example.com',visitor:'v'});
  await fh.tick();
  let job=store.fhGet(id);assert.equal(job.state,'ready',job.error);assert.equal(job.qa.passed,false);assert.equal(repairs,2,'two rounds of fixes are tried');assert.equal(deliverable(job),true,'no person is waited on');assert.equal(publicStatus(job),'review');
  const sent=[];process.env.RESEND_API_KEY='re_test';process.env.RESEND_FROM='Sites <sites@example.com>';
  const mail=async(url,init)=>{sent.push(JSON.parse(init.body));return {ok:true,async json(){return {id:'mail-1'};}};};
  await deliverPending(store,mail);await deliverPending(store,mail);
  assert.equal(sent.length,1,'exactly one email is sent');assert.match(sent[0].text,/worth a quick look from you/);assert.ok(!sent[0].text.includes('Invented award'),'the reviewer wording never reaches the prospect');assert.ok(sent[0].text.includes('/v/'+job.token+'#buy')&&sent[0].html.includes('/v/'+job.token+'#meet'),'the email links to buying and to a meeting');assert.deepEqual(sent[0].to,['owner@'+slug+'.example.com']);assert.ok(sent[0].text.includes('/v/'+job.token),'the email links to the landing page');
  assert.equal(publicStatus(store.fhGet(id)),'sent');
  verdict=blocked;fixable=true;job=store.fhGet(id);job.state='queued';job.delivered=null;job.delivery=null;store.fhSave(job);await fh.tick();
  job=store.fhGet(id);assert.equal(job.state,'ready');assert.equal(deliverable(job),true,'a site fixed by best guesses is deliverable without a person');
  assert.ok(job.guesses.includes('We guessed the wording of your main service.'));assert.ok(!job.guesses.includes('Never shown'),'a fix that matched nothing is not reported');
  await deliverPending(store,mail);assert.equal(sent.length,2);assert.match(sent[1].text,/A few things we took care of[\s\S]*We guessed the wording of your main service\./);assert.match(sent[1].html,/We guessed the wording of your main service\./);
  delete process.env.RESEND_API_KEY;delete process.env.RESEND_FROM;fs.rmSync(dir,{recursive:true,force:true});
});

test('a prospect gets one redesign: every module moves to its next version and the site is sent again',async()=>{
  const {redesign,viewInfo}=await import('../src/offer.js');const {renderSite:render}=await import('../src/farmhouse-render.js');
  const store=new Store(':memory:'),token='ef'.repeat(24),now=new Date('2026-12-10T15:00:00Z');
  store.fhCreate({id:'33333333-3333-4333-8333-333333333333',token,slug:'redo',name:'Redo',domain:'redo.example.com',state:'ready',design:{hero:2,services:0,layout:1},delivered:{at:'x'},request:{email:'o@redo.example.com'},events:[],preview:'/fh/'+token+'/'});
  assert.equal(viewInfo(store,token,now).canRedesign,true);
  const job=redesign(store,token,now);assert.deepEqual(job.design,{hero:0,services:1,layout:2,tool:1,advantage:1,steps:1,reviews:1,qa:1,serve:1,proof:1});assert.equal(job.state,'queued');assert.equal(job.delivered,null);
  job.state='ready';store.fhSave(job);assert.equal(viewInfo(store,token,now).canRedesign,false);assert.throws(()=>redesign(store,token,now),/used your redesign/);
  assert.equal(typeof render,'function');
  const {dealDesign,DESIGN_KEYS}=await import('../src/farmhouse-render.js');
  for(let n=0;n<60;n++){const a=dealDesign(n),b=dealDesign(n+1);for(const k of DESIGN_KEYS)assert.ok([0,1,2].includes(a[k]),k);for(const k of ['hero','tool','advantage'])assert.notEqual(a[k],b[k],'back-to-back sites never share the '+k);}
});
test('the owner\'s answers shape the copy, count as a source for QA, and can rebuild a finished preview once a day',async()=>{
  const {rebuildWithAnswers}=await import('../src/offer.js');const {cleanAnswers}=await import('../src/offer-answers.js');
  assert.equal(cleanAnswers({why:'  ',other:'x'}),null);assert.deepEqual(cleanAnswers({why:' To help\n dentists ',bogus:'x'}),{why:'To help dentists'});
  const store=new Store(':memory:'),seen={copy:[],qa:[]};
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose,messages){
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    if(purpose==='Farmhouse home copy'){seen.copy.push(JSON.parse(messages[1].content).OWNER||null);return {};}
    if(purpose==='Farmhouse QA review'){seen.qa.push(JSON.parse(messages[1].content).SOURCES);return {pass:true,issues:[]};}
    return {};
  }};
  const slug='lens-fixture-'+process.pid,dir=path.join(WORK,slug);fs.rmSync(dir,{recursive:true,force:true});
  const page='<main>'+['top','services','calc','start','advantage','contact-cta','heroCanvas'].map(id=>`<section id="${id}">`).join('')+' word'.repeat(300)+'</main>';
  const fh=new FarmhouseBuilder(store,router,{...quiet,build:async()=>{fs.mkdirSync(path.join(dir,'out/desktop/img'),{recursive:true});fs.writeFileSync(path.join(dir,'out/desktop/index.html'),page);for(const f of ['hero.webp','start.webp','about.webp'])fs.writeFileSync(path.join(dir,'out/desktop/img',f),'x');return {passed:true,fails:[],warns:[],summary:[]};}});
  const now=new Date('2026-12-10T15:00:00Z'),{id}=requestSite(fh,store,{email:'owner@'+slug+'.example.com',domain:slug+'.example.com',visitor:'v3',answers:{why:'We started to help dentists stop losing patient files.'}},now);
  await fh.tick();
  let job=store.fhGet(id);assert.equal(job.state,'ready',job.error);
  assert.deepEqual(seen.copy[0],[{question:'Why did you start this business?',answer:'We started to help dentists stop losing patient files.'}],'the copywriter is given the owner\'s answer');
  assert.match(seen.qa[0],/^THE OWNER TOLD US THIS DIRECTLY[\s\S]*help dentists stop losing patient files/,'QA treats the answer as a source');
  assert.throws(()=>rebuildWithAnswers(store,job.token,{}),/at least one/);assert.throws(()=>rebuildWithAnswers(store,'nope',{why:'x'}),/not available/);
  job.delivered={id:'m',at:now.toISOString()};store.fhSave(job);
  const again=rebuildWithAnswers(store,job.token,{different:'We answer the phone ourselves.'},now);
  assert.equal(again.state,'queued');assert.equal(again.delivered,null,'the rebuilt preview is emailed again');assert.deepEqual(Object.keys(store.fhGet(id).request.answers),['different']);
  assert.throws(()=>rebuildWithAnswers(store,job.token,{why:'more'},now),/still being built/);
  fs.rmSync(path.join(dir,'copy-v2.json'),{force:true});await fh.tick();
  assert.equal(seen.copy.at(-1)[0].answer,'We answer the phone ourselves.');
  assert.throws(()=>rebuildWithAnswers(store,job.token,{why:'more'},now),/already rebuilding/,'one rebuild from answers per day');
  fs.rmSync(dir,{recursive:true,force:true});
});
test('the visual check sends screenshots to an image model, swaps a logo that does not show, and never blocks',async()=>{
  const store=new Store(':memory:'),calls=[];
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose,messages){
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    if(purpose==='Farmhouse QA review')return {pass:true,issues:[]};
    if(purpose==='Farmhouse visual check'){calls.push({model,images:messages[1].content.filter(p=>p.type==='image_url').length});return {issues:[{view:'desktop',kind:'logo',text:'The logo is a blank white box'},{view:'phone',kind:'overlap',text:'The headline overlaps the photo'},{kind:'photo'}]};}
    return {};
  }};
  const slug='vision-fixture-'+process.pid,dir=path.join(WORK,slug);fs.rmSync(dir,{recursive:true,force:true});
  const page='<main>'+['top','services','calc','start','advantage','contact-cta','heroCanvas'].map(id=>`<section id="${id}">`).join('')+' word'.repeat(300)+'</main>';
  const png=Buffer.alloc(40);png.writeUInt32BE(120,16);png.writeUInt32BE(44,20);let builds=0;
  const fh=new FarmhouseBuilder(store,router,{...quiet,
    models:async()=>[{id:'a/1',slot:1,usable:true,input:1,output:1,vision:true},{id:'b/2',slot:2,usable:true,input:1,output:1},{id:'c/3',slot:3,usable:true,input:1,output:1,vision:true}],
    research:async()=>({...researchFixture,images:[{role:'logo',url:'https://example.org/logo.png'}]}),
    fetcher:async url=>/logo\.png$/.test(url)?{url,type:'image/png',bytes:png}:{url:'https://example.org/',text:''},
    capture:async()=>[{name:'desktop',data:'data:image/jpeg;base64,AAAA'},{name:'phone',data:'data:image/jpeg;base64,BBBB'}],
    build:async()=>{builds++;fs.mkdirSync(path.join(dir,'out/desktop/img'),{recursive:true});fs.writeFileSync(path.join(dir,'out/desktop/index.html'),page);for(const f of ['hero.webp','start.webp','about.webp'])fs.writeFileSync(path.join(dir,'out/desktop/img',f),'x');return {passed:true,fails:[],warns:[],summary:[]};}});
  const {id}=requestSite(fh,store,{email:'owner@'+slug+'.example.com',domain:slug+'.example.com',visitor:'v2'});
  await fh.tick();
  const job=store.fhGet(id);assert.equal(job.state,'ready',job.error);assert.equal(deliverable(job),true,'visual findings never block a site');
  assert.deepEqual(calls,[{model:'c/3',images:2}],'the check uses an image model other than the builder');
  assert.equal(job.vision.issues.length,2,'a finding with no text is dropped');assert.deepEqual(job.vision.fixed,['logo']);assert.equal(builds,5,'rebuilt once with the lettermark, then two more designs, then the first design again');
  assert.deepEqual(job.options,[1,2,3],'the prospect gets three designs');for(const n of [2,3])assert.ok(fs.existsSync(path.join(dir,'options',String(n),'index.html')),`design ${n} is kept`);
  assert.ok(job.guesses.some(g=>/lettermark/.test(g)),'the prospect is told about the logo');
  const built=fs.readdirSync(path.join(dir,'src'),{recursive:true}).filter(f=>String(f).endsWith('.html'));
  assert.ok(built.length&&!built.some(f=>fs.readFileSync(path.join(dir,'src',String(f)),'utf8').includes('class="logo-real"')),'no page uses the downloaded logo any more');
  fs.rmSync(dir,{recursive:true,force:true});
});
// Three designs: an option that fails the build gates is left out, and only the options that exist are served.
test('a requested site comes with up to three designs; one that fails the gates is left out',async()=>{
  const store=new Store(':memory:');
  const router={extraModels:null,resume(){},cancel(){},async call(jobId,model,purpose){
    if(purpose==='Farmhouse company brief')return {name:'Fixture IT',facts,services:[],industries:[],vendors:[]};
    if(purpose==='Farmhouse site plan')return {services:[{name:'Managed IT'}],industries:[],faqs:[],steps:[],colors:{}};
    if(purpose==='Farmhouse QA review')return {pass:true,issues:[]};
    if(purpose==='Farmhouse visual check')return {issues:[]};
    return {};
  }};
  const slug='options-fixture-'+process.pid,dir=path.join(WORK,slug);fs.rmSync(dir,{recursive:true,force:true});
  const heroes=[];let builds=0;
  const fh=new FarmhouseBuilder(store,router,{...quiet,
    models:async()=>[{id:'a/1',slot:1,usable:true,input:1,output:1,vision:true}],
    research:async()=>researchFixture,fetcher:async url=>({url,text:''}),capture:async()=>[],
    build:async()=>{builds++;const html=fs.readFileSync(path.join(dir,'src/index.html'),'utf8');heroes.push(html);fs.mkdirSync(path.join(dir,'out/desktop'),{recursive:true});fs.writeFileSync(path.join(dir,'out/desktop/index.html'),'build '+builds);
      return builds===3?{passed:false,fails:['broken link'],warns:[],summary:[]}:{passed:true,fails:[],warns:[],summary:[]};}});
  const {id}=requestSite(fh,store,{email:'owner@'+slug+'.example.com',domain:slug+'.example.com',visitor:'v3'});
  await fh.tick();
  const job=store.fhGet(id);assert.equal(job.state,'ready',job.error);
  assert.equal(builds,4,'first design, two more, then the first again');
  assert.deepEqual(job.options,[1,2],'the design that failed its gates is left out');
  assert.notEqual(heroes[1],heroes[0],'the second design differs from the first');assert.equal(heroes[3],heroes[0],'the served site is the first design again');
  assert.equal(fs.readFileSync(path.join(dir,'options/2/index.html'),'utf8'),'build 2');assert.equal(fs.readFileSync(path.join(dir,'out/desktop/index.html'),'utf8'),'build 4');
  const {viewInfo:view}=await import('../src/offer.js');const info=view(store,job.token);assert.deepEqual(info.options,[`/fh/${job.token}/`,`/fh/${job.token}/option-2/`]);assert.equal(info.canRedesign,false,'no separate redesign once there is a choice');
  const {previewEmail}=await import('../src/offer.js');assert.match(previewEmail(job).text,/two designs to choose from/);
  assert.ok(job.why.length&&job.why.every(w=>typeof w==='string'),'the reasons for the site are recorded');assert.match(previewEmail(job).text,/Why we built it this way/);assert.equal(job.designs.length,3);assert.deepEqual(info.why,job.why);
  const {createServers}=await import('../src/server.js');
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse:{busy:false,tick(){}}});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));try{
    const base=`http://127.0.0.1:${app.admin.address().port}/fh/${job.token}`;
    assert.equal(await (await fetch(base+'/option-2/')).text(),'build 2');
    assert.equal(await (await fetch(base+'/')).text(),'build 4');
    assert.equal((await fetch(base+'/option-3/')).status,404,'a design that was left out is not served');
    assert.equal((await fetch(base+'/option-2',{redirect:'manual'})).status,302);
  }finally{app.admin.closeAllConnections();await app.close();}
  fs.rmSync(dir,{recursive:true,force:true});
});
// Leads and the preview landing page.
const {recordLead,notifyLeads,viewInfo,leads}=await import('../src/offer.js');
test('a lead is validated, stored, emailed once, and opening a preview is recorded once',async()=>{
  const store=new Store(':memory:'),token='ab'.repeat(24),now=new Date('2026-12-10T15:00:00Z');
  store.fhCreate({id:'11111111-1111-4111-8111-111111111111',token,slug:'lead-example-com',name:'Lead Example',domain:'lead.example.com',state:'ready',request:{email:'owner@lead.example.com'},events:[],preview:`/fh/${token}/`});
  assert.throws(()=>recordLead(store,{kind:'nope',name:'A',email:'a@b.co'}),/Unknown request/);
  assert.throws(()=>recordLead(store,{kind:'talk',name:'A',email:'bad'}),/valid email/);
  assert.throws(()=>recordLead(store,{kind:'talk',name:' ',email:'a@b.co'}),/your name/);
  const lead=recordLead(store,{kind:'upsell',item:'AEO and SEO',name:'Pat\nLee',email:'Pat@B.co',phone:'555',message:'hello',token,visitor:'v1'},now);
  assert.equal(lead.name,'Pat Lee');assert.equal(lead.email,'pat@b.co');assert.equal(lead.domain,'lead.example.com');
  for(let i=0;i<9;i++)recordLead(store,{kind:'talk',name:'Pat',email:'pat@b.co',visitor:'v1'},now);
  assert.throws(()=>recordLead(store,{kind:'talk',name:'Pat',email:'pat@b.co',visitor:'v1'},now),/limit for today/);
  assert.equal(viewInfo(store,'zz'),null);
  const info=viewInfo(store,token,now);assert.equal(info.domain,'lead.example.com');assert.equal(info.priceFrom,'$200');assert.deepEqual(info.founding,{price:'$100',total:100},'the first 100 customers get the founding price');
  process.env.OFFER_FOUNDING_SOLD='100';assert.equal(viewInfo(store,token,now).founding,null,'customer 101 pays the regular price');delete process.env.OFFER_FOUNDING_SOLD;assert.equal(info.preview,`/fh/${token}/`);assert.equal(info.buyUrl,'');
  viewInfo(store,token,now);assert.equal(leads(store).filter(l=>l.kind==='opened').length,1,'opening twice records one signal');
  const sent=[],mail=async(url,init)=>{sent.push(JSON.parse(init.body));return {ok:true,async json(){return {id:'m'};}};};
  assert.equal(await notifyLeads(store,mail),0,'nothing is emailed until OFFER_NOTIFY_EMAIL is set');assert.equal(leads(store).length,11);
  process.env.OFFER_NOTIFY_EMAIL='me@example.com';process.env.RESEND_API_KEY='re_test';process.env.RESEND_FROM='Sites <sites@example.com>';
  assert.equal(await notifyLeads(store,mail),11);assert.equal(await notifyLeads(store,mail),0,'each lead is emailed once');
  assert.deepEqual(sent[0].to,['me@example.com']);assert.equal(sent[0].reply_to,'pat@b.co');assert.match(sent[0].subject,/add-on \(lead\.example\.com\)/);assert.match(sent[0].text,/AEO and SEO[\s\S]*Phone: 555[\s\S]*hello/);
  delete process.env.OFFER_NOTIFY_EMAIL;delete process.env.RESEND_API_KEY;delete process.env.RESEND_FROM;
});

test('a company with a lot of website text still builds: long prompts are shortened to fit, short values stay whole',async()=>{
  const {fitPrompt,upperBound}=await import('../src/openrouter.js');
  const big={PROFILE:{name:'Fixture IT',facts:Array.from({length:24},(_,i)=>({text:'fact '+i,sourceUrl:'https://example.org/about'}))},SOURCES:Array.from({length:10},(_,i)=>({url:'https://example.org/'+i,text:'\u00e9"'.repeat(4000)}))};
  const messages=[{role:'system',content:'rules '.repeat(900)},{role:'user',content:JSON.stringify(big)}];
  assert.throws(()=>upperBound(messages,{input:1,output:1},16000),/too large/);
  const out=fitPrompt(messages,16000);upperBound(out,{input:1,output:1},16000);
  const data=JSON.parse(out[1].content);
  assert.equal(out[0].content,messages[0].content,'the instructions are untouched');assert.deepEqual(data.PROFILE,big.PROFILE);assert.equal(data.SOURCES.length,10);assert.ok(data.SOURCES[0].text.length>=1500);assert.ok(big.SOURCES[0].text.startsWith(data.SOURCES[0].text),'quotes can still be checked word for word');
  const small=[{role:'user',content:'{"a":1}'}];assert.equal(fitPrompt(small,1000),small);
});
test('a build the demo generator asked for resumes after a restart',()=>{
  const store=new Store(':memory:');
  store.fhCreate({token:'ab'.repeat(24),name:'N',events:[],id:'88888888-8888-4888-8888-888888888888',slug:'c',domain:'c.example.com',state:'writing',hub:true});
  const make=()=>new FarmhouseBuilder(store,{extraModels:null,resume(){},cancel(){},async call(){return {};}},{});
  make();assert.equal(store.fhGet('88888888-8888-4888-8888-888888888888').state,'queued');
  for(let i=0;i<3;i++){const j=store.fhGet('88888888-8888-4888-8888-888888888888');j.state='writing';store.fhSave(j);make();}
  assert.equal(store.fhGet('88888888-8888-4888-8888-888888888888').state,'failed','three times at most');
});
test('a headline never says "for" twice before the rotating word, and a phone number is easy to read',async()=>{
  const {renderSite,completeCopy}=await import('../src/farmhouse-render.js');const {buildTheme}=await import('../src/farmhouse-theme.js');const {readablePhone}=await import('../src/farmhouse.js');
  assert.equal(readablePhone('8886823113'),'(888) 682-3113');assert.equal(readablePhone('+18886823113'),'(888) 682-3113');assert.equal(readablePhone('859.219.2006'),'859.219.2006');assert.equal(readablePhone(''),'');
  const plan=validatePlan({services:[{name:'Managed IT'}],industries:[{name:'Manufacturing'},{name:'Healthcare'}],faqs:[],steps:[],colors:{}},researchFixture,[],{name:'Fixture IT',facts,services:[],industries:[],vendors:[]});
  const copy=completeCopy(plan,{home:{headline:'Connected data capture for',accent:'Connected data',rotatorWords:['manufacturing','federal civilian agencies','healthcare']}});
  assert.deepEqual(copy.home.rotator,['manufacturing','federal civilian agencies','healthcare'],'a rotating phrase is never cut short');
  const html=renderSite({plan,copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}}).files['index.html'];
  const h1=html.match(/<h1[\s\S]*?<\/h1>/)[0].replace(/<[^>]+>/g,'').replace(/\s+/g,' ');
  assert.ok(!/for for/.test(h1),h1);assert.match(h1,/Connected data capture/);
  for(const [line,want] of [['Technology that runs quietly','Technology that runs quietly for manufacturing'],['IT you do not have to think about','IT you do not have to think about'],['Your IT answer, built in','Your IT answer, built in']]){
    const c=completeCopy(plan,{home:{headline:line,accent:'IT',rotatorWords:['manufacturing','healthcare']}});
    assert.equal(renderSite({plan,copy:c,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}}).files['index.html'].match(/<h1[\s\S]*?<\/h1>/)[0].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim(),want);
  }
  const own=completeCopy(plan,{home:{headline:'IT support built for Kansas businesses',accent:'IT support',rotatorWords:['manufacturing','healthcare']}});
  const h1b=renderSite({plan,copy:own,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}}).files['index.html'].match(/<h1[\s\S]*?<\/h1>/)[0].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
  assert.equal(h1b,'IT support built for Kansas businesses');
});
test('several builds run side by side, never more than the limit, and one can be stopped alone',async()=>{
  delete process.env.FARMHOUSE_PARALLEL;const store=new Store(':memory:'),cancelled=[];let running=0,most=0;const gates=[];
  const fh=new FarmhouseBuilder(store,{extraModels:null,resume(){},cancel(id){cancelled.push(id);},async call(){return {};}},{});
  fh.run=async job=>{job.state='researching';store.fhSave(job);running++;most=Math.max(most,running);await new Promise(r=>gates.push(r));running--;job.state='ready';store.fhSave(job);};
  const jobs=fh.enqueue(Array.from({length:6},(_,i)=>({domain:`side${i}.example.com`})));
  const first=fh.tick();assert.equal(running,4);assert.equal(fh.busy,true);
  const again=fh.tick();assert.equal(running,4,'a second tick starts nothing over the limit');
  const active=jobs.find(j=>fh.active.has(j.id));fh.cancel(active.id);assert.deepEqual(cancelled,[active.id]);
  gates.splice(0).forEach(r=>r());await first;await again;
  const rest=fh.tick();assert.equal(running,2);gates.splice(0).forEach(r=>r());await rest;
  process.env.FARMHOUSE_PARALLEL='1';assert.equal(most,4);assert.equal(fh.busy,false);assert.ok(store.fhList().every(j=>j.state==='ready'));
});
