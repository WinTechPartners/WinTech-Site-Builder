// A hero written fresh for one partner. A strong model writes the scene, code checks and a real browser try it on a computer and a phone,
// and a vision model judges the pictures. A scene that passes is saved to the gallery; one that does not is dropped, and the site opens on
// a gallery scene instead. This never stops a build.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {getBrowser} from './checks.js';
import {upperBound} from './openrouter.js';
import {GALLERY,HEROES,savedHeroes,sceneShapes,shortName,townPlaces} from './farmhouse-scene.js';

const EXAMPLE=path.join(path.dirname(fileURLToPath(import.meta.url)),'../farmhouse/hero/shield.js');
// A finished scene is about 10 KB of code (the shield is 10,137 bytes), so 14,000 tokens leaves room to think. The cost bound reserves all of it.
export const HERO_TOKENS=14000;
// Kept back from the site's budget for the QA review, repairs and visual check that come after the hero.
const RESERVE=.12;
const PASS=8;
export const heroModelId=(env=process.env)=>String(env.FARMHOUSE_HERO_MODEL||'').trim();

export const exampleCode=()=>fs.readFileSync(EXAMPLE,'utf8').split('\n').filter(l=>!/^(import|\/\/)/.test(l)).join('\n').replaceAll('D.name','NAME');
export const heroSystem=()=>`You are a creative director and a graphics programmer. You write the moving opening of one IT company's website: a real-time 3D scene that makes a business owner stop and say "Damn, that's cool", and that shows what the company does without a word being read.

THE IDEA
Start from the partner: its services, the customers it serves, and where it works. Find one strong picture that could only belong to a company like this. It must tell a small story that loops: something is at risk or not working, the partner acts, and it is better. It must use none of the ideas under ALREADY_USED, and no globe, no drifting dots joined by lines, no floating cubes, no circuit board, no matrix rain.

THE CRAFT
Dark, cinematic and rich: real depth, one clear subject, light that means something, the BRAND color as the main light and warm light as its partner. Everything moves with intent. Big things move slowly, small things quickly. The headline sits over one side, so keep that side dark and quiet: the camera is already shifted so that the point you look at lands on the free side. On a phone the scene sits below the text.
The visitor can play: move() answers the pointer, tap() starts something worth seeing.

THE CODE
Plain JavaScript for the body of a function. No import, no export, no comments. These names are in scope and nothing else is: THREE (three.js 0.188, core only), NAME, PLACES (array of {n:"School",s:"The school"}), SERVICES (array of strings), BRAND and SOFT (THREE.Color), LAYOUT ("left", "right" or "center"), rnd() (seeded 0 to 1), tell(text,cls,step) (the caption; cls "ok" or "off" or ""; step 0 to 3 only for a story with four steps), dot() (a soft round glow texture), canvasTexture(w,h,paint) (paint gets a 2D context), run.
Call run(build,{glow:[strength,radius,threshold]}) exactly once. build({scene,cam,phone,reduce}) returns:
{step(dt,T) moves everything; frame(cam,phone,W,H) sets cam.fov and distances; look(cam,phone,T) places the camera before every picture; move(ray,pt); tap(ray,pt); labels: array of {at:Vector3, said:"text", now(){return "on", "ok", "off" or ""}}; warm: steps to run before a still picture; after: steps to run after a tap on a still picture}
The base code owns the renderer, the glow, the size, the loop, the Pause button and the labels. There is no page, window, timer, network, image file or loader. step() is the only clock.
Light it yourself with ShaderMaterial or MeshBasicMaterial, or add lights for MeshStandardMaterial. In shaders keep exp() and pow() inputs in range so nothing turns black or white. Glow adds up, so keep most colors under 0.6.
Limits: 250 draw calls, 400,000 triangles, 4 ms of JavaScript per step. Use InstancedMesh for many things. Dispose of what you remove. Never write the partner's name, a customer or a place as fixed text: read NAME, PLACES and SERVICES, because the scene is reused for other partners.
Words shown to visitors are plain and true: no numbers, no promises, no dashes used as punctuation.

EXAMPLE, one that is already used. Match its finish, not its idea:
${exampleCode()}

Return JSON only: {"title":"two or three words","idea":"the picture and its story in one or two sentences","hint":"what the visitor can do, one short sentence","about":"what the scene shows, for someone who cannot see it, one sentence, with {name} where the partner's name goes","code":"the JavaScript"}`;

const JUDGE_SYSTEM=`You judge the moving opening of an IT company's website from still pictures: a computer at two moments, a computer just after a visitor tapped the scene, and a phone. The images are small, so never report blur or small text. Be a demanding creative director. 10 is a scene people send to a friend. 8 is striking, clear and finished. 6 is competent but forgettable. 4 or less is broken, empty, muddled, or plain shapes with nothing to look at.
Mark down: no clear subject, large flat or empty areas, washed out or too dark to see, the headline hard to read, the scene cut off on the phone, or a picture that says nothing about the idea.
Return JSON only: {"score":7,"problems":["what to change, in one plain sentence"]}`;

const clean=(s,n)=>String(s||'').replace(/[\u2013\u2014]/g,',').replace(/\s+/g,' ').trim().slice(0,n);
// The scene already runs without access to the page (see freshScene in farmhouse-scene.js) under a policy that blocks every network call.
// This catches code that tries to reach them, so a broken idea costs a repair and not a dead hero.
const BANNED=/\b(document|window|globalThis|navigator|location|localStorage|sessionStorage|indexedDB|cookie|fetch|XMLHttpRequest|WebSocket|EventSource|Worker|importScripts|eval|Function|constructor|__proto__|ownerDocument|domElement|innerHTML|setTimeout|setInterval|requestAnimationFrame|addEventListener|postMessage|HeroKit|\w*Loader)\b|\bimport\b|\bexport\b|data:image|https?:/;
export function heroProblems(value,plan){
  const out=[],code=typeof value?.code==='string'?value.code:'';
  for(const k of ['title','idea','hint','about'])if(!clean(value?.[k],9))out.push(`"${k}" is missing.`);
  if(code.length<1500)out.push('"code" is missing or too short to be a finished scene.');
  if(code.length>60000)out.push('"code" is over 60,000 characters.');
  const hit=code.match(BANNED);if(hit)out.push(`The code uses "${hit[0]}", which is not available.`);
  if((code.match(/\brun\s*\(/g)||[]).length!==1)out.push('run() must be called exactly once.');
  const name=shortName(plan.partnerName);
  if(name.length>3&&(code+value?.idea+value?.hint+value?.about).includes(name))out.push('The partner name is written as fixed text. Use NAME in the code and {name} in "about".');
  if(!out.length)try{new Function('"use strict";'+code);}catch(e){out.push('The code does not parse: '+e.message);}
  return out;
}

// Runs in the page. It advances the scene, draws it, and measures the picture.
/* c8 ignore start */
const probe=(seconds,tap)=>{
  const S=window.__scene,canvas=document.getElementById('scene'),hero=canvas.closest('.hero'),box=hero.getBoundingClientRect(),copy=document.querySelector('.scene-copy').getBoundingClientRect();
  if(tap)S.tap(0,-.1);
  const steps=Math.round(seconds*30),t=performance.now();for(let i=0;i<steps;i++)S.step(1/30);const ms=(performance.now()-t)/steps;
  const load=S.draw(true),w=96,h=Math.round(96*box.height/box.width),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.drawImage(canvas,0,0,w,h);const d=x.getImageData(0,0,w,h).data,light=[];
  for(let i=0;i<d.length;i+=4)light.push(Math.round(d[i]*.21+d[i+1]*.72+d[i+2]*.07));
  let bright=0,under=0;const inside=(v,a,b)=>v>=a&&v<=b;
  light.forEach((l,i)=>{const X=(i%w)/w*box.width+box.left,Y=Math.floor(i/w)/h*box.height+box.top;if(inside(X,copy.left,copy.right)&&inside(Y,copy.top,copy.bottom)){under++;if(l>150)bright++;}});
  return {light,ms,load,bright:under?bright/under:0};
};
/* c8 ignore stop */
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,spread=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)));},change=(a,b)=>mean(a.map((v,i)=>Math.abs(v-b[i])));
export function pictureProblems(view,shots){
  const out=[],lit=shots.map(s=>s.light);
  if(lit.some(l=>mean(l)>120))out.push(`${view}: the picture is washed out.`);
  if(lit.every(l=>mean(l)<3||spread(l)<5))out.push(`${view}: the picture is empty or almost black.`);
  if(lit.length>1&&change(lit[0],lit[1])<.4)out.push(`${view}: nothing visible moves.`);
  if(shots.some(s=>s.bright>.12))out.push(`${view}: bright parts of the scene sit behind the headline and make it hard to read.`);
  if(shots.some(s=>s.ms>8))out.push(`${view}: step() takes ${Math.max(...shots.map(s=>s.ms)).toFixed(1)} ms, which is too slow.`);
  if(shots.some(s=>s.load.calls>400||s.load.triangles>700000))out.push(`${view}: too heavy, ${Math.max(...shots.map(s=>s.load.calls))} draw calls and ${Math.max(...shots.map(s=>s.load.triangles))} triangles.`);
  return out;
}
// Opens the built home page on both screens. Returns what is wrong and the pictures for the judge.
export async function tryHero(file,browser){
  browser||=await getBrowser();const problems=[],views=[];
  for(const [name,width,height,scale] of [['Computer',1280,760,.55],['Phone',390,800,.8]]){
    const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e.message).slice(0,300)));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text().slice(0,500));});
    try{
      await page.setViewport({width,height,deviceScaleFactor:scale,isMobile:name==='Phone'});
      await page.goto(pathToFileURL(file).href+'#scene-test',{waitUntil:'load',timeout:15000});
      if(!await page.evaluate(()=>Boolean(window.__scene))){problems.push(`${name}: the scene did not start. ${errors.join(' ')||'run() returned nothing usable.'}`);continue;}
      await page.addStyleTag({content:'.cookie,#cookie,[class*=cookie]{display:none!important}'});
      const shots=[];
      for(const [seconds,tap,label] of name==='Phone'?[[5,false,'phone'],[3,false,'']]:[[5,false,'computer, early'],[4,false,'computer, later'],[1.2,true,'computer, just after a tap']]){
        shots.push(await page.evaluate(probe,seconds,tap));
        if(!label)continue;
        await new Promise(r=>setTimeout(r,500));
        for(const quality of [70,50,35,20]){const data='data:image/jpeg;base64,'+Buffer.from(await page.screenshot({type:'jpeg',quality})).toString('base64');if(data.length<=30000){views.push({name:label,data});break;}}
      }
      problems.push(...errors.slice(0,3).map(e=>`${name}: ${e}`),...pictureProblems(name,shots));
    }catch(e){problems.push(`${name}: the scene stopped the page. ${[e.message,...errors].join(' ').slice(0,400)}`);}
    finally{await Promise.race([page.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);}
  }
  return {problems,views};
}

const judged=value=>({score:Math.max(0,Math.min(10,Number(value?.score)||0)),problems:(Array.isArray(value?.problems)?value.problems:[]).map(p=>clean(p,240)).filter(Boolean).slice(0,6)});
// deps: router, store, model (entry with prices), judges (vision model ids), page(sceneId) builds the home page and returns its file, attempt(file), event(phase,detail)
export async function freshHero(job,plan,{router,store,model,judges,page,attempt=tryHero,event}){
  if(!judges.length){event('Fresh hero skipped','No configured model can look at pictures');return null;}
  const past=savedHeroes().slice(-14).map(h=>`${h.title}: ${h.idea}`);
  const brief={PARTNER:{services:plan.services.map(s=>s.name),customers:plan.industries.map(i=>i.name),town:[plan.address?.city,plan.address?.state].filter(Boolean).join(', '),PLACES:townPlaces(plan.industries),SERVICES:sceneShapes(plan.services).map(s=>s.n)},ALREADY_USED:[...Object.entries(GALLERY).map(([k,g])=>`${k}: ${g.about('the partner','its customers')}`),...past]};
  let messages=[{role:'system',content:heroSystem()},{role:'user',content:JSON.stringify(brief)}],best=0;
  for(let round=0;round<2;round++){
    const most=upperBound(messages,model,HERO_TOKENS)/1e6,left=store.budget(job.id).remaining;
    if(left<most+RESERVE){event('Fresh hero stopped',`It could cost up to $${most.toFixed(2)} and the site has $${left.toFixed(2)} left, with $${RESERVE.toFixed(2)} kept for its checks`);return null;}
    event(round?'Improving the hero':'Writing a fresh hero',model.id);
    const value=await router.call(job.id,model.id,'Farmhouse hero scene',messages,HERO_TOKENS);
    let problems=heroProblems(value,plan),views=[],id='';
    if(!problems.length){
      id='fresh-'+crypto.randomBytes(6).toString('hex');
      const hero={id,title:clean(value.title,40),idea:clean(value.idea,400),hint:clean(value.hint,90),about:clean(value.about,240),code:value.code,madeFor:job.domain,model:model.id,at:new Date().toISOString(),state:'trying'};
      fs.mkdirSync(HEROES,{recursive:true});const file=path.join(HEROES,id+'.json'),save=()=>fs.writeFileSync(file,JSON.stringify(hero));save();
      let kept=false;
      try{
        ({problems,views}=await attempt(await page(id)));
        if(!problems.length){
          event('Judging the hero',hero.title);let verdict=null,last;
          for(const judge of judges.slice(0,2))try{verdict=judged(await router.call(job.id,judge,'Farmhouse hero review',[{role:'system',content:JUDGE_SYSTEM},{role:'user',content:[{type:'text',text:'The idea: '+hero.idea},...views.flatMap(v=>[{type:'text',text:v.name},{type:'image_url',image_url:{url:v.data,detail:'low'}}])]}],1200));break;}catch(e){last=e;if(/BUDGET_CAP|CANCELLED|BILLING_ANOMALY/.test(e.message))throw e;}
          if(!verdict)throw last;
          best=Math.max(best,verdict.score);
          if(verdict.score>=PASS){Object.assign(hero,{state:'ready',score:verdict.score,thumb:views[1]?.data||views[0]?.data||''});save();kept=true;event('Fresh hero ready',`${hero.title}, ${verdict.score} out of 10. ${hero.idea}`);return id;}
          problems=[`A reviewer scored it ${verdict.score} out of 10. It needs ${PASS}.`,...verdict.problems];
        }
      }finally{if(!kept)fs.rmSync(file,{force:true});}
    }
    event('Hero needs work',problems.join(' | '));
    messages=[...messages.slice(0,2),{role:'assistant',content:JSON.stringify(value)},{role:'user',content:'It was tried in a browser. Fix every point below, keep what works, and return the whole JSON again.\n'+problems.map(p=>'- '+p).join('\n')}];
  }
  event('Fresh hero not used',`The best score was ${best} out of 10, so the site opens on a gallery hero`);return null;
}
