/* check-page.js: paste this whole file into the browser javascript tool (javascript_exec) on the
   page under test. Run it at desktop width AND after resize_window preset "mobile" (375px) plus a reload.
   It opens every FAQ and tab panel, forces scroll reveals on, then measures every visible text element:
   - contrast 4.5:1 against the real composited background. Text over a photo or canvas is measured
     against the scrim actually under it (gradient direction and text position are worked out), with
     the photo assumed to be pure white AND pure black, so a pass holds whatever the image shows;
   - SVG text (map labels) against the shape behind it;
   - rendered size 13px+, uppercase or letter-spaced labels 600+ weight under 16px, no opacity on text;
   - horizontal overflow.
   Returns JSON; "pass" must be true. Canvas drawings are treated as transparent: keep them faint near text. */
(() => {
  if (innerWidth < 300) return {pass: false, error: `viewport is ${innerWidth}x${innerHeight}: the browser pane is hidden or tiny. Call resize_window with width 1280, height 800 (or preset mobile), reload, and run again.`};
  const restore = [];
  scrollTo(0, 0);
  document.documentElement.style.scrollBehavior = 'auto';
  document.querySelectorAll('.reveal').forEach(e => { e.style.transition = 'none'; e.classList.add('in'); });
  /* A hidden pane freezes CSS animations at frame 0 (opacity 0); jump finite ones to their end state. */
  document.getAnimations().forEach(a => { try { if (a.effect.getComputedTiming().endTime !== Infinity) a.finish(); } catch (e) {} });
  document.querySelectorAll('details:not([open])').forEach(d => { d.open = true; restore.push(() => d.open = false); });
  document.querySelectorAll('[role=tabpanel][hidden]').forEach(p => { p.hidden = false; restore.push(() => p.hidden = true); });

  const parse = c => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1); };
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2); };
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const sel = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const MEDIA = 'img,canvas,video,picture';
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const WHITE = [255, 255, 255, 1], BLACK = [0, 0, 0, 1], W = innerWidth;
  const stack = (layers, base) => layers.reduceRight((acc, l) => over(l, acc), base);
  const splitTop = s => { const o = []; let d = 0, cur = ''; for (const ch of s){ if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d){ o.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) o.push(cur.trim()); return o; };

  /* Colours one gradient layer can show under the text box (linear gradients: only the part under the text). */
  function layerColors(layer, hr, r){
    const m = layer.match(/^linear-gradient\((.*)\)$/s);
    if (!m) return (layer.match(/rgba?\([^)]+\)/g) || []).map(parse);
    const parts = splitTop(m[1]); let dir = 'down';
    if (!/^rgb/.test(parts[0])){ const d = parts.shift(); dir = /^(180deg|to bottom)$/.test(d) ? 'down' : /^(0deg|to top)$/.test(d) ? 'up' : /^(90deg|to right)$/.test(d) ? 'right' : /^(270deg|to left)$/.test(d) ? 'left' : 'other'; }
    const stops = parts.map(p => { const c = p.match(/rgba?\([^)]+\)/), pos = p.match(/([\d.]+)%\s*$/); return c ? {c: parse(c[0]), p: pos ? +pos[1] / 100 : null} : null; }).filter(Boolean);
    stops.forEach((s, i) => { if (s.p === null) s.p = stops.length === 1 ? 0 : i / (stops.length - 1); });
    if (!stops.length) return [];
    if (dir === 'other') return stops.map(s => s.c);
    const v = dir === 'down' || dir === 'up', a = v ? (r.top - hr.top) / hr.height : (r.left - hr.left) / hr.width, b = v ? (r.bottom - hr.top) / hr.height : (r.right - hr.left) / hr.width;
    const [t0, t1] = (dir === 'up' || dir === 'left' ? [1 - b, 1 - a] : [a, b]).map(t => Math.min(1, Math.max(0, t)));
    const at = t => { if (t <= stops[0].p) return stops[0].c; for (let i = 1; i < stops.length; i++) if (t <= stops[i].p){ const x = stops[i - 1], y = stops[i], k = (t - x.p) / ((y.p - x.p) || 1); return x.c.map((q, j) => q + (y.c[j] - q) * k); } return stops[stops.length - 1].c; };
    return [at(t0), at(t1), ...stops.filter(s => s.p > t0 && s.p < t1).map(s => s.c)];
  }
  /* Worst contrast of fg over the scrims, with the photo or canvas pixel pure white or pure black. */
  function worstOverMedia(fg, scrims, r){
    let worst = 99;
    for (const px of [WHITE, BLACK]){
      let bg = px;
      for (const s of [...scrims].reverse()){
        const hr = s.box || s.host.getBoundingClientRect();
        if (s.color && s.color[3] > 0) bg = over(s.color, bg);
        for (const L of splitTop(s.img === 'none' ? '' : s.img).reverse()){
          const cands = layerColors(L, hr, r); if (!cands.length) continue;
          bg = over(cands.reduce((x, y) => y[3] < x[3] ? y : x), bg);
        }
      }
      worst = Math.min(worst, ratio(over(fg, bg), bg));
    }
    return worst;
  }

  /* Where an absolutely positioned ::before/::after actually sits, in viewport pixels. */
  function pseudoBox(host, p){
    const hr = host.getBoundingClientRect(), hs = getComputedStyle(host);
    const bl = parseFloat(hs.borderLeftWidth), bt = parseFloat(hs.borderTopWidth);
    const iw = hr.width - bl - parseFloat(hs.borderRightWidth), ih = hr.height - bt - parseFloat(hs.borderBottomWidth);
    const w = parseFloat(p.width), h = parseFloat(p.height); if (!(w > 0 && h > 0)) return null;
    const x = p.left !== 'auto' ? parseFloat(p.left) : p.right !== 'auto' ? iw - parseFloat(p.right) - w : 0;
    const y = p.top !== 'auto' ? parseFloat(p.top) : p.bottom !== 'auto' ? ih - parseFloat(p.bottom) - h : 0;
    const left = hr.left + bl + x, top = hr.top + bt + y;
    return {left, top, right: left + w, bottom: top + h, width: w, height: h};
  }

  /* Background under the text: {bgs:[...]} for solid or gradient surfaces, {media, scrims} over a photo or canvas. */
  function background(start, rect){
    const layers = [], scrims = []; let fixed = null, media = null;
    for (let n = start; n && n.nodeType === 1; ){
      const cs = getComputedStyle(n);
      for (const ps of ['::before', '::after']){
        const p = getComputedStyle(n, ps);
        if (p.content === 'none' || p.content === 'normal' || (p.position !== 'absolute' && p.position !== 'fixed')) continue;
        if (p.backgroundImage === 'none' && !((parse(p.backgroundColor) || [0, 0, 0, 0])[3] > 0)) continue;
        const box = pseudoBox(n, p); if (!box || !hit(box, rect)) continue;  // e.g. a 0px hover underline is not a background
        scrims.push({host: n, box, img: p.backgroundImage, color: parse(p.backgroundColor)});
      }
      if (!media){
        if (n.matches(MEDIA)) media = n;
        else for (const m of n.children){
          if (!m.matches(MEDIA) || m.contains(start)) continue;
          const ms = getComputedStyle(m);
          if (ms.display === 'none' || ms.visibility === 'hidden' || (ms.position !== 'absolute' && ms.position !== 'fixed')) continue;
          if (hit(m.getBoundingClientRect(), rect)) { media = m; break; }
        }
        if (!media && cs.backgroundImage.includes('url(')) { media = n; scrims.push({host: n, img: cs.backgroundImage, color: null}); }
      }
      if (media && n !== media && n.contains(media)) return {media: sel(media), scrims};
      if (media) { n = n.parentElement; continue; }
      const bi = cs.backgroundImage;
      if (bi !== 'none'){
        const base = n.parentElement ? background(n.parentElement, rect) : {bgs: [WHITE]};
        const own = parse(cs.backgroundColor), hr = n.getBoundingClientRect();
        if (base.media) return {media: base.media, scrims: scrims.concat([{host: n, img: bi, color: own}], base.scrims)};
        const unders = base.bgs.map(u => own && own[3] > 0 ? over(own, u) : u);
        const cands = splitTop(bi).flatMap(L => layerColors(L, hr, rect));
        return {bgs: unders.flatMap(u => (cands.length ? cands : [[0, 0, 0, 0]]).map(st => stack(layers, over(st, u))))};
      }
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0){ layers.push(c); scrims.push({host: n, img: 'none', color: c}); if (c[3] >= 1) return {bgs: [stack(layers, WHITE)]}; }
      if (!fixed && (cs.position === 'fixed' || cs.position === 'sticky')) fixed = n;
      if (fixed === n){
        /* A fixed or sticky box without its own solid background shows whatever scrolls under it. */
        const x = Math.min(W - 1, Math.max(0, rect.left + 4)), y = Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
        const under = document.elementsFromPoint(x, y).find(u => !fixed.contains(u));
        if (!under) break;
        const b = background(under, rect);
        if (b.media) return {media: b.media, scrims: scrims.concat(b.scrims)};
        return {bgs: b.bgs.map(bg => stack(layers, bg))};
      }
      n = n.parentElement;
    }
    return media ? {media: sel(media), scrims} : {bgs: [stack(layers, WHITE)]};
  }

  const out = {viewport: W + 'x' + innerHeight, overflowPx: document.documentElement.scrollWidth - W, overflowers: [], checked: 0, overMediaChecked: 0, minFontPx: 99,
    fail: {contrast: [], small: [], labels: [], opacity: []}, unmeasured: []};
  const push = (list, item) => { if (list.length < 25) list.push(item); };
  const svgTexts = [];

  for (const el of document.querySelectorAll('body *')){
    if (el.closest('title,script,style,noscript,template,desc')) continue;
    const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
    if (!own || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const rect = el.getBoundingClientRect(); if (rect.width < 1 || rect.height < 1) continue;
    out.checked++;
    const text = own.slice(0, 50), isSvg = el instanceof SVGElement;
    let size = parseFloat(cs.fontSize);
    if (isSvg && el.getScreenCTM) size = +(size * Math.abs(el.getScreenCTM().a)).toFixed(1);
    out.minFontPx = Math.min(out.minFontPx, size);
    if (size < 13) push(out.fail.small, {text, sel: sel(el), px: size});
    const upper = cs.textTransform === 'uppercase' || parseFloat(cs.letterSpacing) > .5;
    if (upper && size < 16 && +cs.fontWeight < 600) push(out.fail.labels, {text, sel: sel(el), px: size, weight: cs.fontWeight});
    let op = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    if (op < .99) push(out.fail.opacity, {text, sel: sel(el), opacity: +op.toFixed(2)});
    const fg = parse(isSvg ? cs.fill : cs.color);
    if (!fg) { push(out.unmeasured, {text, sel: sel(el), why: 'unparsed colour ' + (isSvg ? cs.fill : cs.color)}); continue; }
    if (isSvg) { svgTexts.push({el, text, fg}); continue; }
    const b = background(el, rect);
    if (b.media){
      out.overMediaChecked++;
      const r = worstOverMedia(fg, b.scrims, rect);
      if (r < 4.5) push(out.fail.contrast, {text, sel: sel(el), fg: hex(fg), over: b.media, scrims: b.scrims.map(s => sel(s.host)), worstCase: r});
      continue;
    }
    const r = Math.min(...b.bgs.map(bg => ratio(over(fg, bg), bg)));
    if (r < 4.5) push(out.fail.contrast, {text, sel: sel(el), fg: hex(fg), bg: b.bgs.map(hex).join(' / '), ratio: r});
  }

  /* SVG text (map labels): measure against the shape under the middle of the label. */
  for (const {el, text, fg} of svgTexts){
    el.scrollIntoView({block: 'center'});
    const r = el.getBoundingClientRect(), svg = el.ownerSVGElement;
    const under = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).filter(u => u !== el && !el.contains(u) && !u.closest('.nav,#cookie-notice'));
    const shape = under.find(u => u instanceof SVGGeometryElement && svg && svg.contains(u));
    const base = background(svg || el.parentElement, r);
    if (base.media) { push(out.unmeasured, {text, sel: sel(el), why: 'SVG over ' + base.media}); continue; }
    let bg = base.bgs[0];
    if (shape){ const s = getComputedStyle(shape), f = parse(s.fill); if (f) bg = over([f[0], f[1], f[2], f[3] * +s.fillOpacity * +s.opacity], bg); }
    const ra = ratio(over(fg, bg), bg);
    if (ra < 4.5) push(out.fail.contrast, {text, sel: sel(el), fg: hex(fg), bg: hex(bg), ratio: ra, svg: true});
  }
  scrollTo(0, 0);

  if (out.overflowPx > 0) for (const el of document.querySelectorAll('body *')){
    const r = el.getBoundingClientRect(); if (r.right <= W + 1 || !r.width) continue;
    let clipped = false;
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') { clipped = true; break; }
    if (!clipped) push(out.overflowers, sel(el) + ' right=' + Math.round(r.right));
  }
  restore.forEach(f => f());
  out.pass = out.overflowPx <= 0 && !Object.values(out.fail).some(l => l.length) && !out.unmeasured.length;
  return out;
})()
