// The moving opening of a Farmhouse home page: a 3D town at dusk that the partner keeps online.
// This file picks the places, colors and layout for one partner. The scene itself is farmhouse/hero/town.js, shipped as template/src/town.js.
import {hexToHsl,hslToHex} from './farmhouse-theme.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// [words in the partner's industry names, building shape, label, how the caption names it]. The first match wins.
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
  return `<svg class="town-still" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#171820" d="${walls.join('')}"/><path fill="#ffc98a" d="${lit.join('')}"/><path fill="${brand}" d="M0 394h1600v6H0z"/></svg>`;
}
const LAYOUTS=[['left','ember'],['right','blue'],['center','violet']];
export function townHero(plan,theme,version,text,trust){
  const [layout,sky]=LAYOUTS[version]||LAYOUTS[0],places=townPlaces(plan.industries),brand=townColor(theme),seed=hash(plan.partnerName+layout);
  const name=String(plan.partnerName).replace(/,?\s+(llc|inc|ltd|corp|co)\.?$/i,'');
  return `
<header class="hero hero-town town-${layout} alt" id="top" style="--town:${brand}">
  ${skyline(seed,brand)}
  <canvas id="town" role="img" aria-label="${esc(`An animated town at dusk. Light travels from ${name} along the streets to ${places.map(p=>p.s.replace(/^The /,'the ')).join(', ')}.`)}" data-name="${esc(name)}" data-brand="${brand}" data-sky="${sky}" data-layout="${layout}" data-seed="${seed}" data-places="${esc(JSON.stringify(places))}"></canvas>
  <div id="town-labels" aria-hidden="true"></div>
  <div class="wrap">
    <div class="town-copy">
    ${text}
    ${trust}
    </div>
  </div>
  <div class="town-live">
    <div id="town-say" aria-hidden="true"></div><div id="town-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="town-row"><span>Tap any building to take it offline.</span><button type="button" id="town-pause">Pause</button></div>
  </div>
</header>
<script src="{{P}}town.js" defer></script>`;
}
