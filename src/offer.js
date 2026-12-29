// Public offer page: a prospect asks for a Farmhouse preview of their own domain.
// Limits: one build per person per day and OFFER_DAILY_BUILDS (default 50) in total. Anything over a
// limit goes on a waiting list and starts when the next day's allowance opens. The preview link is
// emailed through Resend only after the QA review passes or a person approves the site.
import crypto from 'node:crypto';
import {normalizeTarget} from './network.js';
import {PREVIEW_ORIGIN} from './config.js';
import {cleanAnswers,answersText} from './offer-answers.js';
import {nextDesign} from './farmhouse-render.js';

export const DAILY_TOTAL=Math.max(1,Number(process.env.OFFER_DAILY_BUILDS||50));
const MAX_WAITING=500,RETRY_EMAIL_MS=5*60000;
const day=iso=>String(iso||'').slice(0,10);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function cleanEmail(value){const v=String(value||'').trim().toLowerCase();return v.length<=120&&/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)?v:'';}
// The visitor's address is only kept as a salted hash, enough to count requests without storing the IP.
export function visitorHash(ip,salt){return crypto.createHash('sha256').update(String(salt)+'|'+String(ip||'')).digest('hex').slice(0,20);}

// A preview is built only for an email at the website's own domain (subdomains count), so nobody can order
// a preview of someone else's business. OFFER_ANY_DOMAIN_EMAILS (comma-separated) lists staff addresses that
// may request any site; the public page never mentions it.
export const staffEmail=(email,env=process.env)=>String(env.OFFER_ANY_DOMAIN_EMAILS??'steve.winfield@wintechpartners.com').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).includes(String(email||'').trim().toLowerCase());
export function emailMatchesSite(email,host,env=process.env){
  const e=String(email||'').toLowerCase(),d=e.split('@')[1]||'',h=String(host||'').toLowerCase().replace(/^www\./,'');
  if(!d||!h)return false;
  return staffEmail(e,env)||d===h||d.endsWith('.'+h)||h.endsWith('.'+d);
}
export function requestSite(farmhouse,store,{email,domain,company,visitor,answers},now=new Date()){
  email=cleanEmail(email);if(!email)throw new Error('Enter a valid email address.');
  let host;
  try{host=new URL(normalizeTarget(String(domain||'').trim().slice(0,200))).hostname.replace(/^www\./,'').toLowerCase();}catch{host='';}
  if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))throw new Error('Enter your website address, for example yourcompany.com.');
  if(!emailMatchesSite(email,host))throw new Error(`Please use your work email at ${host}, for example you@${host}. We only build a preview when the email matches the website.`);
  const jobs=store.fhList(),today=day(now.toISOString());
  const existing=jobs.find(j=>j.domain===host);
  if(existing){
    // Asking again for a site that is already built must not end in silence: the same person gets the link sent again,
    // and a site built earlier by staff (no request on it yet) is delivered to the person who asked for it now.
    const finished=existing.state==='ready'||existing.state==='approved';
    const mine=existing.request?.email===email;
    if(finished&&(mine||!existing.request)){
      const last=Date.parse(existing.delivered?.at||existing.delivery?.at||0)||0;
      if(!existing.request)existing.request={email,visitor,at:now.toISOString(),started:null};
      if(!existing.delivered||now.getTime()-last>RETRY_EMAIL_MS){
        existing.delivered=null;existing.delivery=null;store.fhSave(existing);
        store.fhEvent(existing,'Preview link sent again at the prospect\'s request');
        console.log(`[offer] ${host}: already built, sending the link again`);
      }
    }
    // A build that stopped (failed or was stopped) is started again when the same person asks again, at most once an hour.
    if((existing.state==='failed'||existing.state==='cancelled')&&mine&&!existing.delivered){
      const since=Date.parse(existing.retriedAt||0)||0;
      if(now.getTime()-since>60*60000){
        existing.retriedAt=now.toISOString();existing.state='queued';existing.cancelRequested=false;existing.error=null;store.fhSave(existing);
        store.fhEvent(existing,'Started again at the prospect\'s request');
        console.log(`[offer] ${host}: stopped build started again`);
      }
    }
    return {status:existing.state==='waiting'?'waitlist':'exists',id:existing.request?.email===email?existing.id:null};
  }
  if(jobs.filter(j=>j.state==='waiting').length>=MAX_WAITING)throw new Error('The waiting list is full right now. Please try again tomorrow.');
  const startedToday=jobs.filter(j=>day(j.request?.started)===today);
  const waiting=startedToday.length>=DAILY_TOTAL;
  const stamp=now.toISOString();
  const [job]=farmhouse.enqueue([{domain:host,name:String(company||host).slice(0,120),waiting,request:{email,visitor,at:stamp,gallery:true,started:waiting?null:stamp,...(cleanAnswers(answers)?{answers:cleanAnswers(answers)}:{})}}]);
  if(!job)throw new Error('That website could not be queued. Please check the address.');
  return {status:waiting?'waitlist':'building',id:job.id};
}
// Starts waiting sites, oldest first, while today's allowance has room.
export function promoteWaiting(store,now=new Date()){
  const jobs=store.fhList(),today=day(now.toISOString()),started=jobs.filter(j=>day(j.request?.started)===today);
  let count=started.length;const promoted=[];
  for(const job of jobs.filter(j=>j.state==='waiting'&&j.request)){
    if(count>=DAILY_TOTAL)break;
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

export async function resend(message,transport){
  const key=process.env.RESEND_API_KEY,from=process.env.RESEND_FROM;
  if(!key||!from)throw new Error('RESEND_SETUP_REQUIRED: set RESEND_API_KEY and RESEND_FROM');
  const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,...message}),signal:AbortSignal.timeout(20000)});
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error('Resend rejected the email: '+String(value.message||response.status).replaceAll(key,'[redacted]').slice(0,200));
  return value.id||null;
}
export function previewEmail(job){
  const count=(job.options||[1]).length,choice=count>1?`. You have ${count===3?'three':'two'} designs to choose from on the preview page`:'';
  const link=`${(process.env.OFFER_PREVIEW_ORIGIN||PREVIEW_ORIGIN)}/v/${job.token}`,buy=link+'#buy',meet=link+'#meet',name=job.name||job.domain,notes=(job.guesses||[]).filter(Boolean),{priceFrom,founding}=pricing();
  const priceHead=founding?`Special for our first ${founding.total} channel partners: ${founding.price} a month`:`Make it yours, ${priceFrom} a month`,priceSub=founding?`Locked in for as long as you stay subscribed. Regular price ${priceFrom} a month. `:'';
  const noteHead='A few things we took care of',noteLead='While building your preview we made a few small judgment calls so everything reads consistently. If any of them are off, just reply and we will change it.';
  // Why the site is built this way, and why each design: only reasons the builder recorded from the partner's own facts.
  const why=(job.why||[]).slice(0,4),picks=(job.options||[1]).map((n,i)=>({i:i+1,reason:job.designs?.[n-1]?.reason||''})).filter(d=>d.reason&&(job.options||[]).length>1);
  const whyHead='Why we built it this way';
  const whyText=why.length||picks.length?`\n${whyHead}\n${[...why,...picks.map(d=>`Design ${d.i}: ${d.reason}`)].map(g=>'- '+g).join('\n')}\n`:'';
  const whyHtml=why.length||picks.length?`<div style="border-left:4px solid #0E7C86;padding:4px 0 4px 16px;margin:0 0 22px"><p style="font-size:15px;font-weight:600;color:#0B0A33;margin:0 0 6px">${whyHead}</p><ul style="font-size:14px;color:#131623;margin:0;padding-left:20px">${[...why.map(esc),...picks.map(d=>`<b>Design ${d.i}:</b> ${esc(d.reason)}`)].map(g=>`<li style="margin:0 0 4px">${g}</li>`).join('')}</ul></div>`:'';
  const noteText=notes.length?`\n${noteHead}\n${noteLead}\n${notes.map(g=>'- '+g).join('\n')}\n`:'';
  const noteHtml=notes.length?`<div style="background:#F5F3FB;border-left:4px solid #6D36C4;border-radius:8px;padding:14px 16px;margin:0 0 22px"><p style="font-size:15px;font-weight:600;color:#0B0A33;margin:0 0 6px">${noteHead}</p><p style="font-size:14px;color:#131623;margin:0 0 8px">${noteLead}</p><ul style="font-size:14px;color:#131623;margin:0;padding-left:20px">${notes.map(g=>`<li style="margin:0 0 4px">${esc(g)}</li>`).join('')}</ul></div>`:'';
  const text=`Your preview site for ${job.domain} is ready.\n\nSee your preview: ${link}\n\nThis is an early look built from what ${name} already publishes${choice}, and you still get to customize and tweak everything before it goes live.\n\n${priceHead}.\n${priceSub}\nBuy now: ${buy}\nSet up a meeting: ${meet}\n${whyText}${noteText}\nNothing has been changed on your live website. The photos are illustrative, and the contact forms on the preview do not send anything.${job.request?.gallery?' Before and after pictures of it may appear in the examples on our website.':''}\n\nReply to this email with any questions or changes you would like.\n`;
  const button=(href,label,solid)=>`<a href="${esc(href)}" style="display:inline-block;${solid?'background:#6D36C4;color:#ffffff;border:2px solid #6D36C4':'background:#ffffff;color:#6D36C4;border:2px solid #6D36C4'};font-weight:600;padding:11px 20px;border-radius:8px;text-decoration:none;margin:0 8px 8px 0">${label}</a>`;
  const html=`<div style="background:#F5F3FB;padding:24px 12px;font-family:'Segoe UI',Calibri,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #D9D2EF;border-radius:12px;overflow:hidden"><tr><td style="background:#0B0A33;padding:22px 28px"><div style="font-family:'Segoe UI',Calibri,Arial,sans-serif;font-size:28px;line-height:1;font-weight:300;color:#ffffff">Channel <span style="font-weight:600;color:#B79BF2">Evolved</span></div></td></tr><tr><td style="padding:28px;font-family:'Segoe UI',Calibri,Arial,sans-serif;font-size:16px;line-height:1.6;color:#131623"><h1 style="font-size:26px;line-height:1.2;font-weight:300;color:#0B0A33;margin:0 0 14px">Your preview site is <span style="font-weight:600;color:#6D36C4">ready</span></h1><p style="margin:0 0 18px">We built a preview for <strong>${esc(job.domain)}</strong> from what ${esc(name)} already publishes. It is an early look${choice}, and you still get to customize and tweak everything before it goes live.</p><p style="margin:0 0 6px">${button(link,'See your preview',true)}</p><p style="font-size:14px;color:#5B6478;margin:0 0 22px;word-break:break-all">Or open this link: <a href="${esc(link)}" style="color:#6D36C4">${esc(link)}</a></p><div style="border-top:1px solid #D9D2EF;padding-top:18px;margin:0 0 14px"><p style="font-size:18px;font-weight:600;color:#0B0A33;margin:0 0 4px">${esc(priceHead)}</p><p style="font-size:14px;color:#131623;margin:0 0 12px">${esc(priceSub)}Ready to go, or want to talk it through first? Either works.</p><p style="margin:0">${button(buy,'Buy now',true)}${button(meet,'Set up a meeting',false)}</p></div>${whyHtml}${noteHtml}<p style="font-size:14px;color:#5B6478;margin:0 0 10px">Nothing has been changed on your live website. The photos are illustrative, and the contact forms on the preview do not send anything.${job.request?.gallery?' Before and after pictures of it may appear in the examples on our website.':''}</p><p style="font-size:14px;color:#5B6478;margin:0">Reply to this email with any questions or changes you would like.</p></td></tr><tr><td style="padding:16px 28px;border-top:1px solid #D9D2EF;font-family:'Segoe UI',Calibri,Arial,sans-serif;font-size:13px;color:#5B6478">Channel Evolved</td></tr></table></div>`;
  return {to:[job.request.email],subject:`Your preview site for ${job.domain} is ready`,text,html};
}
// A requested site is emailed as soon as its build and QA automation is done. No person is in the loop.
export function deliverable(job){return Boolean(job.request&&!job.delivered&&(job.state==='ready'||job.state==='approved'));}
export async function deliverPending(store,transport=fetch,now=Date.now()){
  const notify=process.env.OFFER_NOTIFY_EMAIL;
  for(const job of store.fhList()){
    const due=stamp=>!stamp||now-Date.parse(stamp)>RETRY_EMAIL_MS;
    try{
      if(deliverable(job)&&due(job.delivery?.at)){
        job.delivery={at:new Date(now).toISOString(),error:null};store.fhSave(job);
        job.delivered={id:await resend(previewEmail(job),transport),at:new Date().toISOString()};store.fhEvent(job,'Preview emailed to the prospect',job.request.email);console.log(`[offer] ${job.domain}: preview emailed`);
      }else if(notify&&job.request&&job.state==='held'&&!job.heldNotice){
        job.heldNotice={at:new Date(now).toISOString()};store.fhSave(job);
        await resend({to:[notify],subject:`Site held for your review: ${job.domain}`,text:`The preview for ${job.domain} (requested by ${job.request.email}) could not be fixed automatically, so it was not emailed.\n\nOpen /farmhouse to rebuild it or approve it.\n`},transport);
      }
    }catch(error){job.delivery={...(job.delivery||{}),error:String(error.message).slice(0,300)};store.fhSave(job);console.error(`[offer] ${job.domain}: email failed: ${job.delivery.error}`);}
  }
  await notifyLeads(store,transport,now);
}

// Leads: a visitor asks to talk, buy, ask a question, hear about an add-on or request changes.
// Each one is stored first, then emailed to OFFER_NOTIFY_EMAIL, so nothing is lost while email is not set up.
export const PRICE_FROM=()=>String(process.env.OFFER_PRICE_FROM||'$200').slice(0,20);
// The founding offer: the first OFFER_FOUNDING_TOTAL customers (default 100) pay OFFER_FOUNDING_PRICE (default $100). It ends on its own once OFFER_FOUNDING_SOLD reaches the total.
export function pricing(){const total=Math.max(0,Number(process.env.OFFER_FOUNDING_TOTAL??100)||0),sold=Math.max(0,Number(process.env.OFFER_FOUNDING_SOLD||0)||0);return {priceFrom:PRICE_FROM(),founding:sold<total?{price:String(process.env.OFFER_FOUNDING_PRICE||'$100').slice(0,20),total}:null};}
export const LEAD_KINDS={talk:'Wants to talk (no preview)',buy:'Wants to buy',questions:'Has questions first',upsell:'Asked about an add-on',changes:'Asked for changes',opened:'Opened their preview',answers:'Answered the business questions'};
const MAX_LEADS=1000,MAX_LEADS_PER_VISITOR=10;
const line=(v,max)=>String(v||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,max);
export function leads(store){try{const v=JSON.parse(store.setting('offer_leads')||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
export function recordLead(store,{kind,name,email,phone,message,item,token,visitor},now=new Date()){
  if(!LEAD_KINDS[kind])throw new Error('Unknown request.');
  const job=token?store.fhList().find(j=>j.token===token):null;
  if(kind==='opened'||kind==='answers'){if(!job)throw new Error('Unknown preview.');email=job.request?.email||'';}
  else{email=cleanEmail(email);if(!email)throw new Error('Enter a valid email address.');if(!line(name,80))throw new Error('Enter your name.');}
  const all=leads(store),today=day(now.toISOString());
  if(kind!=='opened'&&all.filter(l=>l.visitor===visitor&&day(l.at)===today).length>=MAX_LEADS_PER_VISITOR)throw new Error('That is the limit for today. Please email us instead.');
  const lead={id:crypto.randomUUID(),at:now.toISOString(),kind,name:line(name,80),email,phone:line(phone,40),message:String(message||'').trim().slice(0,2000),item:line(item,80),domain:job?.domain||'',visitor:visitor||'',sent:null};
  store.setting('offer_leads',JSON.stringify([...all,lead].slice(-MAX_LEADS)));
  return lead;
}
export async function notifyLeads(store,transport=fetch,now=Date.now()){
  const notify=process.env.OFFER_NOTIFY_EMAIL;if(!notify)return 0;
  let count=0;
  for(const lead of leads(store).filter(l=>!l.sent&&(!l.tried||now-Date.parse(l.tried)>RETRY_EMAIL_MS))){
    const mark=patch=>store.setting('offer_leads',JSON.stringify(leads(store).map(l=>l.id===lead.id?{...l,...patch}:l)));
    mark({tried:new Date(now).toISOString()});
    try{
      const text=[LEAD_KINDS[lead.kind]+(lead.item?': '+lead.item:''),'',...[lead.name&&'Name: '+lead.name,lead.email&&'Email: '+lead.email,lead.phone&&'Phone: '+lead.phone,lead.domain&&'Preview site: '+lead.domain,lead.message&&'\nMessage:\n'+lead.message].filter(Boolean)].join('\n')+'\n';
      await resend({to:[notify],...(lead.kind!=='opened'&&lead.email?{reply_to:lead.email}:{}),subject:`Site Builder lead: ${LEAD_KINDS[lead.kind]}${lead.domain?' ('+lead.domain+')':''}`,text},transport);
      mark({sent:new Date().toISOString()});count++;
    }catch{}
  }
  return count;
}
// What the preview landing page may know about a site. Opening it the first time is recorded as a lead signal.
// A prospect answers the business questions from their preview: the copy is written again around their answers and the new preview is emailed. Once a day per site.
export function rebuildWithAnswers(store,token,answers,now=new Date()){
  const job=/^[a-f0-9]{48}$/.test(String(token||''))?store.fhList().find(j=>j.token===token&&j.request):null;if(!job)throw new Error('This preview link is not available.');
  const clean=cleanAnswers(answers);if(!clean)throw new Error('Answer at least one question.');
  if(!['ready','approved'].includes(job.state))throw new Error('Your preview is still being built. Please try again once it arrives.');
  if(day(job.request.lensAt)===day(now.toISOString()))throw new Error('We are already rebuilding your preview from your answers. Reply to our email to add more.');
  job.request.answers=clean;job.request.lensAt=now.toISOString();job.state='queued';job.delivered=null;job.delivery=null;job.error=null;
  store.fhEvent(job,'Rebuilding around the owner\'s answers',`${Object.keys(clean).length} answer(s)`);
  return job;
}
// One free redesign per requested site: same content, the next version of every module, emailed again when ready.
export function redesign(store,token,now=new Date()){
  const job=/^[a-f0-9]{48}$/.test(String(token||''))?store.fhList().find(j=>j.token===token&&j.request):null;if(!job)throw new Error('This preview link is not available.');
  if(!['ready','approved'].includes(job.state))throw new Error('Your preview is still being built. Please try again once it arrives.');
  if(job.request.redesignedAt)throw new Error('You have used your redesign. Reply to our email and we will work on the design with you.');
  job.design=nextDesign(job.design);
  job.request.redesignedAt=now.toISOString();job.state='queued';job.delivered=null;job.delivery=null;job.error=null;
  store.fhEvent(job,'Redesign requested by the prospect');
  return job;
}
export function viewInfo(store,token,now=new Date()){
  const job=/^[a-f0-9]{48}$/.test(String(token||''))?store.fhList().find(j=>j.token===token):null;
  if(!job||!job.preview)return null;
  if(job.request&&!job.viewed){job.viewed={at:now.toISOString()};store.fhSave(job);try{recordLead(store,{kind:'opened',token},now);}catch{}}
  const nums=job.options||[1],options=nums.map(n=>n===1?`/fh/${job.token}/`:`/fh/${job.token}/option-${n}/`);
  const designs=nums.map(n=>({summary:job.designs?.[n-1]?.summary||'',reason:job.designs?.[n-1]?.reason||''}));
  return {domain:job.domain,name:job.name||job.domain,preview:`/fh/${job.token}/`,options,designs,why:job.why||[],canRedesign:Boolean(job.request&&!job.request.redesignedAt&&options.length<2),...pricing(),special:line(process.env.OFFER_SPECIAL,300),buyUrl:/^https:\/\//.test(process.env.OFFER_BUY_URL||'')?process.env.OFFER_BUY_URL:''};
}
