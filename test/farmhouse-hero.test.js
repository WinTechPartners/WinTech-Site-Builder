import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'hero-'));
const {freshHero,heroProblems,pictureProblems,exampleCode,tryHero}=await import('../src/farmhouse-hero.js');
const {sceneFile,sceneHero,savedHeroes,heroGallery,heroThumb,heroExists,readHero}=await import('../src/farmhouse-scene.js');
const {buildTheme,brandCss,FONT_PAIRS}=await import('../src/farmhouse-theme.js');
const {getBrowser,closeBrowser}=await import('../src/checks.js');

const plan={partnerName:'Harbor Point IT, LLC',services:[{name:'Cyber Security'}],industries:[{name:'Schools'}],address:{city:'Mobile',state:'AL'}};
const good={title:'Night watch',idea:'A guarded district.',hint:'Tap the shield.',about:'{name} guards a district.',code:exampleCode()};
const ok={problems:[],views:[{name:'a',data:'data:image/jpeg;base64,AAAA'},{name:'b',data:'data:image/jpeg;base64,BBBB'}]};
const model={id:'x/strong',input:1,output:5};
const run=(answers,extra={})=>{
  const events=[],calls=[];
  return freshHero({id:'j',domain:'harbor.example'},plan,{model,judges:['a/eyes'],store:{budget:()=>({remaining:extra.left??5})},page:async id=>id,attempt:extra.attempt||(async()=>ok),event:(p,d)=>events.push(p+': '+d),
    router:{async call(job,id,purpose,messages){calls.push({purpose,messages});const a=answers.shift();if(a instanceof Error)throw a;return a;}}}).then(id=>({id,events,calls}));
};
test('a hero that passes joins the gallery and can open any site',async()=>{
  const {id,calls}=await run([good,{score:9,problems:[]}]);
  assert.match(id,/^fresh-[a-f0-9]{12}$/);assert.deepEqual(savedHeroes().map(h=>h.id),[id]);assert.ok(heroExists(id));
  assert.equal(heroGallery().length,5);assert.equal(heroGallery()[4].madeFor,'harbor.example');assert.ok(heroThumb(id).length&&heroThumb('town').length);
  assert.ok(sceneFile({...plan,scene:id},0).includes('HeroKit'));
  const other=sceneHero({...plan,partnerName:'Other & Co',scene:id},buildTheme({primary:'#1d4e89'}),0,'<h1>Hi</h1>','');assert.ok(other.includes('Other &amp; Co guards a district.')&&other.includes('Tap the shield.'));
  const brief=JSON.parse(calls[0].messages[1].content);assert.equal(brief.ALREADY_USED.length,4);
  assert.equal(JSON.parse((await run([good,{score:9}])).calls[0].messages[1].content).ALREADY_USED.length,5,'the next partner is told what has been used');
});
test('a weak hero gets one chance to improve, then the site falls back and nothing is kept',async()=>{
  const before=savedHeroes().length,{id,calls,events}=await run([good,{score:5,problems:['Too plain.']},good,{score:6,problems:[]}]);
  assert.equal(id,null);assert.equal(savedHeroes().length,before);assert.equal(fs.readdirSync(path.join(process.env.DATA_DIR,'farmhouse-heroes')).length,before);
  assert.ok(calls[2].messages.at(-1).content.includes('Too plain.'));assert.ok(events.at(-1).includes('6 out of 10'));
  const fixed=await run([{...good,code:'fetch("/x")'},good,{score:8}]);assert.ok(fixed.id,'a rejected draft can be repaired');
});
test('a hero never spends what the later checks need',async()=>{
  const {id,calls,events}=await run([good],{left:.2});assert.equal(id,null);assert.equal(calls.length,0);assert.match(events[0],/kept for its checks/);
});
test('code that reaches outside the scene, does not parse, or fixes the partner name is sent back',()=>{
  assert.deepEqual(heroProblems(good,plan),[]);
  const bad=code=>heroProblems({...good,code:good.code+code},plan).join(' ');
  for(const code of ['document.title','new TextureLoader()','({}).constructor','setTimeout(()=>{},1)','import("x")'])assert.match(bad(';'+code),/not available/,code);
  assert.match(bad(';let 1'),/does not parse/);assert.match(bad(';run()'),/exactly once/);assert.match(bad(';tell("Harbor Point IT")'),/fixed text/);
});
test('the picture check catches empty, still, washed out and unreadable scenes',()=>{
  const shot=(f,more={})=>({light:Array.from({length:100},(_,i)=>f(i)),ms:1,load:{calls:20,triangles:1000},bright:0,...more});
  assert.deepEqual(pictureProblems('Phone',[shot(i=>i),shot(i=>i+3)]),[]);
  assert.match(pictureProblems('Phone',[shot(()=>1),shot(()=>1)]).join(' '),/empty.*nothing visible moves/);
  assert.match(pictureProblems('Phone',[shot(()=>200)]).join(' '),/washed out/);
  assert.match(pictureProblems('Phone',[shot(i=>i,{bright:.5,ms:20,load:{calls:900,triangles:9e6}})]).join(' '),/headline.*too slow.*too heavy/);
});
test('a real browser runs a scene written to the brief, and reports one that breaks',async t=>{
  let browser;try{browser=await getBrowser();}catch(e){return t.skip('no browser here: '+e.message);}
  try{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hero-page-')),theme=buildTheme({primary:'#1d4e89'}),heroes=path.join(process.env.DATA_DIR,'farmhouse-heroes');
    const page=(id,code)=>{fs.writeFileSync(path.join(heroes,id+'.json'),JSON.stringify({...good,id,code,state:'trying'}));const p={...plan,scene:id},at=path.join(dir,id);fs.mkdirSync(at);
      fs.writeFileSync(path.join(at,'scene.js'),sceneFile(p,0));fs.writeFileSync(path.join(at,'index.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${fs.readFileSync(new URL('../farmhouse/template/src/base.css',import.meta.url),'utf8')}${brandCss(theme,plan.partnerName,FONT_PAIRS[0])}</style>${sceneHero(p,theme,0,'<h1>We keep Mobile working</h1><p>Plain words.</p>','').replaceAll('{{P}}','')}`);return path.join(at,'index.html');};
    const [fine,broken]=[await tryHero(page('fresh-aaaaaaaaaaaa',good.code),browser),await tryHero(page('fresh-bbbbbbbbbbbb','run(()=>{throw new Error("no idea")})'),browser)];
    if(/WebGL/.test(fine.problems.join(' ')))return t.skip('this browser has no WebGL: '+fine.problems[0]);
    assert.deepEqual(fine.problems,[]);assert.equal(fine.views.length,4);if(process.env.HERO_SHOTS)fine.views.forEach((v,i)=>fs.writeFileSync(path.join(process.env.HERO_SHOTS,`v${i}.jpg`),Buffer.from(v.data.split(',')[1],'base64')));
    assert.match(broken.problems.join(' '),/did not start.*no idea/);assert.equal(readHero('fresh-aaaaaaaaaaaa').state,'trying');
  }finally{await closeBrowser();}
});
test('a finished site can be moved to another hero from the gallery, and nothing else can',async()=>{
  const {Store}=await import('../src/store.js'),{createServers}=await import('../src/server.js');
  const store=new Store(':memory:'),id=crypto.randomUUID();let ticks=0;
  store.fhCreate({id,slug:'x',token:'t',domain:'x.example',state:'ready',qa:{passed:true},design:{hero:0},events:[]});
  process.env.STUDIO_ADMIN_TOKEN||='t'.repeat(40);
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse:{busy:false,tick(){ticks++;}}});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));
  try{
    const at='http://127.0.0.1:'+app.admin.address().port,token=JSON.parse((await(await fetch(at+'/farmhouse')).text()).match(/LOCAL_TOKEN=("[^"]*"|null)/)[1]);
    const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'},post=hero=>fetch(`${at}/api/farmhouse/${id}/hero`,{method:'POST',headers,body:JSON.stringify({hero})});
    const list=await(await fetch(at+'/api/farmhouse/heroes',{headers})).json();assert.ok(list.length>=4&&list.every(h=>h.title&&!h.code));
    const thumb=await fetch(at+'/hero-thumb/town.jpg');assert.equal(thumb.headers.get('content-type'),'image/jpeg');
    assert.equal((await post('../../x')).status,400);assert.equal((await post('constructor')).status,400);assert.equal(ticks,0);
    assert.equal((await post('swarm')).status,202);const job=store.fhGet(id);assert.deepEqual([job.hero,job.refresh,job.state,ticks],['swarm',true,'queued',1]);
    assert.equal((await post('town')).status,409);
  }finally{await app.close();}
});
