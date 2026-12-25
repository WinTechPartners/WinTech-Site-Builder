// Service area for a Farmhouse site: the partner's own office city, the cities its sources name, the towns
// nearest the office and the large city its metro area is named after. Each one becomes a page, and a
// "Cities we serve" page lists them all, so the business shows up when people in nearby towns search.
// Distances come from coordinates in farmhouse/geo/us-places.json (GeoNames), never from a model.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PLACES_FILE=path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))),'farmhouse','geo','us-places.json');
let cache=null;
export function usPlaces(){
  if(!cache){try{cache=JSON.parse(fs.readFileSync(PLACES_FILE,'utf8')).map(([name,st,lat,lon,pop,town])=>({name,st,lat,lon,pop,town:town===1}));}catch{cache=[];}}
  return cache;
}

// Page names the site already uses, plus asset folders, so a city page never takes their place.
export const RESERVED=new Set(['services','industries','about','faq','contact','service-area','img','fonts','products','partials','pages']);
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/^(saint|st\.?)\s+/,'st ').replace(/[^a-z0-9]+/g,' ').trim();
const slugOf=(name,st)=>(norm(name).replace(/ /g,'-')+'-'+String(st).toLowerCase()).slice(0,48);

export function miles(a,b){
  const r=Math.PI/180,dLat=(b.lat-a.lat)*r,dLon=(b.lon-a.lon)*r;
  const h=Math.sin(dLat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLon/2)**2;
  return 3958.8*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
// Which way `to` lies from `from`, in words: north, southeast and so on.
export function direction(from,to){
  const r=Math.PI/180,y=Math.sin((to.lon-from.lon)*r)*Math.cos(to.lat*r),x=Math.cos(from.lat*r)*Math.sin(to.lat*r)-Math.sin(from.lat*r)*Math.cos(to.lat*r)*Math.cos((to.lon-from.lon)*r);
  const deg=(Math.atan2(y,x)/r+360)%360;
  return ['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(deg/45)%8];
}
// "about 7 miles", "under a mile", rounded the way people say it.
export function distanceWords(m){
  if(m<1)return 'under a mile';
  const n=m<10?Math.round(m):Math.round(m/5)*5;
  return `about ${n} mile${n===1?'':'s'}`;
}

export function findPlace(name,st,places=usPlaces()){
  const n=norm(name),s=String(st||'').toUpperCase();if(!n||!s)return null;
  return places.filter(p=>p.st===s&&norm(p.name)===n).sort((a,b)=>b.pop-a.pop)[0]||null;
}

// plan.cities holds only places the partner's own sources name (validated against their state).
// Returns {hq, metro, cities}; cities[0] is the office city. Empty when the office location is unknown.
export function serviceArea(plan,{places=usPlaces(),nearby=8,max=12,radius=20,wideRadius=32,metroRadius=45,metroPop=150000}={}){
  const named=(Array.isArray(plan?.cities)?plan.cities:[]).filter(c=>c&&c.name&&/^[A-Z]{2}$/.test(String(c.st||''))&&Number.isFinite(Number(c.lat))&&Number.isFinite(Number(c.lon)));
  let hq=named.find(c=>c.hq)||null;
  const addr=plan?.address||{};
  if(!hq&&addr.city&&addr.state){const p=findPlace(addr.city,addr.state,places);if(p)hq={name:p.name,st:p.st,lat:p.lat,lon:p.lon};}
  if(!hq&&named.length)hq=named[0];
  if(!hq)return {hq:null,metro:null,cities:[]};
  hq={name:String(hq.name).trim(),st:String(hq.st).toUpperCase(),lat:Number(hq.lat),lon:Number(hq.lon)};
  const seen=new Set(),cities=[];
  const add=(c,kind)=>{const key=norm(c.name)+'|'+c.st;if(seen.has(key)||cities.length>=max)return false;let slug=slugOf(c.name,c.st);if(!slug||RESERVED.has(slug))return false;while(cities.some(x=>x.slug===slug))slug+='-2';seen.add(key);
    cities.push({name:String(c.name).trim(),st:c.st,lat:Number(c.lat),lon:Number(c.lon),slug,kind,miles:kind==='hq'?0:miles(hq,c)});return true;};
  add(hq,'hq');
  for(const c of named)add({...c,st:String(c.st).toUpperCase()},'named');
  // The largest city near the office names the metro area: Mill Creek, WA is in the Greater Seattle area.
  const self=findPlace(hq.name,hq.st,places);
  const big=places.filter(p=>p.pop>=metroPop&&miles(hq,p)<=metroRadius).sort((a,b)=>b.pop-a.pop)[0]||null;
  const metro=self&&self.pop>=metroPop&&(!big||self.pop>=big.pop)?{name:self.name,st:self.st}:big?{name:big.name,st:big.st}:null;
  // Only names people use as their town (a USPS mailing city), so a census area like Martha Lake is skipped.
  const near=r=>places.filter(p=>p.town&&p.pop>=5000&&!seen.has(norm(p.name)+'|'+p.st)&&miles(hq,p)<=r).sort((a,b)=>miles(hq,a)-miles(hq,b));
  let pool=near(radius);if(pool.length<4)pool=near(wideRadius);
  // Room for the metro city, added after the nearest towns.
  const metroNeeded=metro&&!seen.has(norm(metro.name)+'|'+metro.st);
  let added=0;for(const p of pool){if(added>=nearby||cities.length>=max-(metroNeeded?1:0))break;if(add(p,'nearby'))added++;}
  if(metroNeeded){const p=findPlace(metro.name,metro.st,places);if(p)add(p,'metro');}
  return {hq,metro,cities};
}
