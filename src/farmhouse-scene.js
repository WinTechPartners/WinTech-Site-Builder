// The moving opening of a Farmhouse home page. The gallery holds several scenes; each partner is dealt a different one for every hero version.
// This file picks the scene and its words, places and colors for one partner. The scenes are in farmhouse/hero, shipped as template/scenes/<name>.js.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DATA} from './config.js';
import {hexToHsl,hslToHex} from './farmhouse-theme.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// [words in the partner's industry names, building shape, label, how the caption names it]. The first match wins.
const SCENES_DIR=path.join(path.dirname(fileURLToPath(import.meta.url)),'../farmhouse/template/scenes');
// Heroes written for one partner and kept for everyone (src/farmhouse-hero.js), one JSON file each.
export const HEROES=path.join(DATA,'farmhouse-heroes');
export const isFresh=id=>/^fresh-[a-f0-9]{12}$/.test(id||'');
export const readHero=id=>{if(!isFresh(id))return null;try{return JSON.parse(fs.readFileSync(path.join(HEROES,id+'.json'),'utf8'));}catch{return null;}};
export const savedHeroes=()=>{let names=[];try{names=fs.readdirSync(HEROES);}catch{return [];}return names.map(n=>readHero(n.replace(/\.json$/,''))).filter(h=>h?.state==='ready').sort((a,b)=>a.at<b.at?-1:1);};
export const heroExists=id=>Boolean(Object.hasOwn(GALLERY,id||'')||readHero(id));
const PLACES=[
  [/librar/i,'columns','Library','The library'],
  [/school|educat|k-?12|college|universit|district/i,'school','School','The school'],
  [/dent(al|ist)/i,'clinic','Dental office','The dental office'],
  [/veterin|animal/i,'clinic','Vet clinic','The vet clinic'],
  [/health|medic|clinic|hospital|physician|patient/i,'clinic','Clinic','The clinic'],
  [/govern|municip|public sector|\bcity\b|\bcount(y|ies)\b/i,'hall','City Hall','City Hall'],
  [/non-?profit|charit/i,'low','Non-profit','The non-profit'],
  [/church|faith|worship|ministr/i,'church','Church','The church'],
  [/manufactur|industrial|factor(y|ies)/i,'plant','Factory','The factory'],
  [/warehous|logistic|distribut|transport|freight/i,'plant','Warehouse','The warehouse'],
  [/\boil\b|\bgas\b|energy|utilit/i,'plant','Energy company','The energy company'],
  [/construct|contractor|builder/i,'low','Construction office','The construction office'],
  [/engineer|architect/i,'tower','Engineering firm','The engineering firm'],
  [/legal|\blaw\b|attorney/i,'columns','Law firm','The law firm'],
  [/account|\bcpa\b|\btax\b/i,'tower','Accounting firm','The accounting firm'],
  [/insur/i,'tower','Insurance office','The insurance office'],
  [/bank|credit union|financ|invest|wealth/i,'columns','Financial office','The financial office'],
  [/real estate|propert|title compan/i,'low','Real estate office','The real estate office'],
  [/hotel|hospitality|resort/i,'tower','Hotel','The hotel'],
  [/restaurant|food|dining/i,'shop','Restaurant','The restaurant'],
  [/retail|store|shop|e-?commerce/i,'shop','Shop','The shop'],
  [/auto|dealer/i,'shop','Car dealership','The car dealership'],
  [/farm|agricult|ranch/i,'plant','Farm office','The farm office'],
  [/small|local|business|smb|professional|enterprise/i,'tower','Local business','The local business']];
const FILL=[PLACES.at(-1),[null,'low','Main office','The main office'],[null,'shop','Branch office','The branch office']];
// Up to five places, each once, from the industries the partner itself names. Plain offices fill in when fewer than three match.
export function townPlaces(industries=[]){
  const out=[],add=p=>{if(out.length<5&&!out.some(o=>o.n===p[2]))out.push({k:p[1],n:p[2],s:p[3]});};
  for(const x of industries){const p=PLACES.find(([re])=>re.test(x.name));if(p)add(p);}
  for(const p of FILL)if(out.length<3)add(p);
  return out;
}
// The light that runs through the town is the partner's own color, lifted until it glows on a dark street.
export function townColor(theme){
  const [h,s,l]=hexToHsl(theme.primary);
  return s<18?'#7db4ff':hslToHex(h,Math.max(s,72),Math.min(66,Math.max(l,57)));
}
const hash=s=>{let n=7;for(const c of String(s))n=(n*31+c.charCodeAt(0))%2147483;return n+1;};
// A drawn skyline for visitors whose browser cannot run the scene, and for the moment before it starts.
function skyline(seed,brand){
  let n=seed;const rnd=()=>(n=(n*16807)%2147483647)/2147483647,walls=[],lit=[];
  for(let x=0;x<1600;){const w=Math.round(46+rnd()*60),h=Math.round(70+rnd()*170);walls.push(`M${x} 400v-${h}h${w}v${h}z`);
    for(let y=400-h+16;y<380;y+=24)for(let a=x+10;a<x+w-14;a+=18)if(rnd()<.42)lit.push(`M${a} ${y}h8v11h-8z`);x+=w+Math.round(6+rnd()*18);}
  return `<svg class="scene-still" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#171820" d="${walls.join('')}"/><path fill="#ffc98a" d="${lit.join('')}"/><path fill="${brand}" d="M0 394h1600v6H0z"/></svg>`;
}
// Pictures the swarm can form, found in the partner's own service names.
const SHAPES=[[/secur|cyber|firewall|threat|\bmdr\b|\bedr\b/i,'shield'],[/cloud|365|azure|migrat|backup|recovery/i,'cloud'],[/network|wi-?fi|wireless|cabl/i,'wifi'],[/help ?desk|support/i,'headset'],[/phone|voip|voice|telecom|communicat/i,'phone'],
  [/server|data ?cent|infrastructure|hosting/i,'server'],[/managed|monitor|\bit services\b|hardware|laptop|device/i,'laptop'],[/consult|strateg|advis|vcio|analytic/i,'chart']];
export function sceneShapes(services=[]){
  const out=[];for(const s of services){const m=SHAPES.find(([re,k])=>re.test(s.name)&&!out.some(o=>o.k===k));if(m)out.push({k:m[1],n:s.name});}
  return out.length?out.slice(0,4):[{k:'laptop',n:'IT that keeps working'}];
}
// The gallery: what the visitor is asked to do, and when the scene suits the partner.
export const GALLERY={
  town:{last:true,title:'Town at dusk',hint:'Tap any building to take it offline.',about:(n,p)=>`An animated town at dusk. Light travels from ${n} along the streets to ${p}.`},
  swarm:{title:'Swarm of light',hint:'Move through the lights. Tap to scatter them.',about:n=>`Thousands of lights gather to spell ${n}, then form a picture of each main service.`},
  shield:{title:'Shield',hint:'Tap the shield to attack it.',about:n=>`Offices float inside a shield of light. Attacks fly in and are stopped, as ${n} does for its customers.`,fits:plan=>plan.services.some(s=>/secur|cyber|threat|firewall|\bmdr\b|\bedr\b/i.test(s.name))},
  lighthouse:{never:true,title:'Lighthouse',hint:'Tap a boat to put it in the dark.',about:(n,p)=>`A lighthouse named ${n} in a storm. When lightning puts a boat in the dark, its beam finds it. The boats stand for ${p}.`}};
// Each hero version of one partner gets a different scene, starting from a different place for every partner.
// Steve's verdict (Dec 2026): swarm and shield lead, the town has cooled so it only fills in after them, and the lighthouse is never dealt.
// All of them stay in the gallery to pick from. A fresh hero (src/farmhouse-hero.js) takes the place of these when one passes.
export function sceneFor(plan,version){
  const ok=k=>!GALLERY[k].never&&(!GALLERY[k].fits||GALLERY[k].fits(plan)),lead=Object.keys(GALLERY).filter(k=>ok(k)&&!GALLERY[k].last),
    names=[...lead,...Object.keys(GALLERY).filter(k=>ok(k)&&GALLERY[k].last)],v=Number(version)||0;
  return v<lead.length?lead[(hash(plan.partnerName)+v)%lead.length]:names[Math.min(v,names.length-1)];
}
// The gallery people pick from: the four built-in scenes, then every fresh hero that passed, newest first.
export const heroGallery=()=>[...Object.entries(GALLERY).map(([id,g])=>({id,title:g.title,idea:g.about('The partner','its customers'),madeFor:''})),...savedHeroes().reverse().map(({id,title,idea,madeFor,score,at})=>({id,title,idea,madeFor,score,at}))];
export function heroThumb(id){
  if(Object.hasOwn(GALLERY,id))try{return fs.readFileSync(path.join(SCENES_DIR,id+'.jpg'));}catch{return null;}
  const data=readHero(id)?.thumb;return data?Buffer.from(data.replace(/^data:image\/jpeg;base64,/,''),'base64'):null;
}
// ProMAS LLC is said as ProMAS, and Smith & Co stays whole.
export const shortName=name=>String(name).replace(/(?<!&),?\s+(llc|inc|ltd|corp|co)\.?$/i,'');
const chosen=(plan,version)=>heroExists(plan.scene)?plan.scene:sceneFor(plan,version);
const bundle=name=>fs.readFileSync(path.join(SCENES_DIR,name+'.js'),'utf8');
// A fresh scene runs after the shared base, as a function that is handed the kit and has the page's own names covered over.
const HIDDEN='document,window,self,globalThis,top,parent,navigator,location,fetch,HeroKit,XMLHttpRequest,WebSocket,Worker,setTimeout,setInterval,requestAnimationFrame,localStorage,sessionStorage';
const freshScene=code=>`${bundle('engine')}
;(function(kit){'use strict';(function({THREE,NAME,PLACES,SERVICES,BRAND,SOFT,LAYOUT,rnd,tell,dot,canvasTexture,run},${HIDDEN}){
${code}
})(kit)})(globalThis.HeroKit);
`;
export const sceneFile=(plan,version)=>{const id=chosen(plan,version),hero=readHero(id);return hero?freshScene(hero.code):bundle(id);};
const LAYOUTS=[['left','ember'],['right','blue'],['center','violet']];
export function sceneHero(plan,theme,version,text,trust){
  const [layout,sky]=LAYOUTS[version]||LAYOUTS[0],scene=chosen(plan,version),saved=readHero(scene),places=townPlaces(plan.industries),brand=townColor(theme),seed=hash(plan.partnerName+layout);
  const name=shortName(plan.partnerName),said=places.map(p=>p.s.replace(/^The /,'the ')).join(', ');
  return `
<header class="hero hero-live scene-${layout} alt" id="top" style="--glow:${brand}">
  ${skyline(seed,brand)}
  <canvas id="scene" role="img" aria-label="${esc(saved?saved.about.replaceAll('{name}',name):GALLERY[scene].about(name,said))}" data-name="${esc(name)}" data-brand="${brand}" data-sky="${sky}" data-layout="${layout}" data-seed="${seed}" data-places="${esc(JSON.stringify(places))}" data-shapes="${esc(JSON.stringify(sceneShapes(plan.services)))}"></canvas>
  <div id="scene-labels" aria-hidden="true"></div>
  <div class="wrap">
    <div class="scene-copy">
    ${text}
    ${trust}
    </div>
  </div>
  <div class="scene-live">
    <div id="scene-say" aria-hidden="true"></div><div id="scene-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="scene-row"><span>${esc((saved||GALLERY[scene]).hint)}</span><button type="button" id="scene-pause">Pause</button></div>
  </div>
</header>
<script src="{{P}}scene.js" defer></script>`;
}
