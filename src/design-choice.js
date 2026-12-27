// Choosing a prospect's three designs, and saying why, truthfully.
// One small model call picks three mixes of the home page's main modules for this partner and gives one reason each,
// using only facts from the plan. Code checks every pick against what the content can support, and drops a reason
// that names a number the facts do not contain. The site-level reasons are built by code from the plan itself.
import {DESIGN_KEYS,dealDesign,pagesFor,questionList,checkQuestions} from './farmhouse-render.js';

const MAIN=['hero','tool','layout','advantage','services'];
const OPTIONS={
  hero:['your headline beside a moving 3D town at sunset that your network keeps running','the moving 3D town at blue hour with your headline on the right','a centered headline above the moving 3D town at nightfall'],
  tool:['a calculator that shows what slow IT costs','a quick IT self-check quiz','a tool to shortlist the services a visitor needs'],
  layout:['opens with the industries you serve','opens with your services','opens with the interactive tool'],
  advantage:['your strengths on a rotating ring','your strengths as three open cards','your strengths beside one large figure'],
  services:['services as a grid of cards','services as rows','one featured service with the rest beside it']
};
const SYSTEM=`You choose three home page designs for an IT services partner's preview website. Each design is a mix of the modules in CATALOG, given by option number. FACTS is what we know about the partner from its own website. The three designs must be genuinely different from each other: different hero, and a different tool or opening section. Only pick a tool or opening that ALLOWED permits. For each design write "reason": one plain sentence under 200 characters, addressed to the owner ("you", "your"), saying why this mix fits this partner, based only on FACTS. Never invent a number, review count, rating, award or claim. Never use em or en dashes. No marketing fluff. Return JSON only: {"designs":[{"hero":0,"tool":0,"layout":0,"advantage":0,"services":0,"reason":""},{...},{...}]}`;

const digits=s=>String(s).match(/\d+/g)||[];
const noDash=s=>String(s).replace(/[\u2013\u2014]/g,', ').replace(/\s+/g,' ').trim();

// What the content allows: the self-check needs three matching questions, the shortlist three described services, the industries opening two industries.
export function designContext(plan,copy){
  const shown=plan.services.filter(s=>!copy?.services?.items?.[s.id]?.thin);
  return {checks:checkQuestions(plan.services).length,shown:shown.length,industries:plan.industries.length};
}
const toolFor=(v,ctx)=>[v,1,2,0].find(x=>x===0||(x===1?ctx.checks>=3:ctx.shown>=3));

// A plain description of what a design shows, from the options actually rendered.
export function designSummary(design,ctx){
  const d=Object.fromEntries(MAIN.map(k=>[k,(Number(design?.[k])||0)%3]));
  const opening=d.layout===0&&ctx.industries<2?1:d.layout;
  const s=`${OPTIONS.hero[d.hero]}, ${OPTIONS.tool[toolFor(d.tool,ctx)]}, and a page that ${OPTIONS.layout[opening]}.`;
  return s.charAt(0).toUpperCase()+s.slice(1);
}

function facts(plan,job){
  return {name:plan.partnerName,about:plan.oneSentence,voice:plan.voice,services:plan.services.map(s=>s.name).slice(0,12),industries:plan.industries.map(x=>x.name).slice(0,10),
    publishedReviews:plan.reviews.length,rating:plan.ratingText||'',figures:plan.proof.map(p=>`${p.big} ${p.small}`),cities:(plan.cities||[]).map(c=>c.name).slice(0,8),yearFounded:plan.yearFounded||'',
    ownerAnswers:Object.values(job?.request?.answers||{}).map(a=>String(a).slice(0,400))};
}

// Fills the minor modules from the rotation so neighbouring sites still differ there.
const complete=(main,n,i)=>{const base=dealDesign(n+i);return Object.fromEntries(DESIGN_KEYS.map(k=>[k,MAIN.includes(k)?main[k]:base[k]]));};

export function validDesigns(value,ctx,known){
  const list=Array.isArray(value?.designs)?value.designs.slice(0,3):[];if(list.length!==3)return null;
  const out=[];
  for(const raw of list){
    const main={};for(const k of MAIN){const v=Number(raw?.[k]);if(!Number.isInteger(v)||v<0||v>2)return null;main[k]=v;}
    if(main.tool===1&&ctx.checks<3)return null;if(main.tool===2&&ctx.shown<3)return null;if(main.layout===0&&ctx.industries<2)return null;
    let reason=noDash(raw?.reason||'').slice(0,220);
    if(digits(reason).some(n=>!known.includes(n)))reason='';
    out.push({main,reason});
  }
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const a=out[i].main,b=out[j].main;if(a.hero===b.hero||(a.tool===b.tool&&a.layout===b.layout))return null;}
  return out;
}

// Three designs for this partner. Falls back to the rotation, with no reason, when the call fails or its answer does not hold up.
export async function chooseDesigns(ask,job,plan,copy,n){
  const ctx=designContext(plan,copy),f=facts(plan,job),known=digits(JSON.stringify(f));
  const allowed={tool:[0,...(ctx.checks>=3?[1]:[]),...(ctx.shown>=3?[2]:[])],layout:[...(ctx.industries>=2?[0]:[]),1,2]};
  let picked=null;
  try{picked=validDesigns(await ask(SYSTEM,{CATALOG:OPTIONS,ALLOWED:allowed,FACTS:f}),ctx,known);}catch(e){if(/CANCELLED|BUDGET_CAP|BILLING_ANOMALY/.test(e.message))throw e;}
  if(!picked){
    let d=dealDesign(n);const out=[];
    for(let i=0;i<3;i++){out.push({design:d,reason:'',summary:designSummary(d,ctx)});d=Object.fromEntries(DESIGN_KEYS.map(k=>[k,((Number(d[k])||0)+1)%3]));}
    return {chosen:false,designs:out};
  }
  return {chosen:true,designs:picked.map((p,i)=>{const design=complete(p.main,n,i);return {design,reason:p.reason,summary:designSummary(design,ctx)};})};
}

// Why the site is built the way it is. Every line is true by construction: it is only added when the plan shows it.
export function siteReasons(plan,copy,{colors=[],answers=null,photos=0}={}){
  const out=[],list=a=>a.length<=2?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
  if(answers&&Object.keys(answers).length)out.push('Your own answers about the business set the headline, the About page and the reasons to choose you.');
  if(plan.voice)out.push('The copy is written in the voice your current site already uses, so it still sounds like you.');
  if(plan.services.length)out.push(`Every page is built around the services you actually list, such as ${list(plan.services.slice(0,3).map(s=>s.name))}.`);
  if(plan.industries.length>=2)out.push(`The industries you name, such as ${list(plan.industries.slice(0,3).map(x=>x.name))}, get their own page, because buyers look for proof you know their world.`);
  if((plan.cities||[]).length)out.push(`A service-area map and a page for each place you name show local buyers you cover them.`);
  if(plan.colors&&Object.values(plan.colors).some(Boolean)&&colors.length)out.push('The colors come from your current website, so the new site still looks like your brand.');
  if(plan.reviews.length)out.push('Your published reviews are quoted word for word, never rewritten.');
  if(plan.proof.length)out.push('The figures shown are the ones you already publish. We add none of our own.');
  const q=questionList(plan,copy||{});if(pagesFor(plan,q).includes('faq')&&plan.faqs.length)out.push('Your published FAQs are kept word for word on their own page.');
  if(photos)out.push('Photos are illustrative stand-ins until we swap in your own.');
  return out.slice(0,7);
}
