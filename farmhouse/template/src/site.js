/* site.js: every behavior on the page. The preview CSP (script-src 'self') blocks inline
   scripts and inline handlers (onclick=...), eval and network calls, so everything lives here.
   Each block returns early when its section is missing, so deleting a section is safe. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* Run frame(t) only while el is on screen and motion is allowed. Use it for every canvas
   or endless animation: a loop that never stops is what dragged Farmhouse's mobile score down. */
function loopWhenVisible(el, frame){
  if (!el) return;
  if (reduce) { frame(performance.now()); return; }
  let on = false, id = 0;
  const tick = t => { frame(t); id = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !on) { on = true; id = requestAnimationFrame(tick); }
    else if (!e.isIntersecting && on) { on = false; cancelAnimationFrame(id); }
  }).observe(el);
}

/* Nav background on scroll */
const nav = $('#nav');
if (nav) addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 30), {passive:true});

/* Multi-page: mark the nav link for the page being viewed (hosted /ws/slug/page or desktop page/index.html) */
(() => {
  const here = location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
  $$('.nav-links a').forEach(a => {
    const there = new URL(a.href, location.href).pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
    if (there === here) a.setAttribute('aria-current', 'page');
  });
})();

/* Mobile menu */
(() => {
  const btn = $('.menu-btn'), links = $('#navLinks'); if (!btn || !links) return;
  const set = open => { links.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); nav.classList.toggle('scrolled', open || scrollY > 30); };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  links.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
})();

/* Cookie notice (essential cookies only) */
(() => {
  const box = $('#cookie-notice'); if (!box) return;
  const key = (document.documentElement.dataset.slug || 'site') + '-cookie-ok';
  let seen = false;
  try { seen = localStorage.getItem(key) === '1'; } catch (e) {}
  if (!seen) box.hidden = false;
  $('#cookie-ok').addEventListener('click', () => { box.hidden = true; try { localStorage.setItem(key, '1'); } catch (e) {} });
})();

/* Hero canvas: living network that reacts to the cursor */
(() => {
  const c = document.getElementById('heroCanvas'); if (!c) return;
  const x = c.getContext('2d'), host = c.parentElement;
  let W, H, nodes = [], mouse = {x:-999, y:-999}, sparks = [];
  const col = {s:c.dataset.s||'125,220,151', b:c.dataset.b||'124,196,255', w:c.dataset.w||'240,191,85'};
  function resize(){
    const DPR = Math.min(devicePixelRatio || 1, 2);
    W = c.clientWidth; H = c.clientHeight;
    c.width = W * DPR; c.height = H * DPR; x.setTransform(DPR,0,0,DPR,0,0);
    const n = Math.round(Math.min(110, W * H / 13000));
    nodes = Array.from({length:n}, () => ({
      x: Math.random()*W, y: Math.random()*H,
      vx: (Math.random()-.5)*.3, vy: (Math.random()-.5)*.3,
      r: Math.random()*1.8 + 1, glow: 0,
      hue: Math.random() < .2 ? 'w' : (Math.random() < .5 ? 's' : 'b')
    }));
  }
  addEventListener('resize', resize); resize();
  host.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  host.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
  host.addEventListener('click', e => {
    if (e.target.closest('a,button')) return;
    const r = c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    for (let k=0;k<30;k++){ const a=Math.random()*Math.PI*2, s=Math.random()*3+1; sparks.push({x:px,y:py,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:1}); }
    for (let k=0;k<4;k++) nodes.push({x:px+(Math.random()-.5)*40,y:py+(Math.random()-.5)*40,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6,r:2.6,glow:1,hue:'w'});
  });
  function frame(){
    x.clearRect(0,0,W,H);
    const L = 150;
    for (const p of nodes){
      p.x += p.vx; p.y += p.vy;
      if (p.x<0||p.x>W) p.vx*=-1; if (p.y<0||p.y>H) p.vy*=-1;
      const d = Math.hypot(p.x-mouse.x, p.y-mouse.y);
      p.glow = Math.max(p.glow*.97, d < 180 ? 1 - d/180 : 0);
      if (d < 180 && d > 40){ p.x += (mouse.x-p.x)*.004; p.y += (mouse.y-p.y)*.004; }
    }
    for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++){
      const a=nodes[i], b=nodes[j], d=Math.hypot(a.x-b.x,a.y-b.y);
      if (d<L){
        const g = Math.max(a.glow,b.glow);
        x.strokeStyle = g > .05 ? `rgba(${col.w},${(1-d/L)*(.2+g*.6)})` : `rgba(${col.s},${(1-d/L)*.16})`;
        x.lineWidth = g > .05 ? 1.2 : .8;
        x.beginPath(); x.moveTo(a.x,a.y); x.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+8,b.x,b.y); x.stroke();
      }
    }
    if (mouse.x > -1) for (const p of nodes){
      const d = Math.hypot(p.x-mouse.x,p.y-mouse.y);
      if (d < 180){ x.strokeStyle=`rgba(${col.w},${.45*(1-d/180)})`; x.lineWidth=1; x.beginPath(); x.moveTo(mouse.x,mouse.y); x.lineTo(p.x,p.y); x.stroke(); }
    }
    for (const p of nodes){
      x.fillStyle = `rgba(${col[p.hue]},${.55+p.glow*.45})`;
      x.shadowColor = `rgba(${col[p.hue]},1)`; x.shadowBlur = 6 + p.glow*18;
      x.beginPath(); x.arc(p.x,p.y,p.r+p.glow*2.5,0,Math.PI*2); x.fill();
    }
    x.shadowBlur = 0;
    sparks = sparks.filter(s => (s.life -= .02) > 0);
    for (const s of sparks){ s.x+=s.vx; s.y+=s.vy; s.vy+=.05; x.fillStyle=`rgba(${col.w},${s.life})`; x.fillRect(s.x,s.y,2.5,2.5); }
    if (nodes.length > 170) nodes.splice(0, nodes.length-170);
  }
  loopWhenVisible(c, frame);
})();

/* Typewriter: <span class="rotator" id="rot" data-words="first|second|third">first</span> */
(() => {
  const el = $('#rot'); if (!el || reduce) return;
  const words = el.dataset.words.split('|');
  let w = 0, i = words[0].length, del = true;
  setTimeout(function tick(){
    const word = words[w];
    i += del ? -1 : 1;
    el.textContent = word.slice(0, i);
    let t = del ? 45 : 85;
    if (!del && i === word.length){ del = true; t = 1900; }
    else if (del && i === 0){ del = false; w = (w + 1) % words.length; t = 250; }
    setTimeout(tick, t);
  }, 2200);
})();

/* Tabs (role=tab / role=tabpanel, arrow keys move between tabs). Each tablist is its own group. */
(() => {
  $$('[role=tablist]').forEach(list => {
    const tabs = $$('[role=tab]', list); if (!tabs.length) return;
    const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
    function show(i){
      tabs.forEach((t, j) => { t.setAttribute('aria-selected', i === j); t.tabIndex = i === j ? 0 : -1; panels[j].hidden = i !== j; panels[j].classList.remove('fade'); });
      panels[i].classList.remove('fade'); void panels[i].offsetWidth; panels[i].classList.add('fade');
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', e => { const k = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (k){ const n = (i + k + tabs.length) % tabs.length; show(n); tabs[n].focus(); } });
    });
    // Multi-page: a link like industries#p2 opens that tab
    const fromHash = panels.findIndex(p => p && '#' + p.id === location.hash);
    show(fromHash > 0 ? fromHash : 0);
  });
})();

/* Stream: every line in the visible list flows into one core, and one heartbeat line runs out.
   Colors come from the card's brand tokens; the visible tab sets the lines; still frame under reduced motion. */
(() => {
  const stage = $('[data-stream]'); if (!stage) return;
  const c = $('.stream-canvas', stage), x = c.getContext('2d'), core = $('.stream-core', stage), panels = $$('.stream-panel', stage);
  const rgb = v => { const p = document.createElement('i'); p.style.color = v; stage.append(p); const m = getComputedStyle(p).color.match(/[\d.]+/g) || ['255','255','255']; p.remove(); return m.slice(0, 3).join(','); };
  const css = getComputedStyle(stage), col = {t:rgb(css.getPropertyValue('--text').trim()), a:rgb(css.getPropertyValue('--accent').trim()), l:rgb(css.getPropertyValue('--line').trim())};
  const t0 = performance.now();
  let W = 0, H = 0, L = 0, ox = 0, cy = 0, ys = [], shown = t0;
  const ekg = p => { const g = (m, w, a) => a * Math.exp(-(((p - m) / w) ** 2)); return g(.16,.035,.13) + g(.29,.009,-.16) + g(.325,.013,1) + g(.36,.011,-.32) + g(.56,.05,.26); };
  const strand = (i, k, u, t, y0) => {
    const e0 = u < .12 ? 0 : (u - .12) / .88, e = e0 * e0 * (3 - 2 * e0), amp = (1 - e) * (5 + k * 3.5);
    return y0 + (cy - y0) * e + Math.sin(u * 9 + t * 1.5 * (1 + k * .3) + i * 1.7 + k * 2.1) * amp + Math.sin(u * 23 - t * 2.2 + i * 3 + k) * amp * .35;
  };
  function frame(now){
    if (!W || !H) return;
    const t = reduce ? 1.4 : (now - t0) / 1000, rv = reduce ? 1 : Math.min(1, (now - shown) / 900);
    x.clearRect(0, 0, W, H);
    x.lineWidth = 1; x.strokeStyle = `rgba(${col.l},.45)`; x.beginPath();
    for (let gx = ox + 24; gx < W - 8; gx += 26){ x.moveTo(gx + .5, 40); x.lineTo(gx + .5, H - 16); }
    for (let gy = cy % 26; gy < H - 16; gy += 26) if (gy > 40){ x.moveTo(ox + 24, gy + .5); x.lineTo(W - 8, gy + .5); }
    x.stroke();
    const g = x.createLinearGradient(L, 0, ox, 0);
    g.addColorStop(0, `rgba(${col.t},.95)`); g.addColorStop(.65, `rgba(${col.t},.7)`); g.addColorStop(1, `rgba(${col.a},1)`);
    x.strokeStyle = g;
    const N = 44, stop = Math.max(1, Math.round(N * rv));
    ys.forEach((y0, i) => { for (let k = 0; k < 3; k++){
      x.globalAlpha = [.9, .42, .2][k]; x.lineWidth = [1.6, 1.1, 1][k]; x.beginPath();
      for (let s = 0; s <= stop; s++){ const u = s / N, px = L + (ox - L) * u, py = strand(i, k, u, t, y0); s ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
    } });
    x.globalAlpha = 1;
    if (!reduce && rv === 1) ys.forEach((y0, i) => { const p = (t * .32 + i * .173) % 1; x.fillStyle = `rgba(${col.a},${Math.sin(Math.PI * p) * .95})`; x.beginPath(); x.arc(L + (ox - L) * p, strand(i, 0, p, t, y0), 2.4, 0, 6.2832); x.fill(); });
    const x0 = ox + 14, x1 = W - 14;
    if (x1 > x0){
      const P = Math.max(110, Math.min(180, (x1 - x0) / 2.3)), amp = Math.min(H * .24, 74), ph = reduce ? P * .3 : (t * 58) % P;
      const sg = x.createLinearGradient(x0, 0, x1, 0);
      sg.addColorStop(0, `rgba(${col.a},1)`); sg.addColorStop(.75, `rgba(${col.a},.75)`); sg.addColorStop(1, `rgba(${col.a},.05)`);
      const line = () => { x.beginPath(); for (let px = x0; px <= x1; px += 1.5){ const q = ((((px - ox - ph) % P) + P) % P) / P, py = cy - ekg(q) * amp; px === x0 ? x.moveTo(px, py) : x.lineTo(px, py); } };
      x.strokeStyle = sg; x.lineJoin = 'round';
      x.globalAlpha = .16; x.lineWidth = 7; line(); x.stroke();
      x.globalAlpha = 1; x.lineWidth = 2; line(); x.stroke();
    }
    const r = 10 + (reduce ? 0 : Math.sin(t * 2.4) * 1.3), glow = x.createRadialGradient(ox, cy, 0, ox, cy, 52);
    glow.addColorStop(0, `rgba(${col.a},.45)`); glow.addColorStop(.4, `rgba(${col.a},.14)`); glow.addColorStop(1, `rgba(${col.a},0)`);
    x.fillStyle = glow; x.beginPath(); x.arc(ox, cy, 52, 0, 6.2832); x.fill();
    x.strokeStyle = `rgba(${col.a},.5)`; x.lineWidth = 1.2; x.beginPath(); x.arc(ox, cy, r + 8, 0, 6.2832); x.stroke();
    x.fillStyle = `rgba(${col.a},1)`; x.beginPath(); x.arc(ox, cy, r, 0, 6.2832); x.fill();
    x.fillStyle = `rgba(${col.t},.95)`; x.beginPath(); x.arc(ox, cy, 3, 0, 6.2832); x.fill();
  }
  function measure(){
    const r = stage.getBoundingClientRect(), DPR = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); x.setTransform(DPR, 0, 0, DPR, 0, 0);
    const panel = panels.find(p => !p.hidden) || panels[0];
    L = panel.getBoundingClientRect().right - r.left + 12;
    ys = $$('li', panel).map(li => { const b = li.getBoundingClientRect(); return b.top - r.top + b.height / 2; });
    cy = H / 2; ox = L + (W - L) * (W < 600 ? .24 : .3);
    core.style.left = ox + 'px'; core.style.top = (cy + 30) + 'px';
    shown = performance.now(); frame(shown);
  }
  measure();
  const sizeWatch = new ResizeObserver(measure); sizeWatch.observe(stage);
  const tabWatch = new MutationObserver(measure); panels.forEach(p => tabWatch.observe(p, {attributes:true, attributeFilter:['hidden']}));
  if (document.fonts) document.fonts.ready.then(measure);
  loopWhenVisible(stage, frame);
})();

/* Cost calculator. EDIT the formula and the copy for this partner; every default needs a cited source. */
(() => {
  const staff = $('#staff'), mins = $('#mins'), rate = $('#rate'); if (!staff || !mins || !rate) return;
  const money = $('#money'), hours = $('#hours'), formula = $('#formula');
  const DAYS = 250; // 5 days x 50 weeks, matching the Robert Half survey's own annualization
  let shown = 0, anim;
  const ranges = [staff, mins, rate];
  function calc(){
    ranges.forEach(r => {
      r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
      if (r.dataset.out) document.getElementById(r.dataset.out).textContent = (r.dataset.prefix || '') + r.value;
    });
    const h = Math.round(staff.value * mins.value / 60 * DAYS), target = h * rate.value;
    hours.textContent = `${h.toLocaleString()} hours a year, about ${Math.round(mins.value / 60 * DAYS)} hours per person`;
    formula.textContent = `${staff.value} staff × ${mins.value} min/day × ${DAYS} workdays × $${rate.value}/hr`;
    cancelAnimationFrame(anim);
    if (reduce) { shown = target; money.textContent = '$' + target.toLocaleString(); return; }
    const from = shown, t0 = performance.now();
    (function step(t){ const k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
      shown = Math.round(from + (target - from) * e); money.textContent = '$' + shown.toLocaleString();
      if (k < 1) anim = requestAnimationFrame(step); })(t0);
  }
  ranges.forEach(r => r.addEventListener('input', calc)); calc();
})();

/* Health check / readiness quiz: score = yes / (yes + no); "na" answers are skipped.
   Each fieldset: data-fix (advice shown on "no") and data-page (partner page slug for "How we help"). */
(() => {
  const form = $('#hcForm'); if (!form) return;
  const sets = $$('.hq', form), ring = $('#hcRing'), C = 326.7;
  const score = $('#hcScore'), grade = $('#hcGrade'), prog = $('#hcProgress'), fixes = $('#hcFixes'), list = $('#hcList');
  const base = form.dataset.base, css = getComputedStyle(document.documentElement);
  const color = n => css.getPropertyValue(n).trim();
  form.addEventListener('submit', ev => ev.preventDefault());
  function update(){
    let yes = 0, counted = 0, answered = 0; const misses = [];
    sets.forEach(fs => { const v = $('input:checked', fs)?.value; fs.classList.toggle('done', !!v);
      if (!v) return; answered++; if (v === 'na') return; counted++; if (v === 'yes') yes++; else misses.push(fs); });
    const pct = counted ? Math.round(yes / counted * 100) : 0;
    score.textContent = pct; ring.style.strokeDashoffset = C * (1 - pct / 100);
    ring.style.stroke = color(pct >= 80 ? '--ok' : pct >= 50 ? '--warn' : '--bad');
    prog.textContent = `${answered} of ${sets.length} answered`;
    grade.textContent = !answered ? 'Answer the questions to see your score' : answered < sets.length ? 'Keep going...' :
      pct >= 80 ? 'Strong foundation. A review can keep it that way.' : pct >= 50 ? 'Some gaps worth closing soon.' : 'At risk. These gaps are worth fixing now.';
    fixes.hidden = !misses.length;
    list.replaceChildren(...misses.slice(0, 3).map(fs => { const li = document.createElement('li'), a = document.createElement('a');
      a.href = fs.dataset.href || new URL(fs.dataset.page + '/', base).href; a.textContent = 'How we help'; li.append(fs.dataset.fix + ' ', a); return li; }));
  }
  form.addEventListener('change', update); update();
})();

/* Shortlist tool: ticking an area lists that service, its summary and a link. Nothing leaves the browser. */
(() => {
  const form = $('#pickForm'); if (!form) return;
  const boxes = $$('input', form), list = $('#pickList'), count = $('#pickCount'), empty = $('#pickEmpty');
  form.addEventListener('submit', ev => ev.preventDefault());
  function update(){
    const on = boxes.filter(b => b.checked);
    count.textContent = on.length ? `${on.length} of ${boxes.length} picked` : 'Nothing picked yet';
    empty.hidden = on.length > 0;
    list.replaceChildren(...on.map(b => { const li = document.createElement('li'), a = document.createElement('a');
      a.href = b.dataset.href; a.textContent = b.dataset.name; li.append(a, b.dataset.text ? ': ' + b.dataset.text : ''); return li; }));
  }
  form.addEventListener('change', update); update();
})();

/* Service-area map: tooltip plus list highlight (markup from tools/mapgen.py) */
(() => {
  const tip = $('#mapTip'); if (!tip) return;
  const listLinks = $$('.city-list a'), cities = $$('.city');
  const show = (c, on) => { const i = cities.indexOf(c); c.classList.toggle('on', on); listLinks[i]?.classList.toggle('on', on); if (on) tip.textContent = c.dataset.city + (c.classList.contains('hq') ? ' (headquarters)' : ''); };
  cities.forEach(c => { ['mouseenter','focus'].forEach(ev => c.addEventListener(ev, () => show(c, true))); ['mouseleave','blur'].forEach(ev => c.addEventListener(ev, () => show(c, false))); });
  listLinks.forEach((a, i) => { a.addEventListener('mouseenter', () => show(cities[i], true)); a.addEventListener('mouseleave', () => show(cities[i], false)); });
})();

/* Service cards: 3D tilt + spotlight */
(() => {
  if (!matchMedia('(hover:hover)').matches || reduce) return;
  document.querySelectorAll('.svc').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), px = (e.clientX-r.left)/r.width, py = (e.clientY-r.top)/r.height;
      el.style.setProperty('--mx', px*100+'%'); el.style.setProperty('--my', py*100+'%');
      el.style.transform = `perspective(800px) rotateY(${(px-.5)*10}deg) rotateX(${(.5-py)*10}deg) translateY(-4px)`;
    });
    el.addEventListener('pointerleave', () => el.style.transform = '');
  });
})();

/* Advantage wheel: each .adv-item carries data-big and data-cap for the center of the ring */
(() => {
  const items = [...document.querySelectorAll('.adv-item')]; if (!items.length) return;
  const big = document.getElementById('wheelBig'), cap = document.getElementById('wheelCap'), arc = document.getElementById('arc');
  let cur = 0, timer;
  function set(i){ cur=i; items.forEach((el,j)=>{ el.classList.toggle('on',i===j); el.setAttribute('aria-expanded', i===j); });
    if (big) big.textContent=items[i].dataset.big||''; if (cap) cap.textContent=items[i].dataset.cap||'';
    if (arc){ arc.style.transition='stroke-dashoffset 1s ease'; arc.style.strokeDashoffset = 1068*(1-(i+1)/items.length); } }
  items.forEach((el,i)=>el.addEventListener('click',()=>{ clearInterval(timer); set(i); }));
  set(0); if (!reduce) timer = setInterval(()=>set((cur+1)%items.length), 5000);
  const orbit = document.getElementById('orbit'); let a = 0;
  if (orbit) loopWhenVisible(orbit, () => { a = (a+.3)%360; orbit.setAttribute('transform',`rotate(${a} 200 200)`); });
})();

/* Testimonials: duplicate the row for a seamless loop (copies hidden from screen readers) */
(() => {
  const track = $('#track'); if (!track) return;
  [...track.children].forEach(n => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.append(c); });
})();

/* Reveal on scroll */
(() => {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.12});
  $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
})();

/* Count-up for <span data-count="N"> */
(() => {
  if (reduce) return;
  const run = el => { const end = +el.dataset.count, t0 = performance.now();
    (function f(t){ const k = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0); };
  const ob = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting){ run(x.target); ob.unobserve(x.target); } }), {threshold:.6});
  $$('[data-count]').forEach(el => ob.observe(el));
})();

/* Concept forms never submit: no action attribute (a mailto: action logs a Mixed Content warning on https),
   so say so instead of failing silently. A form with data-channel (leads switched on for a live site) posts its
   fields as JSON to that one HTTPS endpoint with fetch, which the build gate checks. */
{
  $$('form.form').forEach(form => form.addEventListener('submit', async ev => { ev.preventDefault();
    let m = $('[role="status"]', form); if (!m){ m = document.createElement('p'); m.setAttribute('role', 'status'); m.className = 'note full'; form.append(m); }
    const url = form.dataset.channel;
    if (!url){ m.textContent = form.dataset.previewMsg; return; }
    const btn = $('button[type="submit"]', form); if (btn) btn.disabled = true;
    m.textContent = form.dataset.sending;
    try {
      const body = Object.fromEntries(new FormData(form).entries()); body.page = location.pathname;
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error('send');
      form.reset(); m.textContent = form.dataset.thanks;
    } catch (e) { m.textContent = form.dataset.failed; if (btn) btn.disabled = false; }
  }));
}
