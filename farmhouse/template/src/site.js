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

/* HERO: write this brand's signature interaction here, drawing into #heroCanvas (or an SVG).
   Use loopWhenVisible, cap the work per frame, and respect `reduce`. Delete the canvas if unused.
   Ideas per brand are in the playbook; do not reuse Farmhouse's node network. */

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

/* Tabs (role=tab / role=tabpanel, arrow keys move between tabs) */
(() => {
  const tabs = $$('[role=tab]'); if (!tabs.length) return;
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  function show(i){
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', i === j); t.tabIndex = i === j ? 0 : -1; panels[j].hidden = i !== j; panels[j].classList.remove('fade'); });
    panels[i].classList.remove('fade'); void panels[i].offsetWidth; panels[i].classList.add('fade');
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', e => { const k = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (k){ const n = (i + k + tabs.length) % tabs.length; show(n); tabs[n].focus(); } });
  });
  show(0);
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
      a.href = new URL(fs.dataset.page + '/', base).href; a.textContent = 'How we help'; li.append(fs.dataset.fix + ' ', a); return li; }));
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
   so say so instead of failing silently. */
{
  $$('form.form').forEach(form => form.addEventListener('submit', ev => { ev.preventDefault();
    let m = $('[role="status"]', form); if (!m){ m = document.createElement('p'); m.setAttribute('role', 'status'); m.className = 'note full'; form.append(m); }
    m.textContent = form.dataset.previewMsg; }));
}
