// Public offer page: a prospect asks for a Farmhouse preview of their own domain.
// Limits: one build per person per day and OFFER_DAILY_BUILDS (default 50) in total. Anything over a
// limit goes on a waiting list and starts when the next day's allowance opens. The preview link is
// emailed through Resend only after the QA review passes or a person approves the site.
import crypto from 'node:crypto';
import {normalizeTarget} from './network.js';
import {PREVIEW_ORIGIN} from './config.js';

export const DAILY_TOTAL=Math.max(1,Number(process.env.OFFER_DAILY_BUILDS||50));
const MAX_WAITING=500,MAX_REQUESTS_PER_VISITOR=5,RETRY_EMAIL_MS=5*60000;
const day=iso=>String(iso||'').slice(0,10);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function cleanEmail(value){const v=String(value||'').trim().toLowerCase();return v.length<=120&&/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)?v:'';}
// The visitor's address is only kept as a salted hash, enough to count requests without storing the IP.
export function visitorHash(ip,salt){return crypto.createHash('sha256').update(String(salt)+'|'+String(ip||'')).digest('hex').slice(0,20);}

export function requestSite(farmhouse,store,{email,domain,company,visitor},now=new Date()){
  email=cleanEmail(email);if(!email)throw new Error('Enter a valid email address.');
  let host;
  try{host=new URL(normalizeTarget(String(domain||'').trim().slice(0,200))).hostname.replace(/^www\./,'').toLowerCase();}catch{host='';}
  if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))throw new Error('Enter your website address, for example yourcompany.com.');
  const jobs=store.fhList(),today=day(now.toISOString()),mine=j=>j.request&&(j.request.email===email||j.request.visitor===visitor);
  const existing=jobs.find(j=>j.domain===host);
  if(existing)return {status:existing.state==='waiting'?'waitlist':'exists',id:existing.request?.email===email?existing.id:null};
  if(jobs.filter(j=>j.request?.visitor===visitor&&day(j.request.at)===today).length>=MAX_REQUESTS_PER_VISITOR)throw new Error('That is the limit for today. Please come back tomorrow.');
  if(jobs.filter(j=>j.state==='waiting').length>=MAX_WAITING)throw new Error('The waiting list is full right now. Please try again tomorrow.');
  const startedToday=jobs.filter(j=>day(j.request?.started)===today);
  const waiting=startedToday.length>=DAILY_TOTAL||startedToday.some(mine);
  const stamp=now.toISOString();
  const [job]=farmhouse.enqueue([{domain:host,name:String(company||host).slice(0,120),waiting,request:{email,visitor,at:stamp,started:waiting?null:stamp}}]);
  if(!job)throw new Error('That website could not be queued. Please check the address.');
  return {status:waiting?'waitlist':'building',id:job.id};
}
// Starts waiting sites, oldest first, while today's allowance has room.
export function promoteWaiting(store,now=new Date()){
  const jobs=store.fhList(),today=day(now.toISOString()),started=jobs.filter(j=>day(j.request?.started)===today);
  let count=started.length;const promoted=[];
  for(const job of jobs.filter(j=>j.state==='waiting'&&j.request)){
    if(count>=DAILY_TOTAL)break;
    if([...started,...promoted].some(j=>j.request.email===job.request.email||j.request.visitor===job.request.visitor))continue;
    job.state='queued';job.request.started=now.toISOString();store.fhEvent(job,'Started from the waiting list');promoted.push(job);count++;
  }
  return promoted;
}
// What the prospect's page may know. The preview link itself only ever travels by email.
export function publicStatus(job){
  if(!job?.request)return 'unknown';
  if(job.delivered)return 'sent';
  if(job.state==='waiting')return 'waitlist';
  if(['ready','approved','held','failed','cancelled'].includes(job.state))return 'review';
  return 'building';
}

async function resend(message,transport){
  const key=process.env.RESEND_API_KEY,from=process.env.RESEND_FROM;
  if(!key||!from)throw new Error('RESEND_SETUP_REQUIRED: set RESEND_API_KEY and RESEND_FROM');
  const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,...message}),signal:AbortSignal.timeout(20000)});
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error('Resend rejected the email: '+String(value.message||response.status).replaceAll(key,'[redacted]').slice(0,200));
  return value.id||null;
}
export function previewEmail(job){
  const link=`${(process.env.OFFER_PREVIEW_ORIGIN||PREVIEW_ORIGIN)}/fh/${job.token}/`,name=job.name||job.domain;
  const text=`Your preview site for ${job.domain} is ready.\n\nOpen it here: ${link}\n\nThis is a private preview built from what ${name} already publishes. Nothing has been changed on your live website. The photos are illustrative, and the contact forms on the preview do not send anything.\n\nReply to this email with any questions or changes you would like.\n`;
  const html=`<div style="font:16px/1.6 Arial,Helvetica,sans-serif;color:#16181d;max-width:560px"><h1 style="font-size:22px;margin:0 0 12px">Your preview site is ready</h1><p>We built a private preview for <strong>${esc(job.domain)}</strong> from what ${esc(name)} already publishes.</p><p><a href="${esc(link)}" style="display:inline-block;background:#1d3f8a;color:#ffffff;font-weight:700;padding:12px 20px;border-radius:8px;text-decoration:none">Open your preview</a></p><p style="font-size:14px;color:#3b4150">Nothing has been changed on your live website. The photos are illustrative, and the contact forms on the preview do not send anything.</p><p style="font-size:14px;color:#3b4150">Reply to this email with any questions or changes you would like.</p></div>`;
  return {to:[job.request.email],subject:`Your preview site for ${job.domain} is ready`,text,html};
}
// The approval guard: a prospect is emailed only when QA passed, or a person approved the site.
export function deliverable(job){return Boolean(job.request&&!job.delivered&&((job.state==='ready'&&job.qa?.passed)||job.state==='approved'));}
export async function deliverPending(store,transport=fetch,now=Date.now()){
  const notify=process.env.OFFER_NOTIFY_EMAIL;
  for(const job of store.fhList()){
    const due=stamp=>!stamp||now-Date.parse(stamp)>RETRY_EMAIL_MS;
    try{
      if(deliverable(job)&&due(job.delivery?.at)){
        job.delivery={at:new Date(now).toISOString(),error:null};store.fhSave(job);
        job.delivered={id:await resend(previewEmail(job),transport),at:new Date().toISOString()};store.fhEvent(job,'Preview emailed to the prospect',job.request.email);
      }else if(notify&&job.request&&job.state==='held'&&!job.heldNotice){
        job.heldNotice={at:new Date(now).toISOString()};store.fhSave(job);
        await resend({to:[notify],subject:`Site held for your review: ${job.domain}`,text:`The QA review held the preview for ${job.domain} (requested by ${job.request.email}).\n\n${(job.qa?.issues||[]).map(i=>'- '+i.text).join('\n')}\n\nReview it at /farmhouse and approve it to email the prospect.\n`},transport);
      }
    }catch(error){job.delivery={...(job.delivery||{}),error:String(error.message).slice(0,300)};store.fhSave(job);}
  }
}
