// Farmhouse renderer. The layout of every page is fixed here, copied from the Farmhouse Networking
// site (hero, proof strip, whom we serve, services grid, calculator, steps
// with photo, advantage ring, reviews, buyer questions, contact form). Models only supply words and
// image prompts as JSON; this file places them, so no section, id, image or link can go missing.
import {brandCss,FONT_PAIRS} from './farmhouse-theme.js';
import {serviceArea,miles,direction,distanceWords} from './service-area.js';

const EM=String.fromCharCode(0x2014),DASH_CLASS='['+String.fromCharCode(0x2012)+'-'+String.fromCharCode(0x2015)+']';
const DASH_ENTITY=new RegExp(['&m'+'dash;','&n'+'dash;','&#82'+'1[12];','&#x20'+'1[34];'].join('|'),'gi');
const DASH_BETWEEN_DIGITS=new RegExp('(\\d)\\s*'+DASH_CLASS+'\\s*(\\d)','g'),DASH_ANY=new RegExp('\\s*'+DASH_CLASS+'\\s*','g');
export function stripDashes(text){return String(text).replace(DASH_ENTITY,EM).replace(DASH_BETWEEN_DIGITS,'$1-$2').replace(DASH_ANY,', ');}
export const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const BANNED=/\b(revolutioni[sz]e|supercharge|cutting[- ]edge|effortless(ly)?|seamless(ly)?|elevate|unleash|next[- ]gen|world[- ]class|harness the power)\b/gi;
// One line of clean text: no markup, no dashes, no banned filler, cut at a word boundary.
export function clean(value,max=600){
  let s=stripDashes(String(value??'').replace(/<[^>]*>/g,' ').replace(/\[\[|\]\]|\{\{|\}\}/g,' ')).replace(BANNED,'').replace(/\s+/g,' ').replace(/\s+([,.;:!?])/g,'$1').trim();
  if(s.length>max){s=s.slice(0,max+1);s=s.slice(0,Math.max(s.lastIndexOf(' '),max*.6)).replace(/[,;:\s]+$/,'');}
  return s;
}
const list=(value,max,len=200)=>(Array.isArray(value)?value:[]).map(v=>clean(v,len)).filter(Boolean).slice(0,max);
const kebab=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
const first=(...values)=>values.find(v=>typeof v==='string'&&v.trim())||'';
const sentence=s=>{s=clean(s,400);return s&&!/[.!?]$/.test(s)?s+'.':s;};
const lower=s=>s?s[0].toLowerCase()+s.slice(1):s;

// Numbers a model writes must already exist in the partner's sources. Sentences with any other figure are removed.
export function numbersOk(text,corpus){
  for(const m of String(text).matchAll(/\$?\d[\d,]*(?:\.\d+)?%?/g)){
    const token=m[0].replace(/[$,%]/g,'').replace(/\.$/,'');
    if(token.replace(/\D/g,'').length<2&&!/[$%]/.test(m[0]))continue;
    if(!new RegExp('(?<!\\d)'+token.replace('.','\\.')+'(?!\\d)').test(corpus))return false;
  }
  return true;
}
// Source text the number check runs against: thousands separators removed so 1,200 and 1200 match.
export function corpusOf(...parts){return parts.map(p=>typeof p==='string'?p:JSON.stringify(p)).join(' ').replace(/(\d),(?=\d)/g,'$1');}
export function guardNumbers(value,corpus){
  if(typeof value==='string'){
    if(numbersOk(value,corpus))return value;
    return value.split(/(?<=[.!?])\s+/).filter(s=>numbersOk(s,corpus)).join(' ');
  }
  if(Array.isArray(value))return value.map(v=>guardNumbers(v,corpus)).filter(v=>v!=='');
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,guardNumbers(v,corpus)]));
  return value;
}

const ICON={
  managed:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',cloud:'<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z"/>',
  security:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',backup:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  compliance:'<path d="M9 12l2 2 4-4"/><rect x="4" y="3" width="16" height="18" rx="2"/>',chip:'<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  people:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M14 20c0-2.5 1.5-4.5 3.5-4.5S21 17 21 20"/>',network:'<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01"/>',
  phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',device:'<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',code:'<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14"/>',
  camera:'<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
};
const ICON_RULES=[[/secur|cyber|threat|firewall|protect|antivirus|soc\b/i,'security'],[/backup|recover|continuity|disaster/i,'backup'],[/complian|hipaa|pci|cmmc|audit|govern/i,'compliance'],[/cloud|365|azure|aws|google workspace|hosting|migrat/i,'cloud'],[/\bai\b|artificial|automation|copilot/i,'chip'],[/co-?managed|staff|consult|vcio|cio|advis|strateg|training/i,'people'],[/network|wi-?fi|wireless|cabl|infrastructure|internet/i,'network'],[/voip|phone|telecom|voice|unified comm/i,'phone'],[/camera|surveillance|video|access control/i,'camera'],[/software|develop|web|app\b|website/i,'code'],[/hardware|device|desktop|laptop|printer|repair|procure|computer/i,'device'],[/report|analytic|data\b|monitor/i,'chart'],[/managed|help ?desk|support|msp/i,'managed']];
export function iconFor(name){const key=(ICON_RULES.find(([re])=>re.test(name))||[,'gear'])[1];return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[key]}</svg>`;}
const VERB_RULES=[[/secur|cyber|threat|firewall/i,'Secured'],[/backup|recover|continuity|disaster/i,'Protected'],[/complian|hipaa|pci|cmmc|audit/i,'Compliant'],[/cloud|365|azure|migrat|hosting/i,'Migrated'],[/\bai\b|artificial|automation/i,'Enabled'],[/co-?managed/i,'Shared'],[/consult|vcio|strateg|advis/i,'Planned'],[/network|wi-?fi|wireless|cabl/i,'Connected'],[/voip|phone|telecom|voice/i,'Connected'],[/hardware|device|desktop|laptop|printer|repair|computer/i,'Maintained'],[/software|develop|web/i,'Built'],[/managed|help ?desk|support/i,'Managed']];
const OK_VERB=/^(Managed|Secured|Protected|Migrated|Connected|Monitored|Supported|Installed|Built|Planned|Maintained|Recovered|Compliant|Trained|Hosted|Designed|Automated|Delivered|Enabled|Shared)$/i;
// Sentences that only say a service exists. They pad a page without telling the buyer anything, so they are removed.
const FILLER=/\b(is|are) (also )?(a |an )?(listed|named)\b|\blisted (as|service|offering|among)|\b(is|are) (also )?(a |an )?(offered|available) (service|offering)|contact [^.]{0,70} to (discuss|learn|find out)|among the company'?s|\bas a core competenc/i;
export const unfill=s=>String(s||'').split(/(?<=[.!?])\s+/).filter(x=>!FILLER.test(x)).join(' ').trim();
const verbFor=name=>(VERB_RULES.find(([re])=>re.test(name))||[,'Delivered'])[1];

export function pagesFor(plan,questions){return ['services',...(plan.industries.length>=2?['industries']:[]),'about',...(questions.length>=3?['faq']:[]),'contact'];}
// Published FAQs stay word for word. When the partner publishes fewer than four, questions written from their own source facts fill in.
export function questionList(plan,copy){
  const published=plan.faqs.map(f=>({question:clean(f.question,200),answer:stripDashes(String(f.answer).replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim(),published:true}));
  const seen=new Set(published.map(f=>f.question.toLowerCase()));
  const written=(published.length>=4?[]:(copy.faq?.items||[])).map(f=>({question:clean(f?.question,160),answer:clean(f?.answer,900)})).filter(f=>f.question&&f.answer.length>=60&&!seen.has(f.question.toLowerCase())&&seen.add(f.question.toLowerCase()));
  return [...published,...written].map(f=>({...f,question:/\?$/.test(f.question)?f.question:f.question.replace(/[.:]$/,'')+'?'})).slice(0,14);
}

// Fills every copy field the pages need. Anything a model left out, or wrote too long, falls back to plain copy built from the plan.
export function completeCopy(plan,raw={}){
  const name=plan.partnerName,city=plan.address.city,place=[city,plan.address.state].filter(Boolean).join(', ');
  const h=raw.home||{},s=raw.services||{},ind=raw.industries||{},ab=raw.about||{},fq=raw.faq||{},ct=raw.contact||{},im=raw.images||{};
  const serviceNames=plan.services.map(x=>x.name),someServices=serviceNames.slice(0,4).join(', ');
  const title=(value,fallback)=>{const t=clean(value,60);return t.length>=10&&t.length<=60?t:clean(fallback,60);};
  const description=(value,fallback)=>{const d=clean(value,160);return d.length>=70?d:clean(fallback,160);};
  const about=sentence(plan.oneSentence)||`${name} provides ${lower(someServices)}.`;
  const home={
    title:title(h.title,`${name} | ${place||'IT Services'}`.length<=60?`${name} | ${place||'IT Services'}`:name),
    description:description(h.description,`${about} Services include ${lower(someServices)}.`),
    pillTag:clean(h.pillTag,14)||(city?'Local':'IT'),pill:clean(h.pill,60)||(place?`IT services for ${place} and beyond`:`${serviceNames[0]} and more`),
    headline:clean(h.headline,70)||`Dependable ${lower(serviceNames[0])}`,accent:clean(h.accent,30),
    lead:clean(h.lead,240)||about,
    serveEyebrow:clean(h.serveEyebrow,30)||'Whom we serve',serveHeadline:clean(h.serveHeadline,70)||'Built around the way your industry works',serveLead:clean(h.serveLead,260)||`Every industry has its own rules, tools and pace. ${name} names the ones it works with below.`,
    servicesEyebrow:clean(h.servicesEyebrow,30)||'What we do',servicesHeadline:clean(h.servicesHeadline,70)||'Every service, explained plainly',servicesLead:clean(h.servicesLead,260)||`One team for what your business runs on. Each service below links to the detail on what ${name} does and how.`,
    calcHeadline:clean(h.calcHeadline,70)||'What is slow IT really costing you?',calcLead:clean(h.calcLead,260)||'Slow logins, dropped Wi-Fi, frozen apps and waiting on help add up. Adjust the sliders to match your team.',
    stepsHeadline:clean(h.stepsHeadline,70)||'Three steps to get started',stepsLead:clean(h.stepsLead,240)||`Getting started with ${name} is a short conversation, not a sales process.`,
    advEyebrow:clean(h.advEyebrow,36)||`Why ${name}`.slice(0,36),advHeadline:clean(h.advHeadline,70)||'What you can expect from us',
    advItems:(Array.isArray(h.advItems)?h.advItems:[]).map(a=>({tag:clean(a?.tag,8),title:clean(a?.title,48),text:clean(a?.text,300),big:clean(a?.big,5),cap:clean(a?.cap,26)})).filter(a=>a.title&&a.text.length>=40).slice(0,3),
    reviewsEyebrow:clean(h.reviewsEyebrow,30)||'In their words',reviewsHeadline:clean(h.reviewsHeadline,70)||'What clients say',
    questionsEyebrow:clean(h.questionsEyebrow,30)||'Straight answers',questionsHeadline:clean(h.questionsHeadline,70)||'What buyers ask first',questionsLead:clean(h.questionsLead,220)||`Plain answers about working with ${name}.`,
    ctaHeadline:clean(h.ctaHeadline,70)||`Talk with ${name}`,ctaLead:clean(h.ctaLead,240)||'Tell us a little about your business and what is getting in the way. We will take it from there.',
    formLabel:clean(h.formLabel,50)||'What is going on with your IT?',formSubmit:clean(h.formSubmit,30)||'Send my message',
    rotator:list(h.rotatorWords,5,24)
  };
  if(!/Every default comes from a cited source/i.test(home.calcLead))home.calcLead+=' Every default comes from a cited source below.';
  if(home.advItems.length<3)home.advItems=plan.steps.map((st,i)=>({tag:'0'+(i+1),title:st.title,text:st.text,big:'0'+(i+1),cap:clean(st.title,26)}));
  home.advItems.forEach((a,i)=>{a.tag||='0'+(i+1);a.big||='0'+(i+1);a.cap||=clean(a.title,26);});
  if(home.rotator.length<2)home.rotator=plan.industries.slice(0,5).map(x=>clean(lower(x.name),24));
  const services={
    title:title(s.title,`IT Services | ${name}`),description:description(s.description,`${name} services: ${lower(serviceNames.slice(0,6).join(', '))}. What each one covers and how to get started.`),
    h1:clean(s.h1,70)||home.servicesHeadline,lead:clean(s.lead,300)||home.servicesLead,items:{}
  };
  for(const svc of plan.services){
    const c=(s.items||{})[svc.id]||{};
    const own=list(c.ticks,8,180).map(unfill).filter(Boolean),ticks=own.length>=3?own:list(svc.points,8,180).map(unfill).filter(Boolean);
    const written=unfill(clean(c.lead,700)),lead=written.length>=80?written:first(unfill(clean(svc.detail,700)),written);
    // A service the sources only name gets a line in the "also offered" list instead of a padded card and section.
    const thin=lead.length<100&&ticks.length<3;
    services.items[svc.id]={verb:OK_VERB.test(clean(c.verb,14))?clean(c.verb,14):verbFor(svc.name),lead,ticks,thin,summary:unfill(clean(c.summary,170))||unfill(clean(svc.summary,170))||(thin?'':clean((lead.match(/^.*?[.!?](?=\s|$)/)||[lead])[0],170))};
  }
  if(plan.services.filter(x=>!services.items[x.id].thin).length<3)for(const x of plan.services)if(services.items[x.id].lead||services.items[x.id].summary)services.items[x.id].thin=false;
  const industries={
    title:title(ind.title,`Industries We Serve | ${name}`),description:description(ind.description,`${name} works with ${lower(plan.industries.slice(0,5).map(x=>x.name).join(', '))}. See what is handled for each.`),
    h1:clean(ind.h1,70)||home.serveHeadline,lead:clean(ind.lead,300)||home.serveLead,tabsHeadline:clean(ind.tabsHeadline,90)||plan.industries.slice(0,5).map(x=>x.name).join(', '),
    everyHeadline:clean(ind.everyHeadline,70)||'The same plain-spoken service, whatever you do',everyLead:clean(ind.everyLead,320)||`Whatever your field, ${name} starts with how your team works and recommends only what fits.`,everyTicks:list(ind.everyTicks,6,180),items:{}
  };
  if(industries.everyTicks.length<3)industries.everyTicks=plan.services.slice(0,5).map(x=>clean(`${x.name}: ${lower(x.summary||x.detail)}`,180));
  for(const item of plan.industries){
    const c=(ind.items||{})[item.id]||{};const ticks=list(c.ticks,4,140);
    industries.items[item.id]={headline:clean(c.headline,80)||`IT for ${lower(item.name)}`,text:clean(c.text,420).length>=60?clean(c.text,420):first(clean(item.detail,420),sentence(item.summary)),ticks:ticks.length>=2?ticks:list(item.points,4,140),big:clean(c.big,7)||clean(item.name,7),cap:clean(c.cap,70)||clean(item.summary,70),summary:clean(c.summary,170)||clean(item.summary,170)||clean(item.detail,170)};
  }
  const story=list(ab.story,3,700);
  const aboutPage={
    title:title(ab.title,`About ${name}`),description:description(ab.description,`About ${name}${place?' in '+place:''}. ${about}`),
    h1:clean(ab.h1,70)||`About ${name}`,lead:clean(ab.lead,300)||about,
    storyHeadline:clean(ab.storyHeadline,70)||'Who we are',story:story.length?story:[about],storyTicks:list(ab.storyTicks,6,180),
    howHeadline:clean(ab.howHeadline,70)||'How we work',howLead:clean(ab.howLead,320)||home.stepsLead,howTicks:list(ab.howTicks,6,180),
    areaHeadline:clean(ab.areaHeadline,70)||(place?`Based in ${place}`:'Where we work'),areaLead:clean(ab.areaLead,260)||(place?`${name} is based in ${place}.`:'')
  };
  if(aboutPage.storyTicks.length<3)aboutPage.storyTicks=serviceNames.slice(0,6);
  if(aboutPage.howTicks.length<3)aboutPage.howTicks=plan.steps.map(st=>clean(`${st.title}: ${lower(st.text)}`,180));
  const faq={title:title(fq.title,`Questions and Answers | ${name}`),description:description(fq.description,`Answers to the questions buyers ask ${name} about services, getting started and support.`),h1:clean(fq.h1,70)||'Questions, answered plainly',lead:clean(fq.lead,260)||home.questionsLead,items:Array.isArray(fq.items)?fq.items:[]};
  const contact={title:title(ct.title,`Contact ${name}`),description:description(ct.description,`Contact ${name}${place?' in '+place:''}${plan.phoneDisplay?' at '+plan.phoneDisplay:''}. ${home.ctaLead}`),h1:clean(ct.h1,70)||home.ctaHeadline,lead:clean(ct.lead,260)||home.ctaLead,sideHeadline:clean(ct.sideHeadline,60)||'Reach a person',sideLead:clean(ct.sideLead,300)||'Call, email or send the form. Tell us what is going on and what you would like to see change.'};
  const scene=(value,fallback)=>({prompt:clean(value?.prompt,420).length>=40?clean(value.prompt,420):fallback,alt:clean(value?.alt,140)||clean(fallback.replace(/^Photorealistic (wide )?photograph of /i,'').replace(/,.*$/,''),140)});
  const images={
    hero:scene(im.hero,`Photorealistic wide photograph of a calm modern small business office at dusk with glowing monitors and a tidy network cabinet${place?', the kind of workplace found in '+place:''}, cinematic natural light`),
    start:scene(im.start,'Photorealistic photograph of neatly organized color-coded network cables plugged into a switch in a server rack, shallow depth of field'),
    adv:scene(im.adv,'Photorealistic photograph of a small business team workspace with laptops on a shared table and a wall-mounted screen, warm daylight'),
    about:scene(im.about,'Photorealistic photograph of a bright small office with desks, monitors and a whiteboard, morning light through windows'),
    industries:Object.fromEntries(plan.industries.map(x=>[x.id,scene((im.industries||{})[x.id],`Photorealistic photograph of a ${lower(x.name)} workplace interior with computers on desks, natural light`)])),
    services:Object.fromEntries(plan.services.map(x=>[x.id,scene((im.services||{})[x.id],'Photorealistic photograph of '+(SERVICE_SCENES.find(([re])=>re.test(x.name))||[,'modern office IT equipment: a laptop on a docking station, two monitors and a small network cabinet'])[1]+', shallow depth of field, natural light')]))
  };
  return {home,services,industries,about:aboutPage,faq,contact,images};
}

const SUFFIX=', empty of people, no text, no words, no letters, no logos, no signage, no watermark';
// The pictures every site gets, in priority order. Seven at minimum when the plan allows it.
// A plain scene for a service photo when the copy model gave no brief.
const SERVICE_SCENES=[[/secur|cyber|firewall|protect|threat/i,'a rack-mounted firewall appliance with green status lights in a tidy network cabinet'],[/backup|recovery|continuity|disaster/i,'network storage drives in a labeled rack shelf'],[/cloud|365|azure|aws|migrat|hybrid|infrastructure|server/i,'a modern data center aisle with rows of server cabinets and blue indicator lights'],
  [/network|wi-?fi|wireless|cabling|connectivity/i,'a ceiling-mounted wireless access point above tidy cable trays in an open office'],[/phone|voip|voice|communicat|collab|teams/i,'a meeting room with a wall screen, a conference speaker and a headset on the table'],[/help ?desk|support|managed|service desk|monitor/i,'an IT support workstation with dual monitors and a headset on a tidy desk'],
  [/\bai\b|automation|data|analytic|software|develop/i,'a workstation with two large monitors in a bright modern office'],[/consult|strategy|advis|vcio|complian|audit|assess/i,'a meeting room table with laptops, notebooks and a wall screen']];
export function imageSlots(plan,copy,max=16){
  const slots=[{key:'hero',file:'hero.webp',width:1344,height:768,...copy.images.hero},{key:'start',file:'start.webp',width:1344,height:768,...copy.images.start},
    ...plan.services.filter(s=>!copy.services.items[s.id].thin).slice(0,6).map(s=>({key:'svc-'+s.id,file:`service-${s.id}.webp`,width:1024,height:768,...copy.images.services[s.id]})),
    ...(plan.industries.length>=2?plan.industries.slice(0,6):[]).map(x=>({key:'ind-'+x.id,file:`industry-${x.id}.webp`,width:1024,height:768,...copy.images.industries[x.id]})),
    {key:'about',file:'about.webp',width:1024,height:768,...copy.images.about},{key:'adv',file:'advantage.webp',width:1344,height:768,...copy.images.adv}];
  return slots.slice(0,max).map(s=>({...s,prompt:s.prompt+SUFFIX,alt:/^illustrative/i.test(s.alt)?s.alt:'Illustrative photo: '+lower(s.alt)}));
}

function head(plan,page,graph){
  const business={'@type':'LocalBusiness','@id':plan.homeUrl+'#business',name:plan.partnerName,url:plan.homeUrl};
  if(plan.phoneTel)business.telephone=plan.phoneTel;
  const ld=JSON.stringify({'@context':'https://schema.org','@graph':graph||[business]},null,2).replace(/<\//g,'<\\/');
  return `<!doctype html>
<html lang="en-US" data-slug="{{SLUG}}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<link rel="canonical" href="${esc(page.canonical||plan.homeUrl)}">
<link rel="icon" type="image/svg+xml" href="{{P}}favicon.svg">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(page.canonical||plan.homeUrl)}">
<meta property="og:site_name" content="${esc(plan.partnerName)}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">
${ld}
</script>
<style>
{{CSS}}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<!--@include partials/nav.html-->
`;
}
const FOOT=`
</main>

<!--@include partials/footer.html-->
</body>
</html>
`;
const pageHero=(crumb,eyebrow,h1,lead)=>`
<header class="page-hero alt" id="top">
  <div class="wrap">
    <p class="crumbs"><a href="{{U:}}">Home</a> <span aria-hidden="true">/</span> ${esc(crumb)}</p>
    <span class="eyebrow">${esc(eyebrow)}</span>
    <h1>${esc(h1)}</h1>
    <p class="lead">${esc(lead)}</p>
  </div>
</header>

<main id="main">
`;
const img=(image,cls,lazy=true)=>image?`<img class="${cls}" src="{{P}}img/${esc(image.file)}" alt="${esc(image.alt)}" width="${image.width}" height="${image.height}"${lazy?' loading="lazy"':' fetchpriority="high"'}>`:'';
const ticks=items=>items.length?`<ul class="ticks">${items.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:'';
const steps=(plan,reveal=' reveal',cls='')=>`<ol class="steps${cls}">
      ${plan.steps.map(s=>`<li class="step${reveal}"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('\n      ')}
    </ol>`;
const contactButtons=plan=>[plan.phoneTel?`<a class="btn btn-primary" href="tel:${esc(plan.phoneTel)}">Call ${esc(plan.phoneDisplay)}</a>`:'',plan.email?`<a class="btn btn-ghost" href="mailto:${esc(plan.email)}">${esc(plan.email)}</a>`:''].filter(Boolean).join('\n        ');
const previewMsg=plan=>esc(['Preview only. No information was sent or stored.',plan.phoneDisplay||plan.email?`Please ${[plan.phoneDisplay?'call '+plan.phoneDisplay:'',plan.email?'email '+plan.email:''].filter(Boolean).join(' or ')}.`:''].filter(Boolean).join(' '));
// With leads on, the form posts to the Channel Services origin from site.js; otherwise it is the preview-only form.
const formAttrs=plan=>plan.channel?`data-channel="${esc(plan.channel.endpoint)}" data-sending="Sending..." data-thanks="Thank you. We got your message and will reply soon." data-failed="${previewMsg(plan).replace('Preview only. No information was sent or stored.','Sorry, that did not send.')}"`:`data-preview-msg="${previewMsg(plan)}"`;
const privacy=plan=>plan.privacyUrl?`<p class="note full">See our <a href="${esc(plan.privacyUrl)}">privacy policy</a>.</p>`:'';
const sameSite=(url,plan)=>{try{return new URL(url).hostname.replace(/^www\./,'')===new URL(plan.homeUrl).hostname.replace(/^www\./,'')?url:'';}catch{return '';}};

// The partner's own logo when it was downloaded, otherwise a lettermark beside the name.
const brandMark=(plan,lazy=false)=>plan.logo?`<img class="logo-real" src="{{P}}img/${esc(plan.logo.file)}" alt="${esc(plan.partnerName)} logo" width="${plan.logo.width}" height="${plan.logo.height}"${lazy?' loading="lazy"':''}>`:`<img class="logo-mark" src="{{P}}img/logo.svg" alt="${esc(plan.partnerName)} logo" width="40" height="40"${lazy?' loading="lazy"':''}><span>${esc(plan.logoWord)}${plan.logoSubword?`<small>${esc(plan.logoSubword)}</small>`:''}</span>`;
function nav(plan,pages){
  const tel=plan.phoneTel?`<li class="menu-only"><a href="tel:${esc(plan.phoneTel)}">Call ${esc(plan.phoneDisplay)}</a></li>`:'';
  return `<!-- Shared nav, included on every page. -->
<nav class="nav alt" id="nav" aria-label="Main">
  <!--CONCEPT-->
  <div class="wrap">
    <a class="logo" href="{{U:}}" aria-label="${esc(plan.partnerName)} home">
      ${brandMark(plan)}
    </a>
    <ul class="nav-links" id="navLinks">
      <li><a href="{{U:services}}">Services</a></li>
      ${pages.includes('industries')?`<li><a href="{{U:industries}}">${esc(plan.navIndustries)}</a></li>`:''}
      <li><a href="{{U:about}}">About</a></li>
      ${pages.includes('faq')?'<li><a href="{{U:faq}}">FAQ</a></li>':''}
      <li class="menu-only"><a href="{{U:contact}}">${esc(plan.primaryCta)}</a></li>
      ${tel}
    </ul>
    <div class="nav-cta">
      ${plan.phoneTel?`<a class="phone" href="tel:${esc(plan.phoneTel)}"><span>Call us</span>${esc(plan.phoneDisplay)}</a>`:''}
      <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="navLinks" aria-label="Open menu"><span></span><span></span><span></span></button>
    </div>
  </div>
</nav>
`;
}
function footer(plan,pages,hasArea,area){
  const a=plan.address,addr=[a.street,[a.city,[a.state,a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).map(esc).join('<br>');
  const reach=[addr?`<li>${addr}</li>`:'',plan.hours?`<li>${esc(plan.hours)}</li>`:'',plan.phoneTel?`<li><a href="tel:${esc(plan.phoneTel)}">${esc(plan.phoneDisplay)}</a></li>`:'',plan.email?`<li><a href="mailto:${esc(plan.email)}">${esc(plan.email)}</a></li>`:''].join('');
  return `<!-- Shared footer, cookie notice and script, included on every page. -->
<footer class="alt">
  <div class="wrap">
    <div class="foot">
      <div>
        <a class="logo" href="{{U:}}">${brandMark(plan,true)}</a>
        <p style="margin-top:16px;max-width:320px">${esc(sentence(plan.oneSentence))}</p>
        ${plan.socialUrl?`<p style="margin-top:16px"><a href="${esc(plan.socialUrl)}" target="_blank" rel="noopener">Follow ${esc(plan.partnerName)}</a></p>`:''}
      </div>
      <div>
        <h2 class="fh">Services</h2>
        <ul>${plan.services.slice(0,7).map(s=>`<li><a href="{{U:services}}#${s.id}">${esc(s.name)}</a></li>`).join('')}</ul>
      </div>
      <div>
        <h2 class="fh">Company</h2>
        <ul><li><a href="{{U:about}}">About</a></li>${pages.includes('industries')?`<li><a href="{{U:industries}}">${esc(plan.navIndustries)}</a></li>`:''}${hasArea?'<li><a href="{{U:about}}#area">Where we work</a></li>':''}${area&&area.cities.length?'<li><a href="{{U:service-area}}">Cities we serve</a></li>':''}${pages.includes('faq')?'<li><a href="{{U:faq}}">FAQ</a></li>':''}<li><a href="{{U:contact}}">Contact</a></li><li><a href="${esc(plan.homeUrl)}">${esc(plan.partnerName)} website</a></li></ul>
      </div>
      <div>
        <h2 class="fh">Get in touch</h2>
        <ul>${reach||`<li><a href="{{U:contact}}">${esc(plan.primaryCta)}</a></li>`}</ul>
      </div>
    </div>
    <div class="legal"><span>&copy; ${new Date().getFullYear()} ${esc(plan.partnerName)}. All rights reserved.</span><span>Photos are illustrative.${plan.privacyUrl?` <a href="${esc(plan.privacyUrl)}">Privacy Policy</a>`:''}</span></div>
  </div>
</footer>

<div id="cookie-notice" role="region" aria-label="Cookie notice" hidden>
  <p>We use only essential cookies to run this site. No tracking.${plan.privacyUrl?` See our <a href="${esc(plan.privacyUrl)}">privacy policy</a>.`:''}</p>
  <button class="btn" type="button" id="cookie-ok">Got it</button>
</div>

<script src="{{P}}site.js" defer></script>
`;
}

function proofItems(plan){
  const items=plan.proof.map(p=>({big:clean(p.big,16),small:clean(p.small,90)})).filter(p=>p.big&&p.small);
  const derived=[plan.yearFounded?{big:plan.yearFounded,small:`${plan.partnerName} has served clients since ${plan.yearFounded}`,plain:true}:null,{big:String(plan.services.length),unit:plan.services.length===1?'service':'services',small:'Each one explained on the services page'},plan.industries.length>=2?{big:String(plan.industries.length),unit:'industries',small:'With the needs named for each'}:null,plan.address.city?{big:[plan.address.city,plan.address.state].filter(Boolean).join(', '),small:'Where the team is based'}:null].filter(Boolean);
  for(const d of derived){if(items.length>=4)break;if(!items.some(i=>i.big===d.big))items.push(d);}
  return items.slice(0,4);
}
function proofStrip(plan,v=0){
  const items=proofItems(plan);if(items.length<2)return '';
  const big=p=>!p.plain&&/^\d{1,5}$/.test(p.big)?`<span data-count="${p.big}">${p.big}</span>${p.unit?' '+esc(p.unit):''}`:esc(p.big)+(p.unit?' '+esc(p.unit):'');
  return `
<section class="proof${['',' proof-center',' proof-cards'][v]}" aria-label="${esc(plan.partnerName)} at a glance">
  <div class="wrap">
    <ul class="proof-grid">
      ${items.map(p=>`<li class="reveal"><strong>${big(p)}</strong><span>${esc(p.small)}</span></li>`).join('\n      ')}
    </ul>
    <p class="proof-src fine">Figures from ${esc(plan.partnerName)}'s own website.</p>
  </div>
</section>
`;
}
function trustItems(plan){
  const place=[plan.address.city,plan.address.state].filter(Boolean).join(', ');
  return [plan.reviews.length>=2&&plan.ratingText?{stars:true,small:plan.ratingText}:null,plan.yearFounded?{big:plan.yearFounded,small:'Serving clients since'}:null,place?{big:place,small:'Based in'}:null,{big:`${plan.services.length} services`,small:'From one team'},plan.industries.length>=2?{big:`${plan.industries.length} industries`,small:'Served by name'}:null].filter(Boolean).slice(0,3);
}
function headline(home,rotator){
  let text=esc(home.headline);
  if(home.accent&&home.headline.includes(home.accent))text=text.replace(esc(home.accent),`<span class="grow">${esc(home.accent)}</span>`);
  if(rotator.length>=2)text+=` for <span class="rotator" id="rot" data-words="${esc(rotator.join('|'))}">${esc(rotator[0])}</span>`;
  return text;
}
function wheel(theme,item){
  const t=theme.tokens;
  return `<div class="wheel reveal">
      <svg viewBox="0 0 400 400" role="img" aria-label="Ring that cycles through the three commitments listed beside it">
        <defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="${t['alt-link']}"/><stop offset="1" stop-color="${t['alt-accent']}"/></linearGradient></defs>
        <circle cx="200" cy="200" r="170" fill="none" stroke="${t['alt-line']}" stroke-width="2"/>
        <circle cx="200" cy="200" r="130" fill="none" stroke="${t['alt-line']}" stroke-width="2" stroke-dasharray="4 8"/>
        <circle id="arc" cx="200" cy="200" r="170" fill="none" stroke="url(#g1)" stroke-width="8" stroke-linecap="round" stroke-dasharray="1068" stroke-dashoffset="1068" transform="rotate(-90 200 200)"/>
        <g id="orbit"><circle cx="200" cy="30" r="9" fill="${t['alt-text']}"/></g>
        <text x="200" y="198" text-anchor="middle" font-family="Georgia,serif" font-weight="800" font-size="64" fill="${t['alt-accent']}" id="wheelBig">${esc(item.big)}</text>
        <text x="200" y="232" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="600" font-size="17" fill="${t['alt-muted']}" id="wheelCap">${esc(item.cap)}</text>
      </svg>
    </div>`;
}

// Stream module: the partner's services and industries flow into one core, and one line runs out to the contact button.
// The builder adds it only when the facts can carry the picture: four or more services and three or more industries.
const IND_ICON={health:'<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',legal:'<path d="M12 4v16M8 20h8M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
  factory:'<path d="M3 21V10l6 4v-4l6 4V5h4v16zM3 21h18"/>',school:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',store:'<path d="M4 9l2-5h12l2 5M4 9v11h16V9M10 20v-5h4v5"/>',
  bank:'<path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>',faith:'<path d="M12 2v4M10 4h4M7 21v-9l5-5 5 5v9zM10 21v-4a2 2 0 0 1 4 0v4"/>',
  building:'<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01"/>'};
const IND_RULES=[[/health|medic|dental|clinic|hospital|\bcare\b|pharm|veterin/i,'health'],[/\blaw\b|legal|attorney/i,'legal'],[/manufactur|industrial|factory|engineer|construct/i,'factory'],[/school|educat|universit|college|k-12/i,'school'],[/retail|restaurant|hospitality|shop|store/i,'store'],[/bank|financ|accounting|insur|credit/i,'bank'],[/church|faith|ministr|religio|nonprofit|non-profit/i,'faith']];
export function industryIcon(name){return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IND_ICON[(IND_RULES.find(([re])=>re.test(name))||[,'building'])[1]]}</svg>`;}
export const streamFits=plan=>plan.services.length>=4&&plan.industries.length>=3;
function stream(plan){
  if(!streamFits(plan))return '';
  const groups=[['services','Services',plan.services.slice(0,6).map(s=>[iconFor(s.name),s.name])],['industries',plan.navIndustries||'Industries',plan.industries.slice(0,6).map(x=>[industryIcon(x.name),x.name])]];
  return `
<section id="stream" aria-labelledby="stream-h">
  <div class="wrap">
    <div class="stream-head reveal">
      <div><span class="eyebrow">How it connects</span><h2 id="stream-h">Everything runs through ${esc(plan.partnerName)}</h2></div>
      <div class="tabs stream-tabs" role="tablist" aria-label="Show">
        ${groups.map(([id,label],i)=>`<button class="tab" type="button" role="tab" id="st-${id}" aria-controls="stream-${id}" aria-selected="${i?'false':'true'}">${esc(label)}</button>`).join('\n        ')}
      </div>
    </div>
    <div class="alt stream-card reveal">
      <div class="stream-stage" data-stream>
        <canvas class="stream-canvas" aria-hidden="true"></canvas>
        <p class="stream-live"><i aria-hidden="true"></i>Connected</p>
        ${groups.map(([id,,items],i)=>`<div class="stream-panel" role="tabpanel" id="stream-${id}" aria-labelledby="st-${id}"${i?' hidden':''}><ul class="stream-list">${items.map(([ic,name])=>`<li><span class="stream-ico">${ic}</span>${esc(name)}</li>`).join('')}</ul></div>`).join('\n        ')}
        <p class="stream-core">${esc(plan.logoWord||plan.partnerName)}</p>
      </div>
      <div class="stream-foot"><p>Questions about any of these?</p><a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a></div>
    </div>
  </div>
</section>
`;
}

// Design variations. Every site has the same modules; the version of each and the order of the middle ones differ.
const LAYOUTS=[['serve','services','calc','start','advantage','reviews','qa'],['services','serve','advantage','calc','reviews','qa','start'],['calc','services','start','advantage','serve','qa','reviews']],SVC_CLASS=['',' svc-rows',' svc-feature'];
export const DESIGN_KEYS=['hero','services','layout','tool','advantage','steps','reviews','qa','serve','proof'];
const pick=(design={})=>Object.fromEntries(DESIGN_KEYS.map(k=>[k,(Number(design[k])||0)%3]));
// The nth site's mix. Hero, tool and advantage never match the site built right before it.
export const dealDesign=n=>({hero:n%3,services:(n+Math.floor(n/3))%3,layout:(2*n+Math.floor(n/9))%3,tool:(n+Math.floor(n/2))%3,advantage:(n+Math.floor(n/4))%3,steps:(2*n+Math.floor(n/5))%3,reviews:(n+Math.floor(n/7))%3,qa:(2*n+Math.floor(n/2))%3,serve:(n+Math.floor(n/5))%3,proof:(2*n+Math.floor(n/3))%3});
export const nextDesign=(design={})=>Object.fromEntries(DESIGN_KEYS.map(k=>[k,((Number(design[k])||0)+1)%3]));
// Self-check questions. A question is only asked when the partner sells a service whose name matches it.
const CHECKS=[
  [/back ?up|recover|continuity|disaster/i,'Have you restored a file from your backups in the last 90 days?','Test a restore to prove the backups work.'],
  [/secur|cyber|threat|endpoint|antivirus|\bmdr\b|\bedr\b|\bsoc\b/i,'Does every staff login use multi-factor authentication?','Turn on multi-factor authentication for every login.'],
  [/secur|cyber|phish|awareness/i,'Has your team had phishing training in the last 12 months?','Run phishing training for the whole team.'],
  [/managed|help ?desk|support|monitor|maintenance|it services/i,'Are updates and patches applied to every computer on a set schedule?','Put every computer on a patching schedule.'],
  [/managed|help ?desk|support/i,'Does everyone on your team know who to contact when something breaks?','Give the team one place to report IT problems.'],
  [/cloud|microsoft|365|office|azure|google workspace|migration/i,'Are your cloud email and files backed up separately from the provider that hosts them?','Back up cloud email and files separately.'],
  [/network|wi-?fi|wireless|firewall|infrastructure|cabling/i,'Is guest Wi-Fi kept separate from the network your business systems use?','Separate guest Wi-Fi from business systems.'],
  [/complian|hipaa|cmmc|\bpci\b|audit|risk assess|governance/i,'Could you hand an auditor a written security policy today?','Write down your security policy.'],
  [/voip|phone|telecom|unified comm|voice/i,'Would your phones keep working if the office internet went down?','Plan how calls are answered during an outage.'],
  [/consult|strateg|vcio|planning|budget|procure|hardware|lifecycle/i,'Do you have a written plan and budget for replacing aging equipment?','Plan and budget equipment replacement.']];
export const checkQuestions=services=>CHECKS.map(([re,q,fix])=>{const s=services.find(x=>re.test(x.name));return s?{q,fix,id:s.id}:null;}).filter(Boolean).slice(0,6);
function homePage(plan,copy,images,theme,pages,questions,design){
  const d=pick(design);
  const shown=plan.services.filter(s=>!copy.services.items[s.id].thin).slice(0,12),checks=checkQuestions(plan.services);
  // The tool falls back when the services cannot support it: the self-check needs three matching questions, the shortlist three services.
  const toolV=[d.tool,1,2,0].find(v=>v===0||(v===1?checks.length>=3:shown.length>=3));
  const toolCta=[plan.secondaryCta,'Take the IT self-check','Build your shortlist'][toolV];
  // Card photos show only when every card in the row has one, so a row never mixes photo cards with bare ones.
  const svcPics=shown.length>0&&shown.every(s=>images['svc-'+s.id]),indPics=plan.industries.length>0&&plan.industries.every(x=>images['ind-'+x.id]);
  const advPhoto=images.adv?`<figure class="adv-photo reveal">${img(images.adv,'adv-img')}</figure>`:'';
  const h=copy.home,hasInd=pages.includes('industries'),rot=hasInd?h.rotator:[];
  const business={'@type':'LocalBusiness','@id':plan.homeUrl+'#business',name:plan.partnerName,url:plan.homeUrl,description:sentence(plan.oneSentence)};
  if(plan.phoneTel)business.telephone=plan.phoneTel;if(plan.email)business.email=plan.email;if(plan.yearFounded)business.foundingDate=plan.yearFounded;
  const a=plan.address;if(a.city)business.address={'@type':'PostalAddress',...(a.street?{streetAddress:a.street}:{}),addressLocality:a.city,...(a.state?{addressRegion:a.state}:{}),...(a.zip?{postalCode:a.zip}:{}),addressCountry:'US'};
  if(plan.cities.length)business.areaServed=plan.cities.map(c=>`${c.name}, ${c.st}`);if(plan.socialUrl)business.sameAs=[plan.socialUrl];
  const graph=[business,{'@type':'WebSite','@id':plan.homeUrl+'#website',url:plan.homeUrl,name:plan.partnerName,publisher:{'@id':plan.homeUrl+'#business'}},
    {'@type':'HowTo',name:`How to get started with ${plan.partnerName}`,step:plan.steps.map((s,i)=>({'@type':'HowToStep',position:i+1,name:s.title,text:s.text}))},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:plan.homeUrl}]}];
  const trust=trustItems(plan).map(t=>t.stars?`<div class="trust-item"><span class="stars" aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span>${esc(t.small)}</div>`:`<div class="trust-item"><strong>${esc(t.big)}</strong>${esc(t.small)}</div>`).join('\n      ');
  const serve=hasInd?`
<section id="serve" aria-labelledby="serve-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">${esc(h.serveEyebrow)}</span>
      <h2 id="serve-h">${esc(h.serveHeadline)}</h2>
      <p class="lead">${esc(h.serveLead)}</p>
    </div>
    <ul class="teasers${['',' teasers-rows',' teasers-big'][d.serve]}">
      ${plan.industries.map(x=>`<li><a${indPics?' class="has-img"':''} href="{{U:industries}}#${x.id}">${indPics?img(images['ind-'+x.id],'teaser-img'):''}<strong>${esc(x.name)}</strong><span>${esc(copy.industries.items[x.id].summary)}</span></a></li>`).join('\n      ')}
    </ul>
  </div>
</section>
`:'';
  const quote=(r,cls='quote')=>`<figure class="${cls}"><p>"${esc(r.text.replace(/^["“]+|["”]+$/g,''))}"</p><figcaption class="who"><span class="avatar" aria-hidden="true">${esc(r.name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase())}</span>${esc(r.name)}</figcaption></figure>`;
  // Three versions of the reviews: a moving row, a still grid, or one large review beside two smaller ones.
  const reviews=plan.reviews.length>=2?`
<section id="reviews" aria-labelledby="reviews-h">
  <div class="wrap reveal">
    <span class="eyebrow">${esc(h.reviewsEyebrow)}</span>
    <h2 id="reviews-h">${esc(h.reviewsHeadline)}</h2>
    ${plan.ratingText?`<div class="rating"><span class="stars" aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span><span>${esc(plan.ratingText)}${plan.reviewsUrl?` <a href="${esc(plan.reviewsUrl)}">Read all reviews</a>`:''}</span></div>`:''}
  </div>
  ${[`<div class="marquee"><div class="track" id="track">
    ${plan.reviews.map(r=>quote(r)).join('\n    ')}
  </div></div>`,`<div class="wrap"><div class="quotes-grid">
    ${plan.reviews.slice(0,6).map(r=>quote(r,'quote reveal')).join('\n    ')}
  </div></div>`,`<div class="wrap"><div class="quotes-lead">
    ${quote(plan.reviews[0],'quote quote-big reveal')}
    <div class="quotes-side">${plan.reviews.slice(1,3).map(r=>quote(r,'quote reveal')).join('\n    ')}</div>
  </div></div>`][d.reviews]}
</section>
`:'';
  // Three versions of the buyer questions: cards, an accordion, or a ruled two-column list.
  const qaItems=questions.slice(0,4);
  const qa=questions.length>=3?`
<section class="alt" id="questions" aria-labelledby="questions-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">${esc(h.questionsEyebrow)}</span>
      <h2 id="questions-h">${esc(h.questionsHeadline)}</h2>
      <p class="lead">${esc(h.questionsLead)} <a href="{{U:faq}}">See every question</a>.</p>
    </div>
    ${d.qa===1?`<div class="qa-acc reveal">
      ${qaItems.map((q,i)=>`<details${i?'':' open'}><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('\n      ')}
    </div>`:`<div class="qa-grid${d.qa===2?' qa-rules':''}">
      ${qaItems.map(q=>`<div class="qa reveal"><h3>${esc(q.question)}</h3><p>${esc(q.answer)}</p></div>`).join('\n      ')}
    </div>`}
  </div>
</section>
`:'';
  const heroText=`<span class="pill"><b>${esc(h.pillTag)}</b> ${esc(h.pill)}</span>
    <h1>${headline(h,rot)}</h1>
    <p class="lead">${esc(h.lead)}</p>
    <div class="ctas">
      <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)} <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
      <a class="btn btn-ghost" href="#calc">${esc(toolCta)}</a>
    </div>`,trustRow=`<div class="trust">
      ${trust}
    </div>`;
  // Three versions of the hero: photo behind the text, photo beside it, or centered text over a wide photo.
  const hero=[`
<header class="hero alt" id="top">
  ${img(images.hero,'hero-bg',false)}
  <div class="wrap">
    ${heroText}
    ${trustRow}
  </div>
</header>`,`
<header class="hero hero-split alt" id="top">
  <div class="wrap hero-cols">
    <div>
    ${heroText}
    ${trustRow}
    </div>
    ${images.hero?`<figure class="hero-photo">${img(images.hero,'hero-pic',false)}</figure>`:''}
  </div>
</header>`,`
<header class="hero hero-center alt" id="top">
  <div class="wrap">
    ${heroText}
    ${images.hero?`<figure class="hero-wide">${img(images.hero,'hero-pic',false)}</figure>`:''}
    ${trustRow}
  </div>
</header>`][d.hero];
  const services=`
<section class="alt" id="services" aria-labelledby="services-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">${esc(h.servicesEyebrow)}</span>
      <h2 id="services-h">${esc(h.servicesHeadline)}</h2>
      <p class="lead">${esc(h.servicesLead)}</p>
    </div>
    <div class="services${SVC_CLASS[d.services]}" id="svcGrid">
      ${shown.map(s=>`<article class="svc reveal">${svcPics?img(images['svc-'+s.id],'svc-img'):''}<div class="ico">${iconFor(s.name)}</div><span class="verb">${esc(copy.services.items[s.id].verb)}</span><h3><a href="{{U:services}}#${s.id}">${esc(s.name)}</a></h3><p>${esc(copy.services.items[s.id].summary)}</p></article>`).join('\n      ')}
    </div>
    ${plan.services.some(s=>copy.services.items[s.id].thin)?`<p class="also reveal">Also offered: ${plan.services.filter(s=>copy.services.items[s.id].thin).map(s=>`<a href="{{U:services}}#${s.id}">${esc(s.name)}</a>`).join(', ')}.</p>`:''}
    <p class="more reveal"><a class="btn btn-ghost" href="{{U:services}}">See every service in detail</a></p>
  </div>
</section>
`;
  const calc=`
<section id="calc" aria-labelledby="calc-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">IT downtime calculator</span>
      <h2 id="calc-h">${esc(h.calcHeadline)}</h2>
      <p class="lead">${esc(h.calcLead)}</p>
    </div>
    <div class="calc reveal">
      <div class="card">
        <div class="field">
          <label class="lbl" for="staff">Staff members <output id="staffOut" for="staff">12</output></label>
          <input type="range" id="staff" min="1" max="150" value="12" data-out="staffOut">
        </div>
        <div class="field">
          <label class="lbl" for="mins">Minutes lost per person, per day <output id="minsOut" for="mins">22</output></label>
          <input type="range" id="mins" min="5" max="60" value="22" data-out="minsOut">
          <small>Default: 22 minutes, the average US office workers reported losing to tech issues each day.<sup><a href="#src1">1</a></sup></small>
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="lbl" for="rate">Hourly cost per employee <output id="rateOut" for="rate">$47</output></label>
          <input type="range" id="rate" min="15" max="150" value="47" data-out="rateOut" data-prefix="$">
          <small>Default: $46.89, the average employer cost per hour worked (wages plus benefits) in US private industry, rounded.<sup><a href="#src2">2</a></sup></small>
        </div>
      </div>
      <div class="result" aria-live="polite">
        <div>
          <span class="eyebrow">Estimated yearly cost of IT friction</span>
          <div class="money" id="money">$0</div>
          <p id="hours">0 hours a year</p>
          <p class="formula" id="formula"></p>
        </div>
        <div>
          <a class="btn btn-primary" href="{{U:contact}}" style="margin-top:24px">${esc(plan.primaryCta)}</a>
          <p class="fine" style="margin-top:16px">An illustrative estimate, not a quote. The 22-minute figure is self-reported survey data, and your team may lose more or less.</p>
        </div>
      </div>
    </div>
    <ol class="sources reveal">
      <li id="src1">Robert Half Technology survey of 300+ US office workers, <a href="https://press.roberthalf.com/2016-03-22-Wasted-Workday-Employees-Lose-Over-Two-Weeks-Each-Year-Due-To-IT-Related-Issues" target="_blank" rel="noopener">"Wasted Workday"</a>, March 2016. Annualized the way the survey did: 5 days a week, 50 weeks a year.</li>
      <li id="src2">US Bureau of Labor Statistics, <a href="https://www.bls.gov/opub/ted/2026/compensation-costs-for-private-industry-workers-averaged-46-89-per-hour-worked-in-june-2026.htm" target="_blank" rel="noopener">Employer Costs for Employee Compensation</a>, private industry, June 2026.</li>
    </ol>
  </div>
</section>
`;
  const check=toolV===1?`
<section id="calc" aria-labelledby="calc-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">IT self-check</span>
      <h2 id="calc-h">How ready is your IT?</h2>
      <p class="lead">${checks.length} yes-or-no questions, one for each area ${esc(plan.partnerName)} can help with. Your answers stay in your browser.</p>
    </div>
    <div class="hc reveal">
      <form class="hc-qs" id="hcForm" aria-describedby="hcNote">
        ${checks.map((c,i)=>`<fieldset class="hq" data-fix="${esc(c.fix)}" data-href="{{U:services}}#${c.id}"><legend><span class="hq-n">${String(i+1).padStart(2,'0')}</span>${esc(c.q)}</legend><div class="hq-opts"><input type="radio" id="q-${i}-yes" name="q-${i}" value="yes"><label for="q-${i}-yes">Yes</label><input type="radio" id="q-${i}-no" name="q-${i}" value="no"><label for="q-${i}-no">No</label><input type="radio" id="q-${i}-na" name="q-${i}" value="na"><label for="q-${i}-na">Not sure</label></div></fieldset>`).join('\n        ')}
      </form>
      <aside class="hc-result card" aria-live="polite">
        <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" id="hcRing"/></svg>
        <div class="hc-score"><strong id="hcScore">0</strong><span>/100</span></div>
        <p class="hc-grade" id="hcGrade">Answer the questions to see your score</p>
        <p class="hc-progress" id="hcProgress">0 answered</p>
        <div id="hcFixes" hidden><h3 class="hc-fh">Your top fixes</h3><ol class="hc-list" id="hcList"></ol></div>
        <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
        <p class="fine" id="hcNote">A self-check to start a conversation, not a security audit. "Not sure" answers are left out of the score.</p>
      </aside>
    </div>
  </div>
</section>
`:'';
  const picker=toolV===2?`
<section id="calc" aria-labelledby="calc-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">Build your shortlist</span>
      <h2 id="calc-h">What do you need help with?</h2>
      <p class="lead">Pick the areas that matter to you and see what ${esc(plan.partnerName)} offers for each one. Your choices stay in your browser.</p>
    </div>
    <div class="pick reveal">
      <form class="pick-opts card" id="pickForm" aria-label="Areas you need help with">
        ${shown.map((s,i)=>`<div class="pick-opt"><input type="checkbox" id="pk-${i}" data-name="${esc(s.name)}" data-text="${esc(copy.services.items[s.id].summary)}" data-href="{{U:services}}#${s.id}"><label for="pk-${i}">${esc(s.name)}</label></div>`).join('\n        ')}
      </form>
      <div class="result" aria-live="polite">
        <div>
          <span class="eyebrow">Your shortlist</span>
          <p class="pick-count" id="pickCount">Nothing picked yet</p>
          <p id="pickEmpty">Pick one or more areas to see what fits.</p>
          <ul class="pick-list" id="pickList"></ul>
        </div>
        <div>
          <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
        </div>
      </div>
    </div>
  </div>
</section>
`:'';
  // Three versions of the getting-started steps: cards under the photo, a stacked line beside it, or plain numerals.
  const start=`
<section id="start" aria-labelledby="start-h">
  <div class="wrap${d.steps===1?' start-split':''}">
    <div class="reveal">
      <span class="eyebrow">How to get started</span>
      <h2 id="start-h">${esc(h.stepsHeadline)}</h2>
      <p class="lead">${esc(h.stepsLead)}</p>
      ${img(images.start,'start-img')}
    </div>
    ${steps(plan,' reveal',['',' steps-stack',' steps-plain'][d.steps])}
  </div>
</section>
`;
  // Three versions of the advantage: a ring that cycles, three open cards, or a list beside one large figure.
  const advList=`<div class="adv-list">
        ${h.advItems.map((a,i)=>`<button class="adv-item${i?'':' on'}" type="button" aria-expanded="${i?'false':'true'}" data-big="${esc(a.big)}" data-cap="${esc(a.cap)}"><h3><span>${esc(a.tag)}</span>${esc(a.title)}</h3><p>${esc(a.text)}</p></button>`).join('\n        ')}
      </div>`;
  const advantage=d.advantage===1?`
<section class="alt" id="advantage" aria-labelledby="adv-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">${esc(h.advEyebrow)}</span>
      <h2 id="adv-h">${esc(h.advHeadline)}</h2>
    </div>
    <div class="adv-cards">
      ${h.advItems.map(a=>`<article class="adv-card reveal"><strong class="adv-big">${esc(a.big)}</strong><span class="adv-cap">${esc(a.cap)}</span><h3><span>${esc(a.tag)}</span>${esc(a.title)}</h3><p>${esc(a.text)}</p></article>`).join('\n      ')}
    </div>
    ${advPhoto}
  </div>
</section>
`:`
<section class="alt" id="advantage" aria-labelledby="adv-h">
  <div class="wrap adv">
    <div class="reveal">
      <span class="eyebrow">${esc(h.advEyebrow)}</span>
      <h2 id="adv-h">${esc(h.advHeadline)}</h2>
      ${advList}
    </div>
    ${d.advantage===2?`<div class="adv-stat reveal"><strong id="wheelBig">${esc(h.advItems[0].big)}</strong><span id="wheelCap">${esc(h.advItems[0].cap)}</span></div>`:wheel(theme,h.advItems[0])}
    ${advPhoto}
  </div>
</section>
`;
  const parts={serve,services,stream:stream(plan),calc:[calc,check,picker][toolV],start,advantage,reviews,qa};
  return head(plan,{title:h.title,description:h.description},graph)+hero+`

<main id="main">
${proofStrip(plan,d.proof)}${LAYOUTS[d.layout].flatMap(k=>k==='services'?[k,'stream']:[k]).map(k=>parts[k]).join('')}
<section id="contact-cta" aria-labelledby="cta-h">
  <div class="wrap cta-grid">
    <div class="reveal">
      <span class="eyebrow">${esc(plan.primaryCta)}</span>
      <h2 id="cta-h">${esc(h.ctaHeadline)}</h2>
      <p class="lead">${esc(h.ctaLead)}</p>
      <div class="ctas">
        ${plan.phoneTel?`<a class="btn btn-primary" href="tel:${esc(plan.phoneTel)}">Call ${esc(plan.phoneDisplay)}</a>`:''}
        <a class="btn btn-ghost" href="{{U:contact}}">All the ways to reach us</a>
      </div>
    </div>
    <form class="form card reveal" ${formAttrs(plan)}>
      <div><label for="h-name">Your name</label><input id="h-name" name="name" autocomplete="name" required></div>
      <div><label for="h-email">Email</label><input id="h-email" name="email" type="email" autocomplete="email" required></div>
      <div class="full"><label for="h-msg">${esc(h.formLabel)}</label><textarea id="h-msg" name="message"></textarea></div>
      <div class="full"><button class="btn btn-primary" type="submit">${esc(h.formSubmit)}</button></div>
      ${privacy(plan)}
    </form>
  </div>
</section>
`+FOOT;
}

function servicesPage(plan,copy,images){
  const s=copy.services,biz={'@id':plan.homeUrl+'#business'},area=plan.cities.map(c=>`${c.name}, ${c.st}`);
  // One Service entry per service shown, with the same words the page shows.
  const graph=[{'@type':'LocalBusiness',...biz,name:plan.partnerName,url:plan.homeUrl,...(plan.phoneTel?{telephone:plan.phoneTel}:{})},
    ...plan.services.filter(svc=>!s.items[svc.id].thin&&s.items[svc.id].lead).map(svc=>({'@type':'Service',name:svc.name,description:s.items[svc.id].lead,provider:biz,...(area.length?{areaServed:area}:{})}))];
  return head(plan,{title:s.title,description:s.description,canonical:sameSite(plan.services[0]?.sourceUrl,plan)||plan.homeUrl},graph)+pageHero('Services',copy.home.servicesEyebrow,s.h1,s.lead)+plan.services.filter(svc=>!s.items[svc.id].thin).map((svc,i)=>{
    const c=s.items[svc.id],more=sameSite(svc.sourceUrl,plan);
    return `
<section class="detail${i%2?' alt':''}" id="${svc.id}" aria-labelledby="${svc.id}-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">${esc(c.verb)}</span>
      <h2 id="${svc.id}-h">${esc(svc.name)}</h2>
      <p class="lead">${esc(c.lead)}</p>
      <div class="ctas">${more?`<a class="btn btn-primary" href="${esc(more)}">Read about ${esc(lower(svc.name))}</a> `:''}<a class="btn ${more?'btn-ghost':'btn-primary'}" href="{{U:contact}}">Ask about this service</a></div>
    </div>
    <div class="detail-side">${img(images['svc-'+svc.id],'detail-img')}${ticks(c.ticks)}</div>
  </div>
</section>
`;}).join('')+(plan.services.some(svc=>s.items[svc.id].thin)?`
<section class="detail" id="more-services" aria-labelledby="more-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">Also offered</span>
      <h2 id="more-h">More from ${esc(plan.partnerName)}</h2>
      <p class="lead">${esc(plan.partnerName)} also provides the services listed here. Ask about any of them and the team will tell you what is involved.</p>
      <div class="ctas"><a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a></div>
    </div>
    <ul class="ticks">${plan.services.filter(svc=>s.items[svc.id].thin).map(svc=>`<li id="${svc.id}"><strong>${esc(svc.name)}</strong>${s.items[svc.id].summary?' '+esc(s.items[svc.id].summary):''}</li>`).join('')}</ul>
  </div>
</section>
`:'')+FOOT;
}

function industriesPage(plan,copy,images){
  const d=copy.industries;
  return head(plan,{title:d.title,description:d.description})+pageHero(plan.navIndustries,copy.home.serveEyebrow,d.h1,d.lead)+`
<section id="industries-tabs" aria-labelledby="serve-h">
  <div class="wrap reveal">
    <span class="eyebrow">Pick your industry</span>
    <h2 id="serve-h">${esc(d.tabsHeadline)}</h2>
    <p class="lead">Choose an industry to see what ${esc(plan.partnerName)} handles for it.</p>
    <div class="tabs" role="tablist" aria-label="Industries">
      ${plan.industries.map((x,i)=>`<button class="tab" type="button" role="tab" id="t-${x.id}" aria-controls="${x.id}" aria-selected="${i?'false':'true'}">${esc(x.name)}</button>`).join('\n      ')}
    </div>
    ${plan.industries.map((x,i)=>{const c=d.items[x.id],more=sameSite(x.sourceUrl,plan);return `<div class="panel" role="tabpanel" id="${x.id}" aria-labelledby="t-${x.id}"${i?' hidden':''}>
      <div><h3>${esc(c.headline)}</h3><p>${esc(c.text)}</p>
        ${c.ticks.length?`<ul>${c.ticks.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}
        <a class="btn btn-primary" href="${more?esc(more):'{{U:contact}}'}">${more?`Read about ${esc(lower(x.name))}`:esc(plan.primaryCta)}</a></div>
      <div class="panel-art">${img(images['ind-'+x.id],'art-img')}<div><div class="big">${esc(c.big)}</div><div class="cap">${esc(c.cap)}</div></div></div>
    </div>`;}).join('\n    ')}
  </div>
</section>

<section class="alt" id="every-industry" aria-labelledby="every-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">For every industry</span>
      <h2 id="every-h">${esc(d.everyHeadline)}</h2>
      <p class="lead">${esc(d.everyLead)}</p>
      <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
    </div>
    ${ticks(d.everyTicks)}
  </div>
</section>
`+FOOT;
}

function aboutPage(plan,copy,images,hasMap,sa){
  const a=copy.about,place=[plan.address.city,plan.address.state].filter(Boolean).join(', ');
  const area=hasMap?`
<section class="alt" id="area" aria-labelledby="area-h">
  <div class="wrap area">
    <div class="reveal">
      <span class="eyebrow">Where we work</span>
      <h2 id="area-h">${esc(a.areaHeadline)}</h2>
      <p class="lead">${esc(a.areaLead)}</p>
      <!--@include partials/city-list.html-->
      ${sa&&sa.cities.length?'<div class="ctas"><a class="btn btn-ghost" href="{{U:service-area}}">See every city we serve</a></div>':''}
    </div>
    <figure class="map reveal">
      <!--@include partials/map.html-->
      <figcaption class="map-tip" id="mapTip">Hover or tap a city</figcaption>
    </figure>
  </div>
</section>
`:place?`
<section class="alt" id="area" aria-labelledby="area-h">
  <div class="wrap area-only reveal">
    <span class="eyebrow">Where we work</span>
    <h2 id="area-h">${esc(a.areaHeadline)}</h2>
    <p class="lead">${esc(a.areaLead)}</p>
    ${sa&&sa.cities.length?'<div class="ctas"><a class="btn btn-ghost" href="{{U:service-area}}">See every city we serve</a></div>':''}
  </div>
</section>
`:'';
  return head(plan,{title:a.title,description:a.description})+pageHero('About','About us',a.h1,a.lead)+`
<section id="story" aria-labelledby="story-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">Our story</span>
      <h2 id="story-h">${esc(a.storyHeadline)}</h2>
      ${a.story.map((p,i)=>`<p class="lead"${i?' style="margin-top:16px"':''}>${esc(p)}</p>`).join('\n      ')}
      ${img(images.about,'side-img')}
    </div>
    ${ticks(a.storyTicks)}
  </div>
</section>

<section class="alt" id="how" aria-labelledby="how-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">How we work</span>
      <h2 id="how-h">${esc(a.howHeadline)}</h2>
      <p class="lead">${esc(a.howLead)}</p>
      <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
    </div>
    ${ticks(a.howTicks)}
  </div>
</section>
${hasMap||place?area.replace('<section class="alt" id="area"','<section id="area"'):''}`+FOOT;
}

function faqPage(plan,copy,questions){
  const f=copy.faq,business={'@type':'LocalBusiness','@id':plan.homeUrl+'#business',name:plan.partnerName,url:plan.homeUrl,...(plan.phoneTel?{telephone:plan.phoneTel}:{})};
  const graph=[business,{'@type':'FAQPage',mainEntity:questions.map(q=>({'@type':'Question',name:q.question,acceptedAnswer:{'@type':'Answer',text:q.answer}}))}];
  const published=questions.filter(q=>q.published),written=questions.filter(q=>!q.published);
  const block=(items,open)=>items.map((q,i)=>`<details${open&&!i?' open':''}><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('\n      ');
  return head(plan,{title:f.title,description:f.description},graph)+pageHero('FAQ',copy.home.questionsEyebrow,f.h1,f.lead)+`
<section class="alt" id="faq" aria-labelledby="faq-h">
  <div class="wrap faq">
    <div class="reveal">
      <span class="eyebrow">${esc(copy.home.questionsEyebrow)}</span>
      <h2 id="faq-h">${esc(copy.home.questionsHeadline)}</h2>
      <p class="lead">${published.length?`Answers published by ${esc(plan.partnerName)}, word for word.`:''}${written.length?` ${published.length?'Further answers':'Answers'} drawn from what ${esc(plan.partnerName)} publishes about its services.`:''}</p>
    </div>
    <div class="reveal">
      ${published.length&&written.length?`<h3 class="faq-group">Published by ${esc(plan.partnerName)}</h3>\n      `:''}${block(published,true)}
      ${published.length&&written.length?'<h3 class="faq-group">More that buyers ask</h3>\n      ':''}${block(written,!published.length)}
    </div>
  </div>
</section>

<section id="still" aria-labelledby="still-h">
  <div class="wrap reveal">
    <span class="eyebrow">Still deciding</span>
    <h2 id="still-h">Ask us your own question</h2>
    <p class="lead">${esc(copy.contact.sideLead)}</p>
    <div class="ctas" style="margin-top:24px">
      <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>
    </div>
  </div>
</section>
`+FOOT;
}

function contactPage(plan,copy){
  const c=copy.contact,a=plan.address,addr=[a.street,a.city,[a.state,a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return head(plan,{title:c.title,description:c.description})+pageHero('Contact','Contact',c.h1,c.lead)+`
<section id="contact" aria-labelledby="contact-h">
  <div class="wrap cta-grid">
    <div class="reveal">
      <span class="eyebrow">${esc(plan.primaryCta)}</span>
      <h2 id="contact-h">${esc(c.sideHeadline)}</h2>
      <p class="lead">${esc(c.sideLead)}</p>
      <div class="ctas">
        ${contactButtons(plan)}
      </div>
      ${addr||plan.hours?`<p class="lead" style="margin-top:28px">${addr?`<strong>Visit:</strong> ${esc(addr)}`:''}${addr&&plan.hours?'<br>':''}${plan.hours?`<strong>Hours:</strong> ${esc(plan.hours)}`:''}</p>`:''}
    </div>
    <form class="form card reveal" ${formAttrs(plan)}>
      <div><label for="f-name">Your name</label><input id="f-name" name="name" autocomplete="name" required></div>
      <div><label for="f-company">Business name</label><input id="f-company" name="company" autocomplete="organization"></div>
      <div><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required></div>
      <div><label for="f-phone">Phone</label><input id="f-phone" name="phone" type="tel" autocomplete="tel"></div>
      <div class="full"><label for="f-msg">${esc(copy.home.formLabel)}</label><textarea id="f-msg" name="message"></textarea></div>
      <div class="full"><button class="btn btn-primary" type="submit">${esc(copy.home.formSubmit)}</button></div>
      ${privacy(plan)}
    </form>
  </div>
</section>

<section class="alt" id="what-next" aria-labelledby="next-h">
  <div class="wrap">
    <div class="reveal">
      <span class="eyebrow">What happens next</span>
      <h2 id="next-h">${esc(copy.home.stepsHeadline)}</h2>
      <p class="lead">${esc(copy.home.stepsLead)}</p>
    </div>
    ${steps(plan,'')}
  </div>
</section>
`+FOOT;
}


// ---- Cities we serve: one listing page and one page per city (see service-area.js) ----
const cityLabel=c=>`${c.name}, ${c.st}`;
const joinList=items=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' and '+items[items.length-1];
const fit=(text,max)=>text.length<=max?text:text.slice(0,max).replace(/\s+\S*$/,'');
// Services a city page can describe in plain words, best described first.
function areaServices(plan,copy){
  const items=copy.services.items;
  return plan.services.filter(s=>items[s.id]&&(items[s.id].summary||items[s.id].lead)).sort((a,b)=>Number(Boolean(items[a.id].thin))-Number(Boolean(items[b.id].thin))).slice(0,8);
}
function serviceAreaPage(plan,copy,area){
  const hq=area.hq,metro=area.metro,P=plan.partnerName;
  const region=metro?`the Greater ${metro.name} area`:`the ${hq.name} area`;
  const lead=`${P} is based in ${cityLabel(hq)} and works with businesses in nearby cities across ${region}. Pick a city to see what ${P} offers there and how to reach the team.`;
  const title=fit(`Cities We Serve | ${P}`,60).length>=10?fit(`Cities We Serve | ${P}`,60):'Cities We Serve';
  const description=fit(`${P} serves businesses in ${joinList(area.cities.slice(0,5).map(c=>c.name))} and nearby cities across ${region}. See each city we serve.`,158);
  const graph=[{'@type':'LocalBusiness','@id':plan.homeUrl+'#business',name:P,url:plan.homeUrl,...(plan.phoneTel?{telephone:plan.phoneTel}:{}),areaServed:area.cities.map(c=>({'@type':'City',name:cityLabel(c)}))},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:plan.homeUrl},{'@type':'ListItem',position:2,name:'Cities we serve'}]}];
  const svc=areaServices(plan,copy);
  return head(plan,{title,description},graph)+pageHero('Cities we serve','Service area','Cities we serve',lead)+`
<section id="cities" aria-labelledby="cities-h">
  <div class="wrap reveal">
    <span class="eyebrow">${esc(region.replace(/^the /,'The '))}</span>
    <h2 id="cities-h">Every city ${esc(P)} serves</h2>
    <p class="lead">Each city has its own page with the services ${esc(P)} offers there, how far it is from the ${esc(hq.name)} office and how to get started.</p>
    <div class="services">
      ${area.cities.map(c=>`<article class="svc"><span class="eyebrow">${c.kind==='hq'?'Home office':esc(distanceWords(c.miles)+' '+direction(hq,c)+' of '+hq.name)}</span><h3><a href="{{U:${c.slug}}}">${esc(cityLabel(c))}</a></h3><p>${c.kind==='hq'?`${esc(P)} is based here.`:`Services from ${esc(P)} for businesses in ${esc(c.name)}.`}</p></article>`).join('\n      ')}
    </div>
  </div>
</section>

<section class="alt" id="area-services" aria-labelledby="area-svc-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">In every city</span>
      <h2 id="area-svc-h">What ${esc(P)} offers across ${esc(region)}</h2>
      <p class="lead">${esc(sentence(plan.oneSentence))} The same team and the same services cover every city on this page.</p>
      <div class="ctas"><a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a> <a class="btn btn-ghost" href="{{U:services}}">See all services</a></div>
    </div>
    ${ticks(svc.map(x=>x.name))}
  </div>
</section>
`+FOOT;
}
function cityPage(plan,copy,area,city){
  const hq=area.hq,P=plan.partnerName,items=copy.services.items,svc=areaServices(plan,copy),here=cityLabel(city),isHq=city.kind==='hq';
  const far=isHq?'':`${distanceWords(city.miles)} ${direction(city,hq)} of ${city.name}`;
  const a=plan.address,addr=[a.street,a.city,[a.state,a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const names=svc.slice(0,3).map(x=>x.name);
  const lead=isHq?`${P} is based in ${here}. This page covers the services ${P} offers businesses in ${city.name} and how to reach the team.`
    :city.kind==='named'?`${here} is one of the places ${P} works, ${distanceWords(city.miles)} from its ${hq.name} office. This page covers what ${P} offers businesses in ${city.name} and how to get started.`
    :`Businesses in ${here} can work with ${P}, whose office in ${hq.name} is ${distanceWords(city.miles)} away. This page covers what ${P} offers in ${city.name} and how to get started.`;
  const kw='IT Services in '+here;
  const title=fit(`${kw} | ${P}`,60).length>kw.length+3?fit(`${kw} | ${P}`,60):fit(kw,60);
  const description=fit(`${P} offers ${joinList(names)} to businesses in ${here}${isHq?', where the team is based':`, ${distanceWords(city.miles)} from its ${hq.name} office`}.`,158);
  const others=area.cities.filter(c=>c.slug!==city.slug).map(c=>({...c,d:miles(city,c)})).sort((x,y)=>x.d-y.d);
  const faqs=[
    {question:`Does ${P} work with businesses in ${city.name}?`,answer:isHq?`Yes. ${P} is based in ${here}${a.street?`, at ${a.street}`:''}, and works with businesses in ${city.name} and the cities around it.`:`Yes. ${here} is in the area ${P} serves from its office in ${cityLabel(hq)}, ${distanceWords(city.miles)} away.`},
    ...(names.length?[{question:`What services does ${P} offer in ${city.name}?`,answer:`${P} offers ${joinList(names)}${svc.length>3?' and more':''} to businesses in ${city.name}. Each service is described on the ${P} services page.`}]:[]),
    isHq?{question:`Where is ${P} located?`,answer:addr?`${P} is located at ${addr}.`:`${P} is based in ${here}.`}:{question:`How far is ${P} from ${city.name}?`,answer:`The ${P} office in ${cityLabel(hq)} is ${far}.`},
    ...(others.length?[{question:`Which other cities near ${city.name} does ${P} serve?`,answer:`${P} also serves ${joinList(others.slice(0,6).map(c=>c.name))}.`}]:[]),
    ...(plan.phoneDisplay||plan.email?[{question:`How do I get in touch with ${P} from ${city.name}?`,answer:`Call ${P}${plan.phoneDisplay?` at ${plan.phoneDisplay}`:''}${plan.phoneDisplay&&plan.email?' or email':plan.email?' by email at':''}${plan.email?` ${plan.email}`:''}, or use the contact page to ask a question.`}]:[])
  ].map(f=>({question:stripDashes(f.question),answer:stripDashes(f.answer)}));
  const biz={'@type':'LocalBusiness','@id':plan.homeUrl+'#business',name:P,url:plan.homeUrl,...(plan.phoneTel?{telephone:plan.phoneTel}:{}),areaServed:area.cities.map(c=>({'@type':'City',name:cityLabel(c)}))};
  const graph=[biz,
    ...svc.filter(x=>items[x.id].summary||items[x.id].lead).map(x=>({'@type':'Service',name:x.name,description:items[x.id].summary||items[x.id].lead,provider:{'@id':plan.homeUrl+'#business'},areaServed:{'@type':'City',name:here}})),
    {'@type':'FAQPage',mainEntity:faqs.map(q=>({'@type':'Question',name:q.question,acceptedAnswer:{'@type':'Answer',text:q.answer}}))},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:plan.homeUrl},{'@type':'ListItem',position:2,name:'Cities we serve'},{'@type':'ListItem',position:3,name:here}]}];
  return head(plan,{title,description},graph)+`
<header class="page-hero alt" id="top">
  <div class="wrap">
    <p class="crumbs"><a href="{{U:}}">Home</a> <span aria-hidden="true">/</span> <a href="{{U:service-area}}">Cities we serve</a> <span aria-hidden="true">/</span> ${esc(city.name)}</p>
    <span class="eyebrow">${esc(isHq?'Home office':here)}</span>
    <h1>IT services in ${esc(here)}</h1>
    <p class="lead">${esc(lead)}</p>
  </div>
</header>

<main id="main">
<section id="city-services" aria-labelledby="city-svc-h">
  <div class="wrap reveal">
    <span class="eyebrow">Services in ${esc(city.name)}</span>
    <h2 id="city-svc-h">What ${esc(P)} offers businesses in ${esc(city.name)}</h2>
    <p class="lead">${esc(sentence(plan.oneSentence))}</p>
    <div class="services">
      ${svc.map(x=>`<article class="svc"><div class="ico">${iconFor(x.name)}</div><h3><a href="{{U:services}}#${x.id}">${esc(x.name)}</a></h3><p>${esc(items[x.id].summary||fit(items[x.id].lead,150))}</p></article>`).join('\n      ')}
    </div>
  </div>
</section>
${plan.industries.length?`
<section class="alt" id="city-industries" aria-labelledby="city-ind-h">
  <div class="wrap split reveal">
    <div>
      <span class="eyebrow">Industries</span>
      <h2 id="city-ind-h">Industries ${esc(P)} supports in ${esc(city.name)}</h2>
      <p class="lead">${esc(P)} works with businesses in ${esc(joinList(plan.industries.slice(0,4).map(x=>x.name)))}${plan.industries.length>4?' and more':''}. The same help is available to businesses in ${esc(city.name)}.</p>
      ${plan.industries.length>=2?`<div class="ctas"><a class="btn btn-ghost" href="{{U:industries}}">See every industry</a></div>`:''}
    </div>
    ${ticks(plan.industries.slice(0,8).map(x=>x.name))}
  </div>
</section>
`:''}
<section${plan.industries.length?'':' class="alt"'} id="city-reach" aria-labelledby="city-reach-h">
  <div class="wrap cta-band reveal">
    <div>
      <span class="eyebrow">${esc(isHq?'Visit or call':'Getting help in '+city.name)}</span>
      <h2 id="city-reach-h">${esc(isHq?`${P} in ${city.name}`:`Reaching ${P} from ${city.name}`)}</h2>
      <p class="lead">${esc(isHq?(addr?`The ${P} office is at ${addr}.`:`${P} is based in ${here}.`):`The ${P} office in ${cityLabel(hq)} is ${far}.`)}${plan.hours?' '+esc(`Hours: ${plan.hours}.`.replace(/\.\.$/,'.')):''}</p>
    </div>
    <div class="ctas">
      ${contactButtons(plan)||`<a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a>`}
    </div>
  </div>
</section>

<section class="alt" id="city-faq" aria-labelledby="city-faq-h">
  <div class="wrap faq">
    <div class="reveal">
      <span class="eyebrow">Questions</span>
      <h2 id="city-faq-h">${esc(P)} in ${esc(city.name)}: common questions</h2>
    </div>
    <div class="reveal">
      ${faqs.map((q,i)=>`<details${i?'':' open'}><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('\n      ')}
    </div>
  </div>
</section>
${others.length?`
<section id="city-nearby" aria-labelledby="city-near-h">
  <div class="wrap reveal">
    <span class="eyebrow">Nearby</span>
    <h2 id="city-near-h">Other cities near ${esc(city.name)}</h2>
    <ul class="city-list">
      ${others.map(c=>`<li><a href="{{U:${c.slug}}}">${esc(cityLabel(c))}</a> <span class="fine">${esc(distanceWords(c.d))}</span></li>`).join('\n      ')}
    </ul>
    <div class="ctas"><a class="btn btn-ghost" href="{{U:service-area}}">All cities we serve</a> <a class="btn btn-primary" href="{{U:contact}}">${esc(plan.primaryCta)}</a></div>
  </div>
</section>
`:''}`+FOOT;
}

export function logoSvg(plan,theme){
  const t=theme.tokens,letters=(plan.logoWord.match(/[A-Za-z0-9]/g)||['W']).slice(0,1).join('').toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="${t['alt-link']}"/><text x="20" y="28" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="24" fill="${t['alt-bg']}">${esc(letters)}</text></svg>\n`;
}
function llms(plan,copy,questions){
  const a=plan.address,addr=[a.street,a.city,[a.state,a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [`# ${plan.partnerName}`,'',`> ${sentence(plan.oneSentence)}`,'',
    [plan.phoneDisplay,plan.email].filter(Boolean).length?`Contact: ${[plan.phoneDisplay,plan.email].filter(Boolean).join(', ')}`:'',addr?`Address: ${addr}`:'',plan.hours?`Hours: ${plan.hours}`:'',plan.cities.length?`Service area: ${plan.cities.map(c=>`${c.name}, ${c.st}`).join('; ')}`:'','',
    '## Services',...plan.services.map(s=>`- [${s.name}](${sameSite(s.sourceUrl,plan)||plan.homeUrl}): ${copy.services.items[s.id].summary}`),'',
    ...(plan.industries.length?['## Industries',...plan.industries.map(x=>`- ${x.name}: ${copy.industries.items[x.id].summary}`),'']:[]),
    ...(questions.length?['## Questions',...questions.slice(0,8).flatMap(q=>[`### ${q.question}`,q.answer,'']),'']:[]),
    '## Website',`- [${plan.partnerName}](${plan.homeUrl})`,`- [Full text of this site](${abs(plan,'llms-full.txt')})`,`- [Facts as JSON](${abs(plan,'data.json')})`,''].filter((line,i,all)=>!(line===''&&all[i-1]==='')).join('\n');
}
const abs=(plan,p)=>new URL('/'+p,plan.homeUrl).href;
// Welcomes search and answer crawlers, AI assistants included, by name. Training crawlers are not listed: the site owner decides on those.
function robots(plan){
  return ['# Search and answer crawlers, AI assistants included, are welcome.',...['OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User','Google-Extended','Googlebot','Bingbot'].map(b=>`User-agent: ${b}`),'Allow: /','','User-agent: *','Allow: /','',`Sitemap: ${abs(plan,'sitemap.xml')}`,''].join('\n');
}
// The same facts the pages show, as plain data, so an agent does not have to parse marketing copy.
function siteFacts(plan,copy,questions){
  const a=plan.address,item=copy.services.items;
  return {name:plan.partnerName,description:sentence(plan.oneSentence),url:plan.homeUrl,telephone:plan.phoneDisplay||undefined,email:plan.email||undefined,
    address:a.city?{street:a.street||undefined,city:a.city,state:a.state||undefined,zip:a.zip||undefined}:undefined,hours:plan.hours||undefined,
    serviceArea:plan.cities.map(c=>`${c.name}, ${c.st}`),
    services:plan.services.map(s=>({name:s.name,summary:item[s.id].summary||undefined,description:item[s.id].thin?undefined:item[s.id].lead||undefined,includes:item[s.id].thin?undefined:item[s.id].ticks,url:sameSite(s.sourceUrl,plan)||undefined})),
    industries:plan.industries.map(x=>({name:x.name,summary:copy.industries.items[x.id].summary||undefined})),
    questions:questions.map(q=>({question:q.question,answer:q.answer}))};
}
function llmsFull(plan,copy,questions){
  const f=siteFacts(plan,copy,questions);
  return [`# ${f.name}`,'',`> ${f.description}`,'',
    ...f.services.filter(s=>s.description).flatMap(s=>[`## ${s.name}`,s.description,'',...(s.includes||[]).map(t=>`- ${t}`),'']),
    ...(f.industries.length?['## Industries',...f.industries.map(x=>`- ${x.name}${x.summary?': '+x.summary:''}`),'']:[]),
    ...(f.questions.length?['## Questions',...f.questions.flatMap(q=>[`### ${q.question}`,q.answer,'']),'']:[])].filter((line,i,all)=>!(line===''&&all[i-1]==='')).join('\n')+'\n';
}
function sitemap(plan){
  const today=new Date().toISOString().slice(0,10);
  const urls=[...new Set([plan.homeUrl,...[...plan.services,...plan.industries].map(x=>sameSite(x.sourceUrl,plan)).filter(Boolean)])].slice(0,40);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>`  <url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

// Returns every generated source file as {path: text}. images is {slotKey: {file, alt, width, height}}.
export function renderSite({plan,copy,images={},theme,hasMap=false,design}){
  const questions=questionList(plan,copy),area=serviceArea(plan),pages=[...pagesFor(plan,questions),...(area.cities.length?['service-area',...area.cities.map(c=>c.slug)]:[])];
  const files={
    'brand.css':brandCss(theme,plan.partnerName,FONT_PAIRS[0]),
    'partials/nav.html':nav(plan,pages),'partials/footer.html':footer(plan,pages,hasMap||Boolean(plan.address.city),area),
    'index.html':homePage(plan,copy,images,theme,pages,questions,design),
    'pages/services.html':servicesPage(plan,copy,images),'pages/about.html':aboutPage(plan,copy,images,hasMap,area),'pages/contact.html':contactPage(plan,copy),
    'llms.txt':llms(plan,copy,questions),'llms-full.txt':llmsFull(plan,copy,questions),'data.json':JSON.stringify(siteFacts(plan,copy,questions),null,2)+'\n','robots.txt':robots(plan),'sitemap.xml':sitemap(plan),'img/logo.svg':logoSvg(plan,theme),'favicon.svg':logoSvg(plan,theme)
  };
  if(pages.includes('industries'))files['pages/industries.html']=industriesPage(plan,copy,images);
  if(pages.includes('faq'))files['pages/faq.html']=faqPage(plan,copy,questions);
  if(area.cities.length){files['pages/service-area.html']=serviceAreaPage(plan,copy,area);for(const city of area.cities)files[`pages/${city.slug}.html`]=cityPage(plan,copy,area,city);}
  return {files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,stripDashes(v)])),pages,questions};
}
export {kebab};
