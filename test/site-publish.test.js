import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../src/store.js';
import {reconcile,publishSite,registry,sha} from '../src/site-publish.js';

const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'sp-'));
const git=(cwd,...a)=>execFileSync('git',a,{cwd,encoding:'utf8'}).trim();
const files=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Buffer.from(v)]));

test('reconcile writes new files and updates ones nobody touched',()=>{
  const repo=tmp(),v1=files({'index.html':'one','a/page.html':'p1'});
  const r1=reconcile({repoDir:repo,generated:v1});
  assert.deepEqual(r1.written.sort(),['a/page.html','index.html']);
  const r2=reconcile({repoDir:repo,generated:files({'index.html':'two','a/page.html':'p1'}),manifest:r1.manifest});
  assert.deepEqual(r2.written,['index.html']);assert.equal(fs.readFileSync(path.join(repo,'index.html'),'utf8'),'two');
});

test('a fix written by someone else survives a regenerate, and is reported',()=>{
  const repo=tmp(),r1=reconcile({repoDir:repo,generated:files({'index.html':'v1','llms.txt':'old'})});
  fs.writeFileSync(path.join(repo,'index.html'),'v1 + schema fix by scanner');
  fs.writeFileSync(path.join(repo,'robots.txt'),'User-agent: *\nAllow: /\n'); // added by a fix, unknown to the generator
  const r2=reconcile({repoDir:repo,generated:files({'index.html':'v2','llms.txt':'new'}),manifest:r1.manifest});
  assert.equal(fs.readFileSync(path.join(repo,'index.html'),'utf8'),'v1 + schema fix by scanner');
  assert.equal(fs.readFileSync(path.join(repo,'llms.txt'),'utf8'),'new');
  assert.deepEqual(r2.preserved,['index.html']);
  assert.ok(fs.existsSync(path.join(repo,'robots.txt')));
});

test('a fix file the generator later also produces is kept, not overwritten',()=>{
  const repo=tmp();fs.writeFileSync(path.join(repo,'robots.txt'),'fixed');
  const r=reconcile({repoDir:repo,generated:files({'robots.txt':'generated'}),manifest:{}});
  assert.deepEqual(r.preserved,['robots.txt']);assert.equal(fs.readFileSync(path.join(repo,'robots.txt'),'utf8'),'fixed');
});

test('files the generator dropped are removed only if untouched',()=>{
  const repo=tmp(),r1=reconcile({repoDir:repo,generated:files({'index.html':'x','old.html':'o','edited.html':'e'})});
  fs.writeFileSync(path.join(repo,'edited.html'),'customer edit');
  const r2=reconcile({repoDir:repo,generated:files({'index.html':'x'}),manifest:r1.manifest});
  assert.deepEqual(r2.removed,['old.html']);assert.deepEqual(r2.preserved,['edited.html']);
});

test('go-live pushes the site, later fixes survive a republish, and the registry lists the site',async()=>{
  const bare=tmp();git(bare,'init','--quiet','--bare','-b','main');
  const source=tmp();fs.writeFileSync(path.join(source,'index.html'),'<h1>Acme</h1>');fs.writeFileSync(path.join(source,'llms.txt'),'v1');
  const store=new Store(':memory:');
  const job={id:'11111111-1111-4111-8111-111111111111',slug:'acme',domain:'www.acme.com',state:'approved',events:[],request:{email:'owner@acme.com'}};
  store.fhCreate(job);
  const forge={ensureRepo:async()=>({fullName:'WinTechPartners/site-acme',remote:bare})};
  const host={calls:[],ensureSite:async function(a){this.calls.push(a);return {serviceId:'svc1',dns:[{host:'acme.com',type:'CNAME',name:'@',value:'x.up.railway.app'}]};}};
  const out=await publishSite(store,job,{forge,host,source});
  assert.equal(out.repo,'WinTechPartners/site-acme');assert.equal(host.calls[0].domain,'acme.com');assert.equal(job.site.serviceId,'svc1');
  const clone=tmp();git(clone,'clone','--quiet',bare,'.');
  assert.equal(fs.readFileSync(path.join(clone,'index.html'),'utf8'),'<h1>Acme</h1>');
  // a scanner fix lands in the repo, then Site Builder regenerates
  git(clone,'config','user.email','x@x');git(clone,'config','user.name','x');
  fs.writeFileSync(path.join(clone,'index.html'),'<h1>Acme</h1><script type="application/ld+json">{}</script>');fs.writeFileSync(path.join(clone,'robots.txt'),'ok');
  git(clone,'add','-A');git(clone,'commit','--quiet','-m','fix');git(clone,'push','--quiet','origin','main');
  fs.writeFileSync(path.join(source,'llms.txt'),'v2');
  const again=await publishSite(store,job,{forge,host,source});
  const check=tmp();git(check,'clone','--quiet',bare,'.');
  assert.match(fs.readFileSync(path.join(check,'index.html'),'utf8'),/ld\+json/);
  assert.equal(fs.readFileSync(path.join(check,'llms.txt'),'utf8'),'v2');
  assert.equal(fs.readFileSync(path.join(check,'robots.txt'),'utf8'),'ok');
  assert.deepEqual(again.preserved,['index.html']);assert.equal(host.calls[1].serviceId,'svc1');
  assert.deepEqual(registry(store),[{domain:'acme.com',repo:'WinTechPartners/site-acme',branch:'main',dir:'',route:'github',contact:'owner@acme.com',liveAt:job.site.liveAt}]);
});

test('a site that has not passed the gates cannot go live',async()=>{
  const store=new Store(':memory:');
  await assert.rejects(()=>publishSite(store,{state:'failed',slug:'x',domain:'x.com',events:[]},{forge:{},host:null,source:tmp()}),/passed the build gates/);
});

test('railwayHost creates the Website service with the CLI once, then connects the repo and domains',async()=>{
  const {railwayHost}=await import('../src/site-publish.js');
  const gqlCalls=[],cli=[];let created=false;
  const fetcher=async(url,{body})=>{const b=JSON.parse(body);gqlCalls.push(b.query.split('(')[0].trim()+':'+(b.query.match(/(serviceConnect|customDomainCreate|project)\b/)||[])[0]);
    let data={};
    if(/project\(id/.test(b.query))data={project:{services:{edges:created?[{node:{id:'svc9',name:'site-acme'}}]:[]}}};
    if(/serviceConnect/.test(b.query))data={serviceConnect:{id:'svc9'}};
    if(/customDomainCreate/.test(b.query))data={customDomainCreate:{id:'d',domain:b.variables.input.domain,status:{dnsRecords:[{hostlabel:'@',recordType:'CNAME',requiredValue:'x.up.railway.app'}]}}};
    return {ok:true,json:async()=>({data})};};
  const runner=(file,args)=>{cli.push([file,...args]);created=true;return '';};
  const host=railwayHost({token:'t',projectId:'p',environmentId:'e',fetcher,runner,cli:'railway'});
  const out=await host.ensureSite({slug:'acme',repo:'WinTechPartners/site-acme',domain:'acme.com',files:{'index.html':Buffer.from('x')}});
  assert.deepEqual(cli[0].slice(0,3),['railway','up','--website']);assert.ok(cli[0].includes('site-acme'));
  assert.equal(out.serviceId,'svc9');assert.equal(out.dns.length,2);
  assert.ok(gqlCalls.some(c=>/serviceConnect/.test(c)));
  // second call: the service exists, so the CLI is not run again
  cli.length=0;await host.ensureSite({slug:'acme',repo:'WinTechPartners/site-acme',domain:'acme.com',serviceId:'svc9'});
  assert.equal(cli.length,0);
});

test('the registry accepts its own read-only token but not a wrong one, and nothing else',async()=>{
  const {createServers}=await import('../src/server.js');
  process.env.REGISTRY_TOKEN='r'.repeat(32);
  const store=new Store(':memory:');
  const app=createServers({store});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.admin.address().port;
  const get=(p,t)=>fetch(base+p,{headers:{authorization:'Bearer '+t}});
  assert.equal((await get('/api/sites/registry','r'.repeat(32))).status,200);
  assert.equal((await get('/api/sites/registry','x'.repeat(32))).status,401);
  assert.equal((await get('/api/jobs','r'.repeat(32))).status,401);
  delete process.env.REGISTRY_TOKEN;
  await app.close();
});
