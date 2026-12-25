// Floor plans: the same rooms (hero, services, who we serve, the tool, getting started, why us, reviews, questions,
// call to action) arranged into a different house. A framework is the paint, a module is the furniture, a floor plan
// is where the walls go. Every plan is progressive: with no JavaScript, or with reduced motion where the plan depends
// on motion, the page falls back to the ordinary stacked Farmhouse layout, so content and gates never depend on it.
// Plans are applied as a body class (CSS that works on every page) plus home-page behavior added by site.js.

const ROOM_JS=`/* FLOORPLAN: shared room finder. A room is a home section with a heading and an id. */
const fpRooms = (max = 99) => $$('#main > section[id]').filter(s => s.querySelector('h2') && s.id !== 'contact-cta').slice(0, max);
const fpLabel = s => { const e = s.querySelector('.eyebrow'), t = (e && e.textContent.trim()) || s.querySelector('h2').textContent.trim(); return t.length > 26 ? t.slice(0, 24).trim() + '…' : t; };
const fpHome = !!document.querySelector('header#top');`;

export const FLOORPLANS={
  farmhouse:{label:'Farmhouse',about:'The classic: a top nav and rooms stacked one after another down the page.',css:'',js:''},

  beach:{label:'Beach House',about:'Open plan, sideways. On a desktop the home page moves left to right through full-screen chapters, with a chapter dock at the bottom.',
    css:`/* FLOORPLAN Beach House */
.fp-dock{display:none}
@media (min-width:1024px){
  html.fp-h,html.fp-h body{overflow:hidden;height:100%}
  html.fp-h .nav{background:var(--nav-bg);backdrop-filter:blur(14px);border-color:var(--line)}
  html.fp-h #main{position:fixed;inset:0;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior:contain}
  html.fp-h #main::-webkit-scrollbar{display:none}
  html.fp-h #main>*{flex:0 0 100vw;width:100vw;height:100svh;overflow-y:auto;scroll-snap-align:start;scroll-snap-stop:always;padding-top:calc(var(--nav-h,76px) + 24px);padding-bottom:96px;display:grid;align-content:safe center;position:relative;margin:0;scrollbar-width:thin}
  html.fp-h #main>.hero{padding-top:calc(var(--nav-h,76px) + 24px);min-height:0}
  html.fp-h #main>section:not(.hero)::before{content:attr(data-ch);position:absolute;right:4vw;bottom:72px;font:700 clamp(120px,18vw,260px)/1 var(--font-head,inherit);color:currentColor;opacity:.06;pointer-events:none}
  html.fp-h #main>footer{align-content:end}
  html.fp-h .fp-dock{display:flex;position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:60;align-items:center;gap:6px;padding:6px;border-radius:999px;background:var(--nav-bg);backdrop-filter:blur(14px);border:1px solid var(--line);box-shadow:0 10px 30px rgba(0,0,0,.12);max-width:calc(100vw - 32px)}
  .fp-dock button{font:600 14px/1 var(--font-body,inherit);color:var(--alt-text);background:transparent;border:0;border-radius:999px;padding:11px 14px;cursor:pointer;white-space:nowrap}
  .fp-dock button:hover{background:var(--alt-surface)}
  .fp-dock button[aria-current="true"]{background:var(--alt-btn);color:var(--alt-btn-ink)}
  .fp-dock .fp-arrow{font-size:18px;padding:9px 14px}
  .fp-dock .fp-chs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
}`,
    js:`/* FLOORPLAN Beach House: home chapters move sideways on a desktop. */
(() => {
  if (!fpHome || reduce || !matchMedia('(min-width:1024px)').matches) return;
  const main = $('#main'), hero = $('header#top'), foot = $('body > footer');
  main.prepend(hero); if (foot) main.append(foot);
  document.documentElement.classList.add('fp-h');
  const panels = [...main.children];
  let n = 0; panels.forEach(p => { if (p.matches('section')) p.dataset.ch = String(++n).padStart(2, '0'); });
  const dock = document.createElement('nav'); dock.className = 'fp-dock'; dock.setAttribute('aria-label', 'Chapters');
  const chs = document.createElement('div'); chs.className = 'fp-chs';
  const named = panels.map((p, i) => [p, i]).filter(([p]) => p === hero || (p.matches('section') && p.querySelector('h2')));
  const btn = (txt, label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (label) b.setAttribute('aria-label', label); if (cls) b.className = cls; b.addEventListener('click', fn); return b; };
  const go = i => { i = Math.max(0, Math.min(panels.length - 1, i)); main.scrollTo({left: i * main.clientWidth, behavior: 'smooth'}); };
  const cur = () => Math.round(main.scrollLeft / main.clientWidth);
  named.forEach(([p, i]) => chs.append(btn(p === hero ? 'Start' : fpLabel(p), null, () => go(i))));
  dock.append(btn('←', 'Previous chapter', () => go(cur() - 1), 'fp-arrow'), chs, btn('→', 'Next chapter', () => go(cur() + 1), 'fp-arrow'));
  document.body.append(dock);
  const mark = () => { const c = cur(); let a = 0; named.forEach(([, i], k) => { if (i <= c) a = k; }); [...chs.children].forEach((b, k) => b.setAttribute('aria-current', k === a)); chs.children[a].scrollIntoView({block: 'nearest', inline: 'nearest'}); };
  main.addEventListener('scroll', () => requestAnimationFrame(mark), {passive: true}); mark();
  // The wheel scrolls inside a tall chapter first, then turns the page.
  let lock = 0;
  main.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const p = panels[cur()], down = e.deltaY > 0;
    if (p && (down ? p.scrollTop + p.clientHeight < p.scrollHeight - 2 : p.scrollTop > 2)) return;
    e.preventDefault(); const now = Date.now(); if (now < lock) return; lock = now + 650; go(cur() + (down ? 1 : -1));
  }, {passive: false});
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    const k = {ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1}[e.key]; if (k){ e.preventDefault(); go(cur() + k); }
  });
  addEventListener('resize', () => main.scrollTo({left: cur() * main.clientWidth}));
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); const i = panels.findIndex(p => p === t || p.contains(t)); if (i > 0) main.scrollLeft = i * main.clientWidth; }
  main.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const t = document.getElementById(a.getAttribute('href').slice(1)); const i = panels.findIndex(p => p === t || (t && p.contains(t))); if (i >= 0){ e.preventDefault(); go(i); } });
})();`},

  city:{label:'City House',about:'A townhouse: the navigation is a tall rail down the left of every page, and each room splits into a pinned headline beside its content.',
    css:`/* FLOORPLAN City House */
@media (min-width:1024px){
  body.fp-city{padding-left:272px}
  .fp-city .nav,.fp-city .nav.scrolled{inset:0 auto 0 0;width:272px;height:100%;background:var(--nav-bg);border-bottom:0;border-right:1px solid var(--line);backdrop-filter:none;overflow-y:auto}
  .fp-city .nav .wrap{flex-direction:column;align-items:stretch;justify-content:flex-start;height:auto;min-height:100%;width:auto;padding:32px 26px;gap:28px}
  .fp-city .nav-links{flex-direction:column;align-items:flex-start;gap:4px;position:static}
  .fp-city .nav-links a{font-size:17px;padding:8px 0}
  .fp-city .nav-cta{flex-direction:column;align-items:stretch;margin-top:auto;gap:14px}
  .fp-city .nav-cta .btn{text-align:center;justify-content:center}
  .fp-city .fp-toc{list-style:none;margin:0;padding:18px 0 0;border-top:1px solid var(--line);display:grid;gap:2px}
  .fp-city .fp-toc::before{content:"On this page";display:block;font-size:13px;letter-spacing:.12em;text-transform:uppercase;opacity:.75;margin-bottom:8px}
  .fp-city .fp-toc a{display:block;font-size:15px;padding:6px 0 6px 14px;border-left:2px solid var(--line);color:inherit;text-decoration:none}
  .fp-city .fp-toc a[aria-current="true"]{border-left-color:var(--accent);color:var(--accent);font-weight:600}
  .fp-city .hero{min-height:88svh;padding-top:64px}
  .fp-city main>section{border-top:1px solid var(--line)}
  .fp-city .calc{grid-template-columns:1fr}
  .fp-city main>section>.wrap:has(>.reveal:first-child h2){display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);column-gap:56px;align-items:start}
  .fp-city main>section>.wrap:has(>.reveal:first-child h2)>*{grid-column:2;min-width:0}
  .fp-city main>section>.wrap:has(>.reveal:first-child h2)>:first-child{grid-column:1;grid-row:1 / span 12;position:sticky;top:48px}
  .fp-city main>section>.wrap:has(>.reveal:first-child h2)>:first-child h2{font-size:clamp(30px,2.8vw,44px)}
  .fp-city main>section>.wrap:has(>.reveal:first-child h2)>:nth-child(2){margin-top:0}
  .fp-city .grid,.fp-city [class*="grid-"]{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
}`,
    js:`/* FLOORPLAN City House: a scrollspy table of contents in the side rail. */
(() => {
  document.body.classList.add('fp-city');
  if (!fpHome || !matchMedia('(min-width:1024px)').matches) return;
  const rooms = fpRooms(10); if (rooms.length < 3) return;
  const ul = document.createElement('ul'); ul.className = 'fp-toc';
  const links = rooms.map(s => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + s.id; a.textContent = fpLabel(s); li.append(a); ul.append(li); return a; });
  $('#navLinks').after(ul);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach((a, i) => a.setAttribute('aria-current', rooms[i] === e.target)); }), {rootMargin: '-45% 0px -50% 0px'});
  rooms.forEach(s => io.observe(s));
})();`},

  loft:{label:'Loft',about:'A dashboard: under a short hero, the home page opens on a lobby of tiles, one per room, and each room opens like a door.',
    css:`/* FLOORPLAN Loft */
.fp-loft-on .hero{min-height:0;padding-bottom:48px}
.fp-lobby{padding:8px 0 72px}
.fp-lobby .wrap{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(170px,auto);gap:16px}
.fp-tile{display:flex;flex-direction:column;justify-content:space-between;gap:16px;padding:24px;border:1px solid var(--line);border-radius:var(--r-card,20px);background:var(--surface);color:var(--text);text-decoration:none;transition:transform .25s,box-shadow .25s;min-width:0}
.fp-tile:hover,.fp-tile:focus-visible{transform:translateY(-4px);box-shadow:0 16px 40px rgba(0,0,0,.1)}
.fp-tile .eyebrow{margin:0}
.fp-tile .fp-t{font:600 clamp(20px,1.7vw,26px)/1.2 var(--font-head,inherit);display:block;margin-top:8px}
.fp-tile p{margin:0;font-size:15px;color:var(--muted)}
.fp-tile.fp-big p{color:var(--alt-muted)}
.fp-tile.fp-big .fp-t{font-size:clamp(28px,2.6vw,40px)}
.fp-tile.fp-big .eyebrow{color:var(--alt-accent)}
.fp-tile ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.fp-tile li{font-size:14px;padding:5px 10px;border-radius:999px;border:1px solid var(--line)}
.fp-tile .fp-go{font-size:14px;font-weight:600;color:var(--link)}
.fp-tile.fp-big{grid-column:span 2;grid-row:span 2;background:var(--alt-bg);color:var(--alt-text);border-color:transparent}
.fp-tile.fp-big .fp-go{color:var(--alt-link)}
.fp-tile.fp-big li{border-color:currentColor}
.fp-room-bar{display:flex;align-items:center;justify-content:space-between;gap:16px;width:min(var(--max,1180px),100% - 32px);margin:0 auto;padding:26px 0;background:none;border:0;border-bottom:1px solid var(--line);color:inherit;font:inherit;text-align:left;cursor:pointer}
.fp-room-bar span{display:block}
.fp-room-bar b{font:600 clamp(22px,2.2vw,32px)/1.2 var(--font-head,inherit)}
.fp-room-bar i{font-style:normal;flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:22px;transition:transform .3s}
.fp-room-bar[aria-expanded="true"] i{transform:rotate(45deg)}
.fp-room{padding-top:0!important;padding-bottom:0!important}
.fp-room>.wrap{padding:40px 0 72px}
.fp-room>.wrap[hidden]{display:none}
@media (max-width:860px){.fp-lobby .wrap{grid-template-columns:1fr 1fr}.fp-tile.fp-big{grid-column:span 2;grid-row:auto}}
@media (max-width:520px){.fp-lobby .wrap{grid-template-columns:1fr}.fp-tile.fp-big{grid-column:auto}}`,
    js:`/* FLOORPLAN Loft: a lobby of tiles, and rooms that open like doors. */
(() => {
  if (!fpHome) return;
  const rooms = fpRooms(8); if (rooms.length < 3) return;
  document.body.classList.add('fp-loft-on');
  const lobby = document.createElement('section'); lobby.className = 'fp-lobby'; lobby.setAttribute('aria-label', 'Rooms');
  const wrap = document.createElement('div'); wrap.className = 'wrap'; lobby.append(wrap);
  const open = (s, yes) => { const b = s.querySelector(':scope > .fp-room-bar'), w = s.querySelector(':scope > .wrap'); if (!b || !w) return; b.setAttribute('aria-expanded', yes); w.hidden = !yes; if (yes) w.querySelectorAll('.reveal').forEach(r => r.classList.add('in')); };
  rooms.forEach((s, i) => {
    const h2 = s.querySelector('h2'), w = s.querySelector(':scope > .wrap'); if (!w) return;
    const peek = [...s.querySelectorAll('h3')].slice(0, 5).map(h => h.textContent.trim()).filter(t => t.length < 40 && !/\\d/.test(t));
    const t = document.createElement('a'); t.className = 'fp-tile'; t.href = '#' + s.id;
    t.innerHTML = '<div><span class="eyebrow"></span><span class="fp-t"></span></div>' + (peek.length ? '<ul></ul>' : '<p></p>') + '<span class="fp-go">Open the room →</span>';
    t.querySelector('.eyebrow').textContent = String(i + 1).padStart(2, '0') + ' ' + fpLabel(s);
    t.querySelector('.fp-t').textContent = h2.textContent.trim();
    if (!peek.length){ const l = s.querySelector('.lead, p'); t.querySelector('p').textContent = l ? (l.textContent.trim().length > 140 ? l.textContent.trim().slice(0, 136).replace(/\\s\\S*$/, '') + '…' : l.textContent.trim()) : ''; }
    peek.forEach(p => { const li = document.createElement('li'); li.textContent = p; t.querySelector('ul').append(li); });
    t.addEventListener('click', e => { e.preventDefault(); open(s, true); s.scrollIntoView({behavior: reduce ? 'auto' : 'smooth'}); history.replaceState(null, '', '#' + s.id); });
    wrap.append(t);
    const bar = document.createElement('button'); bar.type = 'button'; bar.className = 'fp-room-bar'; w.id = w.id || 'room-' + s.id; bar.setAttribute('aria-controls', w.id);
    bar.innerHTML = '<span><span class="eyebrow"></span><b></b></span><i aria-hidden="true">+</i>';
    bar.querySelector('.eyebrow').textContent = fpLabel(s); bar.querySelector('b').textContent = h2.textContent.trim();
    bar.addEventListener('click', () => open(s, bar.getAttribute('aria-expanded') !== 'true'));
    s.classList.add('fp-room'); s.prepend(bar); open(s, false);
  });
  const tiles = [...wrap.children], big = tiles.reduce((b, t) => (t.querySelectorAll('li').length > b.querySelectorAll('li').length ? t : b), tiles[0]); big.classList.add('fp-big');
  $('header#top').after(lobby);
  const fromHash = () => { const t = location.hash && document.getElementById(location.hash.slice(1)); const s = t && rooms.find(r => r === t || r.contains(t)); if (s) open(s, true); };
  addEventListener('hashchange', fromHash); fromHash();
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]:not(.fp-tile)'); if (!a) return; const t = document.getElementById(a.getAttribute('href').slice(1)); const s = t && rooms.find(r => r === t || r.contains(t)); if (s) open(s, true); });
})();`},

  lighthouse:{label:'Lighthouse',about:'One turning room: a big dial beside a stage. Turn the dial (drag, scroll, arrow keys or tap a label) and the stage shows that room.',
    css:`/* FLOORPLAN Lighthouse */
.fp-stage{padding:72px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.fp-stage>.wrap{display:grid;grid-template-columns:minmax(300px,5fr) minmax(0,7fr);gap:56px;align-items:start}
.fp-dialbox{position:sticky;top:calc(var(--nav-h,76px) + 24px);text-align:center}
.fp-dialbox .eyebrow{display:block;margin-bottom:14px}
.fp-dial{position:relative;width:min(100%,420px);aspect-ratio:1;margin:0 auto;border-radius:50%;touch-action:none;cursor:grab;outline:none}
.fp-dial:active{cursor:grabbing}
.fp-dial:focus-visible .fp-knob{box-shadow:0 0 0 4px var(--bg),0 0 0 7px var(--accent)}
.fp-ring{position:absolute;inset:0;border-radius:50%;border:1px solid var(--line);background:radial-gradient(circle,var(--surface) 0 58%,transparent 58.5%)}
.fp-knob{position:absolute;inset:27%;border-radius:50%;background:var(--alt-bg);color:var(--alt-text);display:grid;place-items:center;transition:transform .5s cubic-bezier(.3,1.4,.5,1),box-shadow .2s;box-shadow:0 20px 40px rgba(0,0,0,.18)}
.fp-knob::before{content:"";position:absolute;top:8%;left:50%;width:6px;height:18%;margin-left:-3px;border-radius:3px;background:var(--alt-accent)}
.fp-knob span{font:700 clamp(28px,3vw,44px)/1 var(--font-head,inherit)}
.fp-tick{position:absolute;left:50%;top:50%;width:0;height:0}
.fp-tick button{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font:600 13px/1.2 var(--font-body,inherit);color:var(--muted);background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:7px 11px;cursor:pointer;max-width:190px;overflow:hidden;text-overflow:ellipsis}
.fp-tick button[aria-current="true"]{color:var(--btn-ink);background:var(--btn);border-color:transparent}
.fp-hint{font-size:14px;color:var(--muted);margin-top:18px}
.fp-stage .fp-scene{padding:0!important;background:none!important;border:0!important;animation:swin .45s ease}
.fp-stage .fp-scene[hidden]{display:none}
.fp-stage .fp-scene>.wrap{width:100%}
.fp-stage .fp-scene .reveal{opacity:1;transform:none}
.fp-stage .calc{grid-template-columns:1fr}
.fp-knob span{transition:transform .5s cubic-bezier(.3,1.4,.5,1)}
@media (max-width:960px){.fp-stage>.wrap{grid-template-columns:1fr}.fp-dialbox{position:static}.fp-dial{width:min(100%,320px)}.fp-tick button{font-size:13px;padding:6px 9px;max-width:110px}}`,
    js:`/* FLOORPLAN Lighthouse: a dial that turns the stage from room to room. */
(() => {
  if (!fpHome) return;
  const rooms = fpRooms(8); if (rooms.length < 3) return;
  const N = rooms.length, step = 360 / N;
  const stage = document.createElement('section'); stage.className = 'fp-stage'; stage.setAttribute('aria-label', 'Rooms');
  stage.innerHTML = '<div class="wrap"><div class="fp-dialbox"><span class="eyebrow">Turn the dial</span><div class="fp-dial" role="slider" tabindex="0" aria-label="Choose a room" aria-valuemin="1"><div class="fp-ring"></div><div class="fp-knob"><span></span></div></div><p class="fp-hint">Drag, scroll or use the arrow keys.</p></div><div class="fp-scenes"></div></div>';
  rooms[0].before(stage);
  const dial = stage.querySelector('.fp-dial'), knob = stage.querySelector('.fp-knob'), num = knob.querySelector('span'), scenes = stage.querySelector('.fp-scenes');
  dial.setAttribute('aria-valuemax', N);
  const ticks = rooms.map((s, i) => {
    s.classList.add('fp-scene'); scenes.append(s);
    const a = (i * step - 90) * Math.PI / 180, r = 47;
    const t = document.createElement('div'); t.className = 'fp-tick'; t.style.left = (50 + r * Math.cos(a)) + '%'; t.style.top = (50 + r * Math.sin(a)) + '%';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = fpLabel(s); b.addEventListener('click', () => set(i, true)); t.append(b); dial.append(t); return b;
  });
  let at = 0, turns = 0;
  function set(i, user){
    i = ((i % N) + N) % N; const prev = at;
    let d = i - prev; if (d > N / 2) d -= N; if (d < -N / 2) d += N; turns += d; at = i;
    knob.style.transform = 'rotate(' + turns * step + 'deg)'; num.style.transform = 'rotate(' + (-turns * step) + 'deg)'; num.textContent = String(i + 1).padStart(2, '0');
    rooms.forEach((s, k) => s.hidden = k !== i); ticks.forEach((b, k) => b.setAttribute('aria-current', k === i));
    dial.setAttribute('aria-valuenow', i + 1); dial.setAttribute('aria-valuetext', ticks[i].textContent);
    if (user && innerWidth < 960) scenes.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'});
  }
  dial.addEventListener('keydown', e => { const k = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key]; if (k){ e.preventDefault(); set(at + k); } if (e.key === 'Home'){ e.preventDefault(); set(0); } if (e.key === 'End'){ e.preventDefault(); set(N - 1); } });
  let lock = 0; dial.addEventListener('wheel', e => { e.preventDefault(); const now = Date.now(); if (now < lock) return; lock = now + 280; set(at + (e.deltaY > 0 ? 1 : -1)); }, {passive: false});
  let drag = null;
  const angle = e => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI + 90; };
  dial.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = angle(e); dial.setPointerCapture(e.pointerId); });
  dial.addEventListener('pointermove', e => { if (drag === null) return; const a = angle(e); let d = a - drag; if (d > 180) d -= 360; if (d < -180) d += 360; if (Math.abs(d) >= step * .6){ set(at + Math.sign(d)); drag = a; } });
  ['pointerup', 'pointercancel'].forEach(t => dial.addEventListener(t, () => drag = null));
  const fromHash = () => { const t = location.hash && document.getElementById(location.hash.slice(1)); const i = t ? rooms.findIndex(r => r === t || r.contains(t)) : -1; if (i >= 0) set(i); };
  addEventListener('hashchange', fromHash); set(0); fromHash();
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const t = document.getElementById(a.getAttribute('href').slice(1)); const i = t ? rooms.findIndex(r => r === t || r.contains(t)) : -1; if (i >= 0){ e.preventDefault(); set(i); stage.scrollIntoView({behavior: reduce ? 'auto' : 'smooth'}); } });
})();`}
};

// Calculator controls: the same three inputs, turned differently. The range input stays in the page for keyboards
// and screen readers; the new control drives it and fires the same input event the calculator already listens to.
export const CONTROLS={
  slider:{label:'Slider',css:'',js:''},
  knob:{label:'Knobs',css:`/* CONTROL knobs */
.ctl-on .field{display:grid;grid-template-columns:112px 1fr;column-gap:20px;align-items:center}
.ctl-on .field>.lbl{grid-column:2;grid-row:1}
.ctl-on .field>small{grid-column:2}
.ctl-knob{grid-column:1;grid-row:1 / span 3;position:relative;width:112px;height:112px;touch-action:none;cursor:grab;border-radius:50%}
.ctl-knob:focus-within{box-shadow:0 0 0 3px var(--surface),0 0 0 6px var(--accent)}
.ctl-knob svg{width:100%;height:100%;transform:rotate(135deg)}
.ctl-knob circle{fill:none;stroke-width:9;stroke-linecap:round}
.ctl-knob .trk{stroke:var(--line)}
.ctl-knob .val{stroke:var(--accent);transition:stroke-dasharray .15s}
.ctl-knob .cap{position:absolute;inset:22px;border-radius:50%;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line),0 6px 14px rgba(0,0,0,.08);transition:transform .15s}
.ctl-knob .cap::before{content:"";position:absolute;left:50%;top:7px;width:4px;height:14px;margin-left:-2px;border-radius:2px;background:var(--text)}`,
    js:'knob'},
  stepper:{label:'Steppers',css:`/* CONTROL steppers */
.ctl-step{display:flex;align-items:center;gap:12px;margin:10px 0 8px}
.ctl-step button{width:52px;height:52px;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--text);font:600 24px/1 var(--font-body,inherit);cursor:pointer}
.ctl-step button:hover{border-color:var(--accent)}
.ctl-step .ctl-bar{flex:1;height:10px;border-radius:5px;background:var(--line);overflow:hidden}
.ctl-step .ctl-bar i{display:block;height:100%;background:var(--accent);transition:width .2s}`,
    js:'stepper'},
  chips:{label:'Preset chips',css:`/* CONTROL chips */
.ctl-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 8px}
.ctl-chips button{font:600 15px/1 var(--font-body,inherit);padding:12px 16px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--text);cursor:pointer}
.ctl-chips button[aria-pressed="true"]{background:var(--btn);color:var(--btn-ink);border-color:transparent}`,
    js:'chips'}
};
const CONTROL_BASE_CSS=`.ctl-on .field input[type=range].ctl-hide{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}`;
const controlJs=kind=>`/* CONTROL ${kind}: drives the calculator's range inputs. */
(() => {
  const kind = '${kind}', ins = $$('.calc input[type=range]'); if (!ins.length) return;
  $('.calc').classList.add('ctl-on');
  const put = (r, v) => { v = Math.max(+r.min, Math.min(+r.max, Math.round(v))); if (v != r.value){ r.value = v; r.dispatchEvent(new Event('input', {bubbles: true})); } };
  const frac = r => (r.value - r.min) / (r.max - r.min);
  const nice = r => { const s = (r.max - r.min) / 30; return s <= 1 ? 1 : s <= 2.5 ? 2 : s <= 5 ? 5 : 10; };
  ins.forEach(r => {
    const name = (r.labels && r.labels[0] ? r.labels[0].childNodes[0].textContent : 'value').trim();
    r.classList.add('ctl-hide');
    if (kind === 'knob'){
      const k = document.createElement('div'); k.className = 'ctl-knob'; k.setAttribute('aria-hidden', 'true');
      const C = 2 * Math.PI * 44, A = C * .75;
      k.innerHTML = '<svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44" stroke-dasharray="' + A + ' ' + C + '"/><circle class="val" cx="50" cy="50" r="44"/></svg><div class="cap"></div>';
      const val = k.querySelector('.val'), cap = k.querySelector('.cap');
      const draw = () => { const f = frac(r); val.setAttribute('stroke-dasharray', (A * f) + ' ' + C); cap.style.transform = 'rotate(' + (-135 + 270 * f) + 'deg)'; };
      let on = false;
      const at = e => { const b = k.getBoundingClientRect(); let a = Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI + 90; if (a > 180) a -= 360; a = Math.max(-135, Math.min(135, a)); put(r, +r.min + (a + 135) / 270 * (r.max - r.min)); };
      k.addEventListener('pointerdown', e => { on = true; k.setPointerCapture(e.pointerId); at(e); r.focus({preventScroll: true}); });
      k.addEventListener('pointermove', e => { if (on) at(e); });
      ['pointerup', 'pointercancel'].forEach(t => k.addEventListener(t, () => on = false));
      k.addEventListener('wheel', e => { e.preventDefault(); put(r, +r.value + (e.deltaY < 0 ? 1 : -1) * nice(r)); }, {passive: false});
      r.addEventListener('input', draw); r.after(k); k.append(r); draw();
    } else if (kind === 'stepper'){
      const s = document.createElement('div'); s.className = 'ctl-step';
      s.innerHTML = '<button type="button">−</button><div class="ctl-bar" aria-hidden="true"><i></i></div><button type="button">+</button>';
      const [minus, plus] = s.querySelectorAll('button'), bar = s.querySelector('i');
      minus.setAttribute('aria-label', 'Less: ' + name); plus.setAttribute('aria-label', 'More: ' + name);
      let hold;
      const press = (b, d) => { const go = () => put(r, +r.value + d * nice(r)); b.addEventListener('pointerdown', () => { go(); hold = setInterval(go, 140); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => clearInterval(hold))); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } }); };
      press(minus, -1); press(plus, 1);
      const draw = () => bar.style.width = (frac(r) * 100) + '%'; r.addEventListener('input', draw); r.after(s); draw();
    } else {
      const lo = +r.min, hi = +r.max, d = +r.value, n = nice(r), round = v => Math.round(v / n) * n || n;
      const vals = [...new Set([round(lo + (hi - lo) * .05), round((lo + d) / 2), d, round((d + hi) / 2), round(hi * .9)])].filter(v => v >= lo && v <= hi).sort((a, b) => a - b);
      const c = document.createElement('div'); c.className = 'ctl-chips'; c.setAttribute('role', 'group'); c.setAttribute('aria-label', name);
      const bs = vals.map(v => { const b = document.createElement('button'); b.type = 'button'; b.textContent = (r.dataset.prefix || '') + v; b.addEventListener('click', () => put(r, v)); c.append(b); return b; });
      const draw = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', vals[i] == r.value)); r.addEventListener('input', draw); r.after(c); draw();
    }
  });
})();`;

export const FLOORPLAN_IDS=Object.keys(FLOORPLANS),CONTROL_IDS=Object.keys(CONTROLS);
// The nth site's floor plan and calculator control. Neighbouring sites never share a floor plan.
export const dealFloorplan=n=>FLOORPLAN_IDS[((n%FLOORPLAN_IDS.length)+FLOORPLAN_IDS.length)%FLOORPLAN_IDS.length];
export const dealControl=n=>CONTROL_IDS[(n+Math.floor(n/CONTROL_IDS.length))%CONTROL_IDS.length];
export const nextFloorplan=id=>FLOORPLAN_IDS[(FLOORPLAN_IDS.indexOf(id)+1)%FLOORPLAN_IDS.length];
export const nextControl=id=>CONTROL_IDS[(CONTROL_IDS.indexOf(id)+1)%CONTROL_IDS.length];

// CSS and JS to add to brand.css and site.js, or null when the site keeps plain Farmhouse with sliders.
export function floorplanAssets(design={}){
  const fp=FLOORPLANS[design.floorplan]&&design.floorplan!=='farmhouse'?FLOORPLANS[design.floorplan]:null;
  const ctl=CONTROLS[design.control]&&design.control!=='slider'?design.control:null;
  if(!fp&&!ctl)return null;
  return {
    css:['/* FLOORPLAN: '+(fp?fp.label:'Farmhouse')+(ctl?', '+CONTROLS[ctl].label:'')+' */',fp?.css,ctl?CONTROL_BASE_CSS:'',ctl?CONTROLS[ctl].css:''].filter(Boolean).join('\n'),
    js:[fp?ROOM_JS:'',fp?.js,ctl?controlJs(ctl):''].filter(Boolean).join('\n')
  };
}
