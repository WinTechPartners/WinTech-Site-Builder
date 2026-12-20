// Channel Services, step 1 and 2 of the channel site plan (white paper, Dec 2026).
// Generated sites are static, so anything live (a working contact form first, later booking, chat, SMS) talks to
// this module over one fixed HTTPS origin. A site is only trusted when its own domain is the request Origin and
// its Farmhouse job has the matching feature turned on.
import crypto from 'node:crypto';
import {resend} from './offer.js';

export const CHANNEL_FEATURES=['leads','booking','agent','sms','visitorId','crm','report','portalLink'];
const MAX_LEADS=2000,PER_VISITOR_DAY=10,PER_SITE_DAY=200,RETRY_MS=10*60*1000;
const line=(v,max)=>String(v??'').replace(/[\r\n\t]+/g,' ').trim().slice(0,max);

// Only known flags survive, always as booleans, so a stored job never carries a surprise key.
export function cleanFeatures(input){
  const out={};
  for(const key of CHANNEL_FEATURES)if(input&&Object.hasOwn(input,key))out[key]=input[key]===true;
  return out;
}
export function channelOrigin(env=process.env){return String(env.CHANNEL_PUBLIC_URL||'https://sitebuilder.wintechpartners.com').replace(/\/+$/,'');}
export const leadEndpoint=(env=process.env)=>channelOrigin(env)+'/channel/v1/lead';
const host=v=>{try{return new URL(v).hostname.toLowerCase().replace(/^www\./,'');}catch{return '';}};

// The live site whose domain is this Origin, if its job has leads on. Previews and unpublished jobs never match.
export function siteForOrigin(store,origin){
  const h=host(origin);if(!h||!/^https:\/\//.test(String(origin)))return null;
  return store.fhList().find(j=>j.site?.domain&&host('https://'+j.site.domain)===h&&j.features?.leads===true)||null;
}
export const leads=store=>{try{const v=JSON.parse(store.setting('channel_leads')||'[]');return Array.isArray(v)?v:[];}catch{return [];}};
const save=(store,all)=>store.setting('channel_leads',JSON.stringify(all.slice(-MAX_LEADS)));
const cleanEmail=v=>{const e=line(v,160).toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)?e:'';};
const day=iso=>String(iso).slice(0,10);

export function recordChannelLead(store,job,body,visitor,now=new Date()){
  const email=cleanEmail(body.email),name=line(body.name,80);
  if(!name)throw new Error('Enter your name.');
  if(!email)throw new Error('Enter a valid email address.');
  const all=leads(store),today=day(now.toISOString()),mine=all.filter(l=>l.site===job.id&&day(l.at)===today);
  if(mine.filter(l=>l.visitor===visitor).length>=PER_VISITOR_DAY||mine.length>=PER_SITE_DAY)throw new Error('That is the limit for today. Please call or email instead.');
  const lead={id:crypto.randomUUID(),at:now.toISOString(),site:job.id,domain:job.site.domain,name,email,company:line(body.company,120),phone:line(body.phone,40),message:String(body.message||'').trim().slice(0,3000),page:line(body.page,200),visitor:visitor||'',sent:null};
  save(store,[...all,lead]);return lead;
}

// Each lead is emailed to the partner's own contact (the address stored when the site went live). CHANNEL_NOTIFY_EMAIL
// is only the fallback for a site with no contact on file. A failed send is retried; nothing is lost.
export async function notifyChannelLeads(store,transport=fetch,now=Date.now(),env=process.env){
  let count=0;
  for(const lead of leads(store).filter(l=>!l.sent&&(!l.tried||now-Date.parse(l.tried)>RETRY_MS))){
    const job=store.fhGet(lead.site),to=job?.site?.contact||env.CHANNEL_NOTIFY_EMAIL;if(!to)continue;
    const mark=patch=>save(store,leads(store).map(l=>l.id===lead.id?{...l,...patch}:l));
    mark({tried:new Date(now).toISOString()});
    try{
      const text=['New message from your website, '+lead.domain,'',...[`Name: ${lead.name}`,`Email: ${lead.email}`,lead.company&&`Company: ${lead.company}`,lead.phone&&`Phone: ${lead.phone}`,lead.page&&`Page: ${lead.page}`,lead.message&&`\nMessage:\n${lead.message}`].filter(Boolean)].join('\n')+'\n';
      await resend({to:[to],reply_to:lead.email,subject:`Website lead: ${lead.name} (${lead.domain})`,text},transport);
      mark({sent:new Date().toISOString()});count++;
    }catch{}
  }
  return count;
}
