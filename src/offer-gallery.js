// Previews that visitors asked for, as before and after rows in the public examples on channelevolved.com/100.
// Steve's decision, December 27, 2026: every visitor preview is shown, except vendors and our own tests
// (anything requested with a staff address). Only requests made after the pages said so
// carry request.gallery; earlier visitors were told their preview was not public, so theirs stay out.
// The feed holds pictures only: no company name, address, email or preview link.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {DATA} from './config.js';
import {WORK} from './farmhouse.js';
import {getBrowser} from './checks.js';
import {safeFetch} from './network.js';
import {staffEmail} from './offer.js';
import {VENDOR_DOMAINS} from './channel-vendors.js';

const DIR=path.join(DATA,'offer-gallery'),MAX_TRIES=3;
const OWN='channelevolved.com,wintechpartners.com,leadhydration.com,clearsignalsai.com,bibleforlifestages.com,getthedrix.com,harborit.com,zagtech.com';
// OFFER_GALLERY_EXCLUDE takes a company off the examples (comma-separated domains), on top of vendors and Steve's own sites.
export function excluded(domain,env=process.env){
  const host=String(domain||'').toLowerCase().replace(/^www\./,'');
  return [...VENDOR_DOMAINS,...(OWN+','+(env.OFFER_GALLERY_EXCLUDE||'')).split(',')].map(d=>d.trim().toLowerCase().replace(/^www\./,'')).filter(Boolean).some(d=>host===d||host.endsWith('.'+d));
}
// Sites the demo generator asked for are already in its own feed.
const wanted=job=>Boolean(job.request?.gallery&&!staffEmail(job.request.email)&&!job.hub&&!excluded(job.domain));
export const galleryCode=job=>crypto.createHash('sha256').update('offer-gallery|'+job.id).digest('hex').slice(0,10);
// The pictures are taken again after the visitor's redesign or new answers.
const edition=job=>[job.request?.redesignedAt||'',job.request?.lensAt||''].join('|');

async function shot(url,{guarded=false}={}){
  const page=await(await getBrowser()).newPage();let count=0;
  try{
    await page.setViewport({width:1440,height:900});
    if(guarded){
      // A visitor names this address, so every request goes through safeFetch, which refuses private networks.
      await page.setBypassServiceWorker(true);await page.setRequestInterception(true);
      page.on('request',async request=>{
        try{
          if(request.url().startsWith('data:'))return await request.continue();
          if(request.method()!=='GET'||++count>150)return await request.abort();
          const r=await safeFetch(request.url(),{maxBytes:6_000_000,timeout:12000,accept:'*/*'});
          await request.respond({status:200,contentType:r.type,headers:{'Access-Control-Allow-Origin':'*'},body:r.bytes});
        }catch{try{await request.abort();}catch{}}
      });
      page.on('dialog',d=>d.dismiss().catch(()=>{}));
    }else await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:guarded?'domcontentloaded':'load',timeout:20000});
    if(guarded)await page.waitForNetworkIdle({idleTime:700,timeout:15000}).catch(()=>{});
    else await page.addStyleTag({content:'.cookie,#cookie,[class*=cookie]{display:none!important}'});
    await new Promise(r=>setTimeout(r,2500));
    if(guarded){
      const words=await page.evaluate(()=>document.title+' '+(document.body?.innerText||'').slice(0,400));
      if(/just a moment|checking your browser|verify(ing)? (that )?you are (a )?human|attention required|access denied/i.test(words))return null;
    }
    return Buffer.from(await page.screenshot({type:'jpeg',quality:72}));
  }finally{await Promise.race([page.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);}
}
const designFile=(job,n)=>path.join(WORK,job.slug,...(n===1?['out','desktop']:['options',String(n)]),'index.html');

let working=false;
// Takes the pictures for one finished visitor site at a time.
export async function pictureNext(store,take=shot){
  if(working)return null;
  const job=store.fhList().find(j=>wanted(j)&&['ready','approved'].includes(j.state)&&j.preview&&j.gallery?.edition!==edition(j)&&!(j.gallery?.trying===edition(j)&&j.gallery.tries>=MAX_TRIES));
  if(!job)return null;
  working=true;
  const mark=edition(job),same=job.gallery?.trying===mark;
  const patch=fields=>{const now=store.fhGet(job.id);if(now){now.gallery={...now.gallery,...fields};store.fhSave(now);}return now;};
  try{
    patch({trying:mark,tries:(same?job.gallery.tries||0:0)+1});
    const dir=path.join(DIR,job.id);fs.mkdirSync(dir,{recursive:true});
    const designs=[];
    for(const n of (job.options||[1]).slice(0,3)){
      const file=designFile(job,n);if(!fs.existsSync(file))continue;
      fs.writeFileSync(path.join(dir,n+'.jpg'),await take(pathToFileURL(file).href));designs.push(n);
    }
    if(!designs.length)return null;
    const today=await take(job.url,{guarded:true}).catch(()=>null);
    if(today)fs.writeFileSync(path.join(dir,'today.jpg'),today);
    const saved=patch({edition:mark,designs,today:Boolean(today)||Boolean(job.gallery?.today)});
    console.log(`[offer] ${job.domain}: added to the examples, ${designs.length} design(s)${today?'':', no picture of the current site'}`);
    return saved;
  }catch(error){console.log(`[offer] ${job.domain}: example pictures failed: ${String(error.message).slice(0,200)}`);return null;}
  finally{working=false;}
}
const shown=job=>wanted(job)&&job.gallery?.designs?.length;
export function galleryFeed(store,env=process.env){
  const base=`https://${env.OFFER_HOST||'sitebuilder.channelevolved.com'}/offer/gallery`;
  return {runs:store.fhList().filter(shown).map(job=>{
    const at=`${base}/${galleryCode(job)}`;
    return {code:galleryCode(job),createdAt:job.created||job.request.at,industry:'',linked:false,page:'',original:job.gallery.today?`${at}/today.jpg`:'',previews:job.gallery.designs.map((n,i)=>({label:`Version ${i+1}`,href:'',thumb:`${at}/${n}.jpg`}))};
  }).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))};
}
export function galleryPicture(store,code,name){
  if(!/^[a-f0-9]{10}$/.test(code)||!/^(today|[123])$/.test(name))return null;
  const job=store.fhList().find(j=>shown(j)&&galleryCode(j)===code);if(!job)return null;
  if(name==='today'?!job.gallery.today:!job.gallery.designs.includes(Number(name)))return null;
  try{return fs.readFileSync(path.join(DIR,job.id,name+'.jpg'));}catch{return null;}
}
