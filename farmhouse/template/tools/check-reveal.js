/* check-reveal.js: paste this whole file into the browser javascript tool (javascript_exec) on a freshly
   loaded page, BEFORE check-page.js (check-page forces every .reveal on, which would hide the problem).
   Run it at 1280x800 and after resize_window preset "mobile" (375px) plus a reload.
   check-page measures text after forcing reveals on. This one does not force anything: it scrolls the page
   one screen at a time like a visitor, waits, then lists every visible text element still under full
   opacity. That catches reveals that never fire, e.g. a .reveal block so tall that the 0.12 threshold of
   the observer is never met on a phone, or a reveal the site's script never observes.
   Idea from scroll-craft's verifier (github.com/nateherkai/scroll-craft, MIT).
   Returns JSON; "pass" must be true. */
(async () => {
  if (innerWidth < 300) return {pass: false, error: `viewport is ${innerWidth}x${innerHeight}: resize_window to 1280x800 (or preset mobile), reload, and run again.`};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* A hidden browser pane draws no frames, so reveals never fire and everything would look stuck. */
  const frames = await new Promise(r => { let n = 0; const f = () => { if (++n < 5) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); setTimeout(() => r(n), 1500); });
  if (frames < 5) return {pass: false, error: 'the page is not drawing frames (browser pane hidden). Show the pane (tabs_select), reload, and run again.'};
  const sel = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  document.documentElement.style.scrollBehavior = 'auto';
  const step = Math.round(innerHeight * .8);
  for (let y = 0; y < document.documentElement.scrollHeight; y += step){ scrollTo(0, y); await wait(150); }
  scrollTo(0, document.documentElement.scrollHeight); await wait(1500);  // let the last transitions (0.7s + delay) finish

  const out = {viewport: innerWidth + 'x' + innerHeight, checked: 0, stuck: []};
  for (const el of document.querySelectorAll('body *')){
    if (el.closest('title,script,style,noscript,template,desc,details:not([open]),[hidden]')) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
    out.checked++;
    let op = 1, holder = null;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement){ const o = +getComputedStyle(n).opacity; if (o < .99 && !holder) holder = n; op *= o; }
    if (op < .99 && out.stuck.length < 25) out.stuck.push({text: el.textContent.trim().slice(0, 50), sel: sel(el), opacity: +op.toFixed(2), heldBy: sel(holder), holderHeightPx: Math.round(holder.getBoundingClientRect().height)});
  }
  scrollTo(0, 0);
  out.pass = !out.stuck.length;
  return out;
})()
