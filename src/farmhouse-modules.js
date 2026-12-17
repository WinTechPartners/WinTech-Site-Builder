// Module library: extra home-page sections that any framework can deal in, beside the built-in Farmhouse
// modules. Each one is built only from what the plan and copy already hold (services, industries, steps,
// advantages, proof figures, FAQs and reviews that passed the source checks), so a module never adds a claim.
// A module declares when it has enough content (fits), its markup (html), styles that use only the brand
// tokens (css) and its behavior (js, appended to site.js, CSP-safe, each block skips itself when absent).
// All motion stops under prefers-reduced-motion and endless loops run only while on screen.

const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const head=(id,eyebrow,title,lead='')=>`<div class="reveal mx-head"><span class="eyebrow">${esc(eyebrow)}</span><h2 id="${id}-h">${esc(title)}</h2>${lead?`<p class="lead">${esc(lead)}</p>`:''}</div>`;
const svcLink=s=>`{{U:services}}#${s.id}`;
const short=(s,n=150)=>{s=String(s||'');if(s.length<=n)return s;s=s.slice(0,n+1);return s.slice(0,s.lastIndexOf(' ')).replace(/[,;:]$/,'')+'.';};

export const MODULES=[
{
  id:'orbit',label:'Service orbit',about:'Services circle the company mark; pick one to read it in the center.',
  fits:c=>c.shown.length>=3,
  html:c=>{const list=c.shown.slice(0,8);return `
<section id="m-orbit" aria-labelledby="m-orbit-h"><div class="wrap mx-split">
  ${head('m-orbit','Everything in one place',`One team for ${list.length} kinds of work`,`Choose a service to see what ${c.name} covers.`)}
  <div class="orbit reveal" style="--n:${list.length}">
    <div class="orbit-ring" aria-hidden="true"></div>
    <div class="orbit-core" aria-live="polite"><strong>${esc(list[0].name)}</strong><span>${esc(short(list[0].summary,120))}</span><a href="${svcLink(list[0])}">Read more</a></div>
    ${list.map((s,i)=>{const a=-Math.PI/2+i*2*Math.PI/list.length;return `<button type="button" class="orbit-node${i?'':' on'}" style="left:${(50+42*Math.cos(a)).toFixed(1)}%;top:${(50+42*Math.sin(a)).toFixed(1)}%" data-name="${esc(s.name)}" data-text="${esc(short(s.summary,120))}" data-href="${svcLink(s)}">${esc(s.name)}</button>`;}).join('')}
  </div>
</div></section>`;},
  css:`.mx-split{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:48px;align-items:center}
@media (max-width:900px){.mx-split{grid-template-columns:minmax(0,1fr)}}
.orbit{position:relative;aspect-ratio:1;max-width:560px;width:100%;margin-inline:auto;--r:42%}
.orbit-ring{position:absolute;inset:8%;border:1px dashed var(--line);border-radius:50%;animation:spin 60s linear infinite}
.orbit-core{position:absolute;inset:27%;border-radius:50%;background:var(--surface);border:1px solid var(--line);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8%;gap:8px}
.orbit-core strong{font:var(--display-weight) clamp(18px,2.2vw,24px)/1.15 var(--f-display);color:var(--text)}
.orbit-core span{font-size:14px;color:var(--muted);line-height:1.45}
.orbit-core a{font-size:14px;font-weight:700;color:var(--link)}
.orbit-node{position:absolute;transform:translate(-50%,-50%);max-width:132px;padding:9px 13px;border-radius:var(--r-chip,999px);border:1px solid var(--line);background:var(--bg);color:var(--text);font:600 13px/1.25 var(--f-body);cursor:pointer;transition:background .25s,color .25s,border-color .25s}
.orbit-node:hover,.orbit-node.on{background:var(--btn);color:var(--btn-ink);border-color:var(--btn)}
@media (max-width:560px){.orbit-node{max-width:96px;padding:7px 9px}.orbit-core{inset:24%}.orbit-core span{display:none}}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.orbit-ring{animation:none}}`,
  js:`/* MODULE orbit: a node fills the center panel; the ring advances on its own until a visitor picks one */
(() => {
  const o = $('.orbit'); if (!o) return;
  const nodes = $$('.orbit-node', o), core = $('.orbit-core', o); let i = 0, auto = !reduce, timer = 0;
  const show = n => { nodes.forEach(x => x.classList.toggle('on', x === n)); core.querySelector('strong').textContent = n.dataset.name; core.querySelector('span').textContent = n.dataset.text; core.querySelector('a').href = n.dataset.href; };
  nodes.forEach(n => n.addEventListener('click', () => { auto = false; show(n); }));
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && auto) timer = setInterval(() => { if (!auto) return clearInterval(timer); i = (i + 1) % nodes.length; show(nodes[i]); }, 3200); }).observe(o);
})();`
},
{
  id:'bento',replaces:'services',label:'Bento grid',about:'Services in an asymmetric grid; the first tile is large and every tile reveals its points on hover.',
  fits:c=>c.shown.length>=4,
  html:c=>{const list=c.shown.slice(0,7);return `
<section class="alt" id="m-bento" aria-labelledby="m-bento-h"><div class="wrap">
  ${head('m-bento','What we do',`How ${c.name} helps`)}
  <div class="bento">
    ${list.map((s,i)=>`<a class="bento-tile reveal${i===0?' big':''}" href="${svcLink(s)}"><span class="bento-n">${String(i+1).padStart(2,'0')}</span><h3>${esc(s.name)}</h3><p>${esc(short(s.summary,i?130:220))}</p>${s.points.length?`<ul>${s.points.slice(0,i?3:5).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:''}</a>`).join('')}
  </div>
</div></section>`;},
  css:`.bento{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(200px,auto);gap:16px;margin-top:40px}
.bento-tile{position:relative;display:flex;flex-direction:column;gap:10px;padding:26px;border-radius:var(--r-card);background:var(--surface);border:1px solid var(--line);color:var(--text);text-decoration:none;overflow:hidden;transition:border-color .3s,transform .3s}
.bento-tile.big{grid-column:span 2;grid-row:span 2;padding:36px}
.bento-tile.big h3{font-size:clamp(28px,3vw,40px)}
.bento-tile h3{font-size:22px}
.bento-tile p{color:var(--muted);font-size:15px}
.bento-tile ul{list-style:none;display:grid;gap:6px;margin-top:auto;font-size:14px;color:var(--muted);max-height:0;overflow:hidden;transition:max-height .45s}
.bento-tile.big ul,.bento-tile:hover ul,.bento-tile:focus-visible ul{max-height:220px}
.bento-tile li::before{content:"+ ";color:var(--accent);font-weight:700}
.bento-tile:hover{border-color:var(--accent);transform:translateY(-3px)}
.bento-n{font:700 13px var(--f-body);letter-spacing:.1em;color:var(--accent)}
@media (max-width:900px){.bento{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.bento{grid-template-columns:minmax(0,1fr)}.bento-tile.big{grid-column:auto;grid-row:auto}.bento-tile ul{max-height:none}}`,
  js:''
},
{
  id:'ticker',label:'Ticker band',about:'Two lines of services and industries drift in opposite directions.',
  fits:c=>c.shown.length+c.industries.length>=5,
  html:c=>{const a=c.shown.map(s=>s.name),b=c.industries.length?c.industries.map(x=>x.name):a.slice().reverse();const row=(l,cls)=>`<div class="tick-row ${cls}"><div class="tick-track">${[...l,...l].map((t,i)=>`<span${i>=l.length?' aria-hidden="true"':''}>${esc(t)}</span>`).join('')}</div></div>`;return `
<section class="ticker" id="m-ticker" aria-label="Services and industries">
  ${row(a,'')}${row(b,'rev')}
</section>`;},
  css:`.ticker{padding:28px 0;overflow:hidden;border-block:1px solid var(--line);display:grid;gap:10px}
.tick-row{overflow:hidden;-webkit-mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
.tick-track{display:flex;gap:44px;width:max-content;animation:tick 40s linear infinite}
.tick-row.rev .tick-track{animation-direction:reverse;animation-duration:48s}
.tick-track span{font:var(--display-weight) clamp(22px,3vw,40px)/1.2 var(--f-display);color:var(--text);white-space:nowrap}
.tick-track span::after{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--accent);margin-left:44px;vertical-align:middle}
.tick-row.rev span{color:var(--muted)}
.ticker:hover .tick-track{animation-play-state:paused}
@keyframes tick{to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.tick-track{animation:none;flex-wrap:wrap;width:auto;padding-inline:16px}.tick-track span[aria-hidden]{display:none}}`,
  js:''
},
{
  id:'timeline',replaces:'start',label:'Scroll timeline',about:'The getting-started steps on a line that fills as the visitor scrolls.',
  fits:c=>c.steps.length>=3,
  html:c=>`
<section id="m-timeline" aria-labelledby="m-timeline-h"><div class="wrap">
  ${head('m-timeline','How it works','From first call to working plan')}
  <ol class="tline" style="--p:0">
    ${c.steps.map((s,i)=>`<li class="tl-step"><span class="tl-dot">${i+1}</span><div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></li>`).join('')}
  </ol>
</div></section>`,
  css:`.tline{list-style:none;position:relative;display:grid;gap:56px;margin-top:48px;padding-left:64px;max-width:760px}
.tline::before,.tline::after{content:"";position:absolute;left:21px;top:8px;width:3px;bottom:8px;background:var(--line);border-radius:3px}
.tline::after{background:var(--accent);bottom:auto;height:calc((100% - 16px)*var(--p))}
.tl-step{position:relative}
.tl-dot{position:absolute;left:-64px;top:0;width:45px;height:45px;border-radius:50%;display:grid;place-items:center;background:var(--bg);border:3px solid var(--line);font:700 16px var(--f-body);color:var(--text);z-index:1;transition:border-color .4s,background .4s,color .4s}
.tl-step.on .tl-dot{border-color:var(--accent);background:var(--btn);color:var(--btn-ink)}
.tl-step h3{font-size:clamp(22px,2.4vw,30px)}
.tl-step p{color:var(--muted);margin-top:6px;max-width:58ch}`,
  js:`/* MODULE timeline: the line fills with scroll position and each step lights when the line reaches it */
(() => {
  const t = $('.tline'); if (!t) return;
  const steps = $$('.tl-step', t);
  const update = () => { const r = t.getBoundingClientRect(), mid = innerHeight * .6; const p = Math.min(1, Math.max(0, (mid - r.top) / r.height)); t.style.setProperty('--p', reduce ? 1 : p.toFixed(3)); steps.forEach(s => s.classList.toggle('on', reduce || s.getBoundingClientRect().top < mid)); };
  addEventListener('scroll', update, {passive:true}); addEventListener('resize', update); update();
})();`
},
{
  id:'sticky',replaces:'advantage',label:'Sticky story',about:'The advantages scroll past a pinned headline that tracks which one is in view.',
  fits:c=>c.adv.length>=3,
  html:c=>`
<section class="alt" id="m-sticky" aria-labelledby="m-sticky-h"><div class="wrap sticky-grid">
  <div class="sticky-side">${head('m-sticky',c.h.advEyebrow,c.h.advHeadline)}<div class="sticky-count" aria-hidden="true"><b>01</b> / ${String(c.adv.length).padStart(2,'0')}</div></div>
  <div class="sticky-list">
    ${c.adv.map((a,i)=>`<article class="sticky-card" data-n="${String(i+1).padStart(2,'0')}"><strong class="sticky-big">${esc(a.big)}</strong><h3>${esc(a.title)}</h3><p>${esc(a.text)}</p></article>`).join('')}
  </div>
</div></section>`,
  css:`.sticky-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:64px;align-items:start}
.sticky-side{position:sticky;top:calc(var(--nav-h,76px) + 32px)}
.sticky-count{margin-top:28px;font:600 16px var(--f-body);color:var(--muted)}
.sticky-count b{font:var(--display-weight) 56px/1 var(--f-display);color:var(--accent);margin-right:6px}
.sticky-list{display:grid;gap:24px}
.sticky-card{min-height:52vh;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:40px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface);transform:scale(.97);transition:transform .45s,border-color .45s}
.sticky-card.on{transform:none;border-color:var(--accent)}
.sticky-big{font:var(--display-weight) clamp(44px,6vw,80px)/1 var(--f-display);color:var(--accent)}
.sticky-card h3{font-size:clamp(22px,2.4vw,30px)}
.sticky-card p{color:var(--muted)}
@media (max-width:900px){.sticky-grid{grid-template-columns:minmax(0,1fr);gap:32px}.sticky-side{position:static}.sticky-count{display:none}.sticky-card{min-height:0;transform:none}}`,
  js:`/* MODULE sticky: the card nearest the middle of the screen is active and the pinned counter follows it */
(() => {
  const cards = $$('.sticky-card'); if (!cards.length) return;
  const count = $('.sticky-count b');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { cards.forEach(c => c.classList.toggle('on', c === e.target)); if (count) count.textContent = e.target.dataset.n; } }), {rootMargin:'-45% 0px -45% 0px'});
  cards.forEach(c => io.observe(c)); if (reduce) cards.forEach(c => c.classList.add('on'));
})();`
},
{
  id:'stack',label:'Layer stack',about:'Services as stacked layers of one system; hovering or tabbing to a layer lifts it and shows what it covers.',
  fits:c=>c.shown.length>=3,
  html:c=>{const list=c.shown.slice(0,6);return `
<section id="m-stack" aria-labelledby="m-stack-h"><div class="wrap mx-split">
  ${head('m-stack','How it fits together','Layer by layer, one system',`Each layer is a service ${c.name} provides. Select one to see what it covers.`)}
  <div class="stack reveal">
    <div class="stack-layers">${list.map((s,i)=>`<button type="button" class="layer${i?'':' on'}" style="--i:${i}" data-i="${i}"><span>${esc(s.name)}</span></button>`).join('')}</div>
    <div class="stack-info" aria-live="polite">${list.map((s,i)=>`<div class="stack-panel"${i?' hidden':''}><h3>${esc(s.name)}</h3><p>${esc(short(s.summary,180))}</p><a href="${svcLink(s)}">More on ${esc(s.name)}</a></div>`).join('')}</div>
  </div>
</div></section>`;},
  css:`.stack{display:grid;gap:28px}
.stack-layers{display:grid;gap:8px;perspective:900px}
.layer{display:flex;align-items:center;min-height:56px;padding:0 22px;border-radius:calc(var(--r-card)*.6);border:1px solid var(--line);background:var(--surface);color:var(--text);font:700 16px var(--f-body);text-align:left;cursor:pointer;transform:rotateX(38deg) translateZ(0);transform-origin:center bottom;transition:transform .4s,background .3s,color .3s,border-color .3s;margin-top:calc(var(--i)*-6px)}
.layer:hover,.layer:focus-visible,.layer.on{transform:rotateX(0) translateZ(24px);background:var(--btn);color:var(--btn-ink);border-color:var(--btn)}
.stack-panel h3{font-size:24px}
.stack-panel p{color:var(--muted);margin:8px 0 10px}
.stack-panel a{font-weight:700;color:var(--link)}
@media (prefers-reduced-motion:reduce){.layer{transform:none;transition:none}}`,
  js:`/* MODULE stack: one layer is active at a time; its panel shows below */
(() => {
  const s = $('.stack'); if (!s) return;
  const layers = $$('.layer', s), panels = $$('.stack-panel', s);
  const pick = i => { layers.forEach((l, j) => l.classList.toggle('on', j === i)); panels.forEach((p, j) => p.hidden = j !== i); };
  layers.forEach((l, i) => { l.addEventListener('mouseenter', () => pick(i)); l.addEventListener('focus', () => pick(i)); l.addEventListener('click', () => pick(i)); });
})();`
},
{
  id:'switcher',replaces:'services',label:'Auto switcher',about:'Service tabs with a progress bar that advance on their own; the panel shows each service and its points.',
  fits:c=>c.shown.length>=3,
  html:c=>{const list=c.shown.slice(0,6);return `
<section class="alt" id="m-switch" aria-labelledby="m-switch-h"><div class="wrap">
  ${head('m-switch','Services','A closer look at each service')}
  <div class="sw reveal">
    <div class="sw-tabs" role="tablist" aria-label="Services">${list.map((s,i)=>`<button type="button" role="tab" id="sw-t${i}" aria-controls="sw-p${i}" aria-selected="${i?'false':'true'}" class="sw-tab"><span>${esc(s.name)}</span><i aria-hidden="true"></i></button>`).join('')}</div>
    ${list.map((s,i)=>`<div class="sw-panel" role="tabpanel" id="sw-p${i}" aria-labelledby="sw-t${i}"${i?' hidden':''}><div><h3>${esc(s.name)}</h3><p>${esc(s.detail||s.summary)}</p><a class="btn btn-primary" href="${svcLink(s)}">See ${esc(s.name)}</a></div>${s.points.length?`<ul class="ticks">${s.points.slice(0,6).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:''}</div>`).join('')}
  </div>
</div></section>`;},
  css:`.sw{margin-top:40px}
.sw-tabs{display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x mandatory;border-bottom:1px solid var(--line)}
.sw-tab{position:relative;flex:none;scroll-snap-align:start;padding:16px 20px;background:none;border:0;color:var(--muted);font:700 15px var(--f-body);cursor:pointer}
.sw-tab[aria-selected=true]{color:var(--text)}
.sw-tab i{position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--line)}
.sw-tab i::after{content:"";display:block;height:100%;width:0;background:var(--accent)}
.sw-tab[aria-selected=true] i::after{width:100%;animation:swfill 6s linear}
.sw.paused .sw-tab i::after{animation:none;width:100%}
@keyframes swfill{from{width:0}to{width:100%}}
.sw-panel{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:48px;padding:40px 0 0;animation:swin .5s}
.sw-panel h3{font-size:clamp(26px,3vw,38px)}
.sw-panel p{color:var(--muted);margin:12px 0 24px;max-width:60ch}
@keyframes swin{from{opacity:0;transform:translateY(10px)}}
@media (max-width:760px){.sw-panel{grid-template-columns:minmax(0,1fr);gap:24px}}
@media (prefers-reduced-motion:reduce){.sw-tab[aria-selected=true] i::after{animation:none}.sw-panel{animation:none}}`,
  js:`/* MODULE switcher: tabs advance every 6 seconds while on screen; any click or key stops the auto play */
(() => {
  const sw = $('.sw'); if (!sw) return;
  const tabs = $$('.sw-tab', sw), panels = $$('.sw-panel', sw); let i = 0, timer = 0, stopped = reduce;
  const go = n => { i = (n + tabs.length) % tabs.length; tabs.forEach((t, j) => t.setAttribute('aria-selected', j === i)); panels.forEach((p, j) => p.hidden = j !== i); };
  const stop = () => { stopped = true; clearInterval(timer); sw.classList.add('paused'); };
  tabs.forEach((t, j) => { t.addEventListener('click', () => { stop(); go(j); }); t.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { stop(); go(i + (e.key === 'ArrowRight' ? 1 : -1)); tabs[i].focus(); } }); });
  if (reduce) sw.classList.add('paused');
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && !stopped) timer = setInterval(() => go(i + 1), 6000); }).observe(sw);
})();`
},
{
  id:'finder',replaces:'serve',label:'Industry finder',about:'Industry chips; picking one shows how the company works in that field.',
  fits:c=>c.industries.length>=2,
  html:c=>`
<section id="m-finder" aria-labelledby="m-finder-h"><div class="wrap">
  ${head('m-finder','Who we serve','Pick your industry')}
  <div class="finder reveal">
    <div class="finder-chips" role="group" aria-label="Industries">${c.industries.map((x,i)=>`<button type="button" class="chip" aria-pressed="${i?'false':'true'}" data-i="${i}">${esc(x.name)}</button>`).join('')}</div>
    ${c.industries.map((x,i)=>`<div class="finder-card"${i?' hidden':''}><div><span class="eyebrow">${esc(x.name)}</span><h3>${esc(x.summary)}</h3>${x.detail?`<p>${esc(x.detail)}</p>`:''}${c.pages.includes('industries')?`<a href="{{U:industries}}#${x.id}">How we help ${esc(x.name)}</a>`:''}</div>${x.points.length?`<ul class="ticks">${x.points.slice(0,5).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:''}</div>`).join('')}
  </div>
</div></section>`,
  css:`.finder{margin-top:36px}
.finder-chips{display:flex;flex-wrap:wrap;gap:10px}
.chip{padding:11px 18px;border-radius:var(--r-chip,999px);border:1px solid var(--line);background:var(--surface);color:var(--text);font:600 15px var(--f-body);cursor:pointer;transition:all .25s}
.chip[aria-pressed=true]{background:var(--btn);color:var(--btn-ink);border-color:var(--btn)}
.finder-card{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:40px;margin-top:28px;padding:36px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface);animation:swin .45s}
.finder-card h3{font-size:clamp(22px,2.6vw,32px);margin-top:8px}
.finder-card p{color:var(--muted);margin-top:12px}
.finder-card a{display:inline-block;margin-top:16px;font-weight:700;color:var(--link)}
@media (max-width:760px){.finder-card{grid-template-columns:minmax(0,1fr);padding:24px}}`,
  js:`/* MODULE finder: one industry chip at a time */
(() => {
  const f = $('.finder'); if (!f) return;
  const chips = $$('.chip', f), cards = $$('.finder-card', f);
  chips.forEach((c, i) => c.addEventListener('click', () => { chips.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); cards.forEach((x, j) => x.hidden = j !== i); }));
})();`
},
{
  id:'meters',label:'Figure meters',about:'The sourced proof figures, large, each counting up inside a ring as it comes into view.',
  fits:c=>c.proof.length>=2,
  html:c=>`
<section class="alt" id="m-meters" aria-labelledby="m-meters-h"><div class="wrap">
  ${head('m-meters','By the numbers',`${c.name} at a glance`)}
  <ul class="meters">
    ${c.proof.slice(0,4).map(p=>{const m=String(p.big).match(/^(\D*)(\d[\d,]*)(.*)$/);return `<li class="meter reveal"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><circle class="meter-fg" cx="60" cy="60" r="54" pathLength="100"/></svg><strong>${m?`${esc(m[1])}<span data-to="${m[2].replace(/,/g,'')}">${esc(m[2])}</span>${esc(m[3])}`:esc(p.big)}</strong><span class="meter-cap">${esc(p.small)}</span></li>`;}).join('')}
  </ul>
  <p class="fine">Figures from ${esc(c.name)}'s own website.</p>
</div></section>`,
  css:`.meters{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px;margin:44px 0 18px}
.meter{position:relative;display:grid;place-items:center;text-align:center;aspect-ratio:1;max-width:240px;width:100%;margin-inline:auto}
.meter svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.meter circle{fill:none;stroke:var(--line);stroke-width:4}
.meter .meter-fg{stroke:var(--accent);stroke-dasharray:100;stroke-dashoffset:100;stroke-linecap:round;transition:stroke-dashoffset 1.6s ease-out}
.meter.in .meter-fg{stroke-dashoffset:0}
.meter strong{position:relative;font:var(--display-weight) clamp(34px,4vw,52px)/1 var(--f-display);color:var(--text);align-self:end}
.meter-cap{position:relative;align-self:start;margin-top:8px;max-width:70%;font-size:14px;color:var(--muted)}`,
  js:`/* MODULE meters: rings draw and whole numbers count up once, when the figure scrolls into view */
(() => {
  const ms = $$('.meter'); if (!ms.length) return;
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('in'); const n = e.target.querySelector('[data-to]'); if (!n || reduce) return; const to = +n.dataset.to, t0 = performance.now(), keep = n.textContent; if (to < 10 || (to > 1900 && to < 2100)) return; const step = t => { const k = Math.min(1, (t - t0) / 1400); n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); else n.textContent = keep; }; requestAnimationFrame(step); }), {threshold:.4});
  ms.forEach(m => io.observe(m));
})();`
},
{
  id:'flip',replaces:'advantage',label:'Flip cards',about:'Each advantage is a card that turns over to explain itself.',
  fits:c=>c.adv.length>=3,
  html:c=>`
<section id="m-flip" aria-labelledby="m-flip-h"><div class="wrap">
  ${head('m-flip',c.h.advEyebrow,c.h.advHeadline,'Turn a card over for the detail.')}
  <div class="flips">
    ${c.adv.map(a=>`<button type="button" class="flip reveal" aria-pressed="false"><span class="flip-in"><span class="flip-face"><strong>${esc(a.big)}</strong><span>${esc(a.title)}</span></span><span class="flip-face flip-back"><span class="flip-t">${esc(a.title)}</span><span>${esc(a.text)}</span></span></span></button>`).join('')}
  </div>
</div></section>`,
  css:`.flips{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-top:40px}
.flip{perspective:1000px;background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left;min-height:300px}
.flip-in{position:relative;display:block;width:100%;height:100%;min-height:300px;transform-style:preserve-3d;transition:transform .7s}
.flip[aria-pressed=true] .flip-in{transform:rotateY(180deg)}
.flip-face{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:30px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface);backface-visibility:hidden}
.flip-face strong{font:var(--display-weight) clamp(48px,6vw,76px)/1 var(--f-display);color:var(--accent)}
.flip-face>span{font:700 19px/1.3 var(--f-body);color:var(--text)}
.flip-back{transform:rotateY(180deg);justify-content:center;background:var(--btn);border-color:var(--btn)}
.flip-back span{color:var(--btn-ink);font:400 16px/1.55 var(--f-body)}
.flip-back .flip-t{font:700 20px/1.3 var(--f-body)}
.flip:hover .flip-face:not(.flip-back){border-color:var(--accent)}
@media (prefers-reduced-motion:reduce){.flip-in{transition:none}}`,
  js:`/* MODULE flip: a card turns on click or Enter/Space */
(() => { $$('.flip').forEach(f => f.addEventListener('click', () => f.setAttribute('aria-pressed', f.getAttribute('aria-pressed') !== 'true'))); })();`
},
{
  id:'network',label:'Live network',about:'The company as a hub, wired to each service, with signals travelling the lines.',
  fits:c=>c.shown.length>=4,
  html:c=>{const list=c.shown.slice(0,6),W=720,H=420,cx=W/2,cy=H/2;const pts=list.map((s,i)=>{const a=-Math.PI/2+i*2*Math.PI/list.length;return {s,x:Math.round(cx+Math.cos(a)*285),y:Math.round(cy+Math.sin(a)*160)};});return `
<section class="alt" id="m-network" aria-labelledby="m-network-h"><div class="wrap">
  ${head('m-network','Connected','Every service, one connected team',`${c.name} runs these services together, so nothing falls between providers.`)}
  <div class="net reveal">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.name)} connected to ${esc(list.map(s=>s.name).join(', '))}">
      ${pts.map((p,i)=>`<path class="net-line" id="net-l${i}" d="M${cx} ${cy} L${p.x} ${p.y}"/>`).join('')}
      ${pts.map((p,i)=>`<circle class="net-pulse" r="4"><animateMotion dur="${2.4+i*.35}s" repeatCount="indefinite" begin="${i*.4}s"><mpath href="#net-l${i}"/></animateMotion></circle>`).join('')}
      <circle class="net-hub" cx="${cx}" cy="${cy}" r="46"/>
      <text class="net-hub-t" x="${cx}" y="${cy+6}" text-anchor="middle">${esc(c.logo)}</text>
      ${pts.map(p=>`<g class="net-node"><circle cx="${p.x}" cy="${p.y}" r="9"/><text x="${p.x}" y="${p.y+(p.y<cy?-18:30)}" text-anchor="middle">${esc(p.s.name.length>26?p.s.name.slice(0,24)+'..':p.s.name)}</text></g>`).join('')}
    </svg>
  </div>
  <ul class="net-list">${list.map(s=>`<li><a href="${svcLink(s)}">${esc(s.name)}</a></li>`).join('')}</ul>
</div></section>`;},
  css:`.net{margin-top:32px}
.net svg{width:100%;height:auto;overflow:visible}
.net-line{stroke:var(--line);stroke-width:2;fill:none}
.net-pulse{fill:var(--accent)}
.net-hub{fill:var(--btn);stroke:var(--accent);stroke-width:3}
.net-hub-t{fill:var(--btn-ink);font:700 16px var(--f-body)}
.net-node circle{fill:var(--bg);stroke:var(--accent);stroke-width:3}
.net-node text{fill:var(--text);font:600 15px var(--f-body)}
.net-list{list-style:none;display:none;flex-wrap:wrap;gap:10px;margin-top:20px}
.net-list a{display:inline-block;padding:9px 14px;border:1px solid var(--line);border-radius:var(--r-chip,999px);color:var(--text);font-weight:600;font-size:15px;text-decoration:none}
@media (max-width:700px){.net svg text{display:none}.net-list{display:flex}}
@media (prefers-reduced-motion:reduce){.net-pulse{display:none}}`,
  js:''
},
{
  id:'rail',replaces:'services',label:'Card rail',about:'Services on a horizontal rail that snaps card by card, with arrows and a progress bar.',
  fits:c=>c.shown.length>=4,
  html:c=>`
<section id="m-rail" aria-labelledby="m-rail-h"><div class="wrap">
  <div class="rail-head">${head('m-rail','Services',`What ${c.name} takes care of`)}<div class="rail-btns"><button type="button" class="rail-b" data-d="-1" aria-label="Previous service">&#8592;</button><button type="button" class="rail-b" data-d="1" aria-label="Next service">&#8594;</button></div></div>
  <div class="rail" tabindex="0" aria-label="Services, scroll sideways">
    ${c.shown.map((s,i)=>`<a class="rail-card" href="${svcLink(s)}">${c.images['svc-'+s.id]?`<img src="{{P}}img/${esc(c.images['svc-'+s.id].file)}" alt="${esc(c.images['svc-'+s.id].alt)}" width="1024" height="768" loading="lazy">`:''}<span class="bento-n">${String(i+1).padStart(2,'0')}</span><h3>${esc(s.name)}</h3><p>${esc(short(s.summary,140))}</p></a>`).join('')}
  </div>
  <div class="rail-bar" aria-hidden="true"><i></i></div>
</div></section>`,
  css:`.rail-head{display:flex;justify-content:space-between;align-items:end;gap:20px;flex-wrap:wrap}
.rail-btns{display:flex;gap:10px}
.rail-b{width:52px;height:52px;border-radius:var(--r-btn,999px);border:1px solid var(--line);background:var(--surface);color:var(--text);font-size:20px;cursor:pointer}
.rail-b:hover{border-color:var(--accent)}
.rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(260px,32%);gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;margin-top:36px;padding-bottom:6px;scrollbar-width:none}
.rail::-webkit-scrollbar{display:none}
.rail-card{scroll-snap-align:start;display:flex;flex-direction:column;gap:10px;padding:22px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface);color:var(--text);text-decoration:none;min-width:0}
.rail-card img{width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:calc(var(--r-card)*.7);margin-bottom:6px}
.rail-card h3{font-size:22px}
.rail-card p{color:var(--muted);font-size:15px}
.rail-card:hover{border-color:var(--accent)}
.rail-bar{height:3px;background:var(--line);margin-top:20px;border-radius:3px}
.rail-bar i{display:block;height:100%;width:20%;background:var(--accent);border-radius:3px;transition:width .2s}
@media (max-width:700px){.rail{grid-auto-columns:82%}}`,
  js:`/* MODULE rail: arrows move one card, arrow keys work on the focused rail, and the bar shows how far along it is */
(() => {
  const r = $('.rail'); if (!r) return;
  const bar = $('.rail-bar i'), card = () => r.querySelector('.rail-card').getBoundingClientRect().width + 20;
  const move = d => r.scrollBy({left: d * card(), behavior: reduce ? 'auto' : 'smooth'});
  $$('.rail-b').forEach(b => b.addEventListener('click', () => move(+b.dataset.d)));
  r.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1); } });
  const upd = () => { const max = r.scrollWidth - r.clientWidth; if (bar) bar.style.width = (max > 0 ? 15 + 85 * r.scrollLeft / max : 100) + '%'; };
  r.addEventListener('scroll', upd, {passive:true}); upd();
})();`
},
{
  id:'askbox',label:'Question finder',about:'The verbatim FAQs with a live search box that filters as the visitor types.',
  fits:c=>c.faqs.length>=4,
  html:c=>`
<section class="alt" id="m-ask" aria-labelledby="m-ask-h"><div class="wrap ask">
  ${head('m-ask','Questions','Find your answer')}
  <label class="ask-l" for="ask-q">Search the questions</label>
  <input id="ask-q" class="ask-q" type="search" autocomplete="off" placeholder="Try contract, on site, response">
  <div class="ask-list">${c.faqs.map(f=>`<details class="ask-item"><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join('')}</div>
  <p class="ask-none" hidden>No question matches that yet. <a href="{{U:contact}}">Ask us directly</a>.</p>
</div></section>`,
  css:`.ask{max-width:820px}
.ask-l{display:block;margin-top:28px;font-weight:700;font-size:15px}
.ask-q{width:100%;margin-top:8px;padding:16px 18px;border-radius:calc(var(--r-card)*.6);border:1px solid var(--line);background:var(--surface);color:var(--text);font:16px var(--f-body)}
.ask-list{display:grid;gap:10px;margin-top:20px}
.ask-item{border:1px solid var(--line);border-radius:calc(var(--r-card)*.6);background:var(--surface);padding:4px 20px}
.ask-item p{color:var(--muted);padding-bottom:16px}
.ask-none{margin-top:16px;color:var(--muted)}
.ask-none a{color:var(--link);font-weight:700}`,
  js:`/* MODULE askbox: hide questions whose text does not contain every typed word */
(() => {
  const q = $('#ask-q'); if (!q) return;
  const items = $$('.ask-item'), none = $('.ask-none');
  q.addEventListener('input', () => { const w = q.value.toLowerCase().split(/\\s+/).filter(Boolean); let shown = 0; items.forEach(it => { const ok = w.every(x => it.textContent.toLowerCase().includes(x)); it.hidden = !ok; if (ok) shown++; if (ok && w.length) it.open = true; }); none.hidden = shown > 0; });
})();`
},
{
  id:'included',label:'Checklist reveal',about:'What each service includes, as checklists whose ticks draw in as they scroll into view.',
  fits:c=>c.shown.filter(s=>s.points.length>=3).length>=3,
  html:c=>{const list=c.shown.filter(s=>s.points.length>=3).slice(0,6);return `
<section id="m-incl" aria-labelledby="m-incl-h"><div class="wrap">
  ${head('m-incl','What is included','What each service covers')}
  <div class="incl">${list.map(s=>`<div class="incl-col reveal"><h3><a href="${svcLink(s)}">${esc(s.name)}</a></h3><ul>${s.points.slice(0,6).map((p,i)=>`<li style="--d:${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1"/></svg>${esc(p)}</li>`).join('')}</ul></div>`).join('')}</div>
</div></section>`;},
  css:`.incl{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:20px;margin-top:40px}
.incl-col{padding:28px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface)}
.incl-col h3{font-size:21px;margin-bottom:16px}
.incl-col h3 a{color:var(--text);text-decoration:none}
.incl-col h3 a:hover{color:var(--link)}
.incl-col ul{list-style:none;display:grid;gap:12px}
.incl-col li{display:flex;gap:10px;align-items:flex-start;color:var(--muted);font-size:15px}
.incl-col svg{flex:none;width:22px;height:22px;fill:none;stroke:var(--accent);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .5s calc(var(--d)*.12s)}
.incl-col.in svg{stroke-dashoffset:0}
@media (prefers-reduced-motion:reduce){.incl-col svg{stroke-dashoffset:0;transition:none}}`,
  js:''
},
{
  id:'spotlight',replaces:'reviews',label:'Quote spotlight',about:'One verbatim client quote at a time, large, crossfading with dots to choose.',
  fits:c=>c.reviews.length>=2,
  html:c=>`
<section class="alt" id="m-spot" aria-labelledby="m-spot-h"><div class="wrap spot">
  <h2 id="m-spot-h" class="sr-only">What clients say</h2>
  <div class="spot-stage">${c.reviews.slice(0,6).map((r,i)=>`<figure class="spot-q${i?'':' on'}"><blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)}</figcaption></figure>`).join('')}</div>
  <div class="spot-dots">${c.reviews.slice(0,6).map((r,i)=>`<button type="button" class="spot-dot" aria-label="Quote ${i+1}" aria-pressed="${i?'false':'true'}"></button>`).join('')}</div>
</div></section>`,
  css:`.spot{text-align:center;max-width:960px}
.spot-stage{display:grid}
.spot-q{grid-area:1/1;visibility:hidden}
.spot-q.on{visibility:visible;animation:swin .6s}
.spot-q blockquote{font:var(--display-weight) clamp(24px,3.4vw,42px)/1.3 var(--f-display);color:var(--text)}
.spot-q blockquote::before{content:"\\201C";display:block;font-size:2.2em;line-height:.6;color:var(--accent)}
.spot-q figcaption{margin-top:22px;color:var(--muted);font-weight:600}
.spot-dots{display:flex;justify-content:center;gap:4px;margin-top:28px}
.spot-dot{width:44px;height:44px;border:0;background:none;cursor:pointer;position:relative}
.spot-dot::after{content:"";position:absolute;inset:17px;border-radius:50%;background:var(--line)}
.spot-dot[aria-pressed=true]::after{background:var(--accent)}`,
  js:`/* MODULE spotlight: quotes crossfade every 7 seconds while on screen; a dot picks one and stops the cycle */
(() => {
  const qs = $$('.spot-q'); if (!qs.length) return;
  const dots = $$('.spot-dot'); let i = 0, timer = 0, stopped = reduce;
  const show = n => { i = n % qs.length; qs.forEach((q, j) => q.classList.toggle('on', j === i)); dots.forEach((d, j) => d.setAttribute('aria-pressed', j === i)); };
  dots.forEach((d, j) => d.addEventListener('click', () => { stopped = true; clearInterval(timer); show(j); }));
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && !stopped) timer = setInterval(() => show(i + 1), 7000); }).observe(qs[0].parentNode);
})();`
}
];
export const MODULE_IDS=MODULES.map(m=>m.id);
export const moduleById=id=>MODULES.find(m=>m.id===id);

// Everything a module may use, gathered once from the checked plan and copy.
export function moduleContext(plan,copy,images,pages){
  return {name:plan.partnerName,logo:plan.logoWord||plan.partnerName,pages,images,h:copy.home,
    shown:plan.services.filter(s=>!copy.services.items[s.id]?.thin).slice(0,12),industries:plan.industries,steps:plan.steps,
    adv:copy.home.advItems||[],proof:plan.proof||[],faqs:plan.faqs||[],reviews:plan.reviews||[]};
}
// The modules a site actually renders: the ones asked for that have enough content, in order, no repeats.
export function usableModules(ids,ctx){return [...new Set(ids||[])].map(moduleById).filter(m=>m&&m.fits(ctx));}
// Reveal fallback for module elements that need an "in" class (meters, checklists), reusing the page's reveal.
export const MODULE_BASE_JS=`/* MODULES: shared "in" class for module parts that animate once on entry */
(() => { const els = $$('.incl-col'); if (!els.length) return; if (reduce || !('IntersectionObserver' in window)) return els.forEach(e => e.classList.add('in')); const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.3}); els.forEach(e => io.observe(e)); })();`;
export const MODULE_BASE_CSS=`.mx-head h2{max-width:22ch}\n.sw-panel[hidden],.finder-card[hidden],.stack-panel[hidden],.ask-item[hidden],.ask-none[hidden]{display:none}\n@keyframes swin{from{opacity:0;transform:translateY(10px)}}`;

// Places the chosen modules on the home page. A module that replaces a built-in section takes that section's
// place and keeps its id, so every link to it still works; the others are spread through the middle of the page.
export function composeHome(parts,order,mods){
  const out={...parts},added=[];
  for(const m of mods){
    if(m.replaces&&out[m.replaces]!==undefined){const id=m.replaces;out[id]=m.htmlOut.replace(/<section([^>]*)\sid="m-[a-z]+"/,`<section$1 id="${id}"`);}
    else added.push(m.htmlOut);
  }
  const keys=[...order],slots=[1,4,6];
  const html=keys.map(k=>out[k]);
  added.forEach((a,i)=>html.splice(Math.min(html.length,(slots[i]??html.length)+i),0,a));
  return html.join('');
}
// The nth site's module mix: usually one new way to show services, one for the advantages, and two extras.
// Some sites keep a built-in section, so the built-in modules stay in the rotation too.
const POOLS={services:['bento','rail','switcher',null],advantage:['sticky','flip',null],start:['timeline',null],serve:['finder',null],reviews:['spotlight',null],
  extra:['orbit','network','meters','ticker','stack','included','askbox']};
export function dealModules(n){
  const pick=(list,k)=>list[(n*k+Math.floor(n/list.length))%list.length];
  const extra=POOLS.extra,e1=extra[n%extra.length],e2=extra[(n*3+2)%extra.length];
  return [pick(POOLS.services,1),pick(POOLS.advantage,2),pick(POOLS.start,1),pick(POOLS.serve,3),pick(POOLS.reviews,1),e1,e2===e1?extra[(n+1)%extra.length]:e2].filter(Boolean);
}
