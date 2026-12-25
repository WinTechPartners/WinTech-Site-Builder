// Every redesign is a one-page demo. This module makes that honest: relative
// links are pointed back at the client's real site, and a click on any link
// that leaves the page (or a form submit) opens a small dialog explaining that
// the demo establishes style, look and feel, and the rest of the site gets
// built once they choose us.
import * as cheerio from "cheerio";

export const DEMO_MESSAGE = {
  title: "This is a design preview",
  body:
    "This demo was built to establish the style, look and feel of your new website, so only the home page is live. When you choose us, we'll go through and build out the rest of the site, every page and all of your content, in this same style. Right now we're simply showing you what your site could look like.",
  stay: "Keep exploring the design",
  leave: "Open this page on your current site",
};

// Runs in the demo page. Written as a plain function so it can be serialised.
function gate(message) {
  if (window.__demoGate) return;
  window.__demoGate = true;

  const host = document.createElement("div");
  host.setAttribute("data-demo-gate-host", "");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host { all: initial; }
  .scrim { position: fixed; inset: 0; z-index: 2147483646; display: none; align-items: center; justify-content: center;
    background: rgba(8,10,14,.62); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); padding: 20px;
    font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .scrim.open { display: flex; animation: fade .18s ease-out; }
  .card { max-width: 460px; width: 100%; background: #fff; color: #14161b; border-radius: 16px; padding: 28px 28px 22px;
    box-shadow: 0 30px 80px rgba(0,0,0,.35); animation: rise .28s cubic-bezier(.16,1,.3,1); }
  .tag { display: inline-block; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #5b6170; margin-bottom: 10px; }
  h2 { font-size: 22px; line-height: 1.2; margin: 0 0 12px; font-weight: 700; }
  p { margin: 0 0 20px; color: #3a3f4b; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  button { font: inherit; font-weight: 600; border: 0; border-radius: 999px; padding: 11px 20px; background: #14161b; color: #fff; cursor: pointer; }
  button:focus-visible, a:focus-visible { outline: 3px solid #4c8dff; outline-offset: 2px; }
  a { color: #3a3f4b; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; }
  @keyframes fade { from { opacity: 0 } }
  @keyframes rise { from { opacity: 0; transform: translateY(12px) scale(.98) } }
  @media (prefers-reduced-motion: reduce) { .scrim.open, .card { animation: none } }
</style>
<div class="scrim" part="scrim" role="dialog" aria-modal="true" aria-labelledby="t">
  <div class="card">
    <span class="tag">Demo environment</span>
    <h2 id="t"></h2>
    <p id="b"></p>
    <div class="row">
      <button type="button" id="stay"></button>
      <a id="leave" target="_blank" rel="noopener"></a>
    </div>
  </div>
</div>`;
  const scrim = root.querySelector(".scrim");
  root.getElementById("t").textContent = message.title;
  root.getElementById("b").textContent = message.body;
  const stay = root.getElementById("stay");
  stay.textContent = message.stay;
  const leave = root.getElementById("leave");
  let lastFocus = null;

  const close = () => {
    scrim.classList.remove("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  // Home-service demos say what each kind of link becomes in the full site.
  const variant = (href, text, isForm) => {
    if (isForm) return message.form || null;
    if (!href || !/^https?:/i.test(href)) return null;
    let u;
    try { u = new URL(href); } catch { return null; }
    const hay = (u.pathname + " " + (text || "")).toLowerCase();
    for (const k of message.kinds || []) {
      try { if (new RegExp(k.match, "i").test(hay)) return k; } catch { /* bad pattern */ }
    }
    if (message.service && message.siteHost && u.hostname.replace(/^www\./, "") === message.siteHost && u.pathname.replace(/\/+$/, "")) return message.service;
    return null;
  };
  const open = (href, text, isForm) => {
    lastFocus = document.activeElement;
    const v = variant(href, text, isForm);
    root.getElementById("t").textContent = (v && v.title) || message.title;
    root.getElementById("b").textContent = (v && v.body) || message.body;
    if (href && /^https?:/i.test(href)) {
      leave.href = href;
      leave.textContent = message.leave + " \u2197";
      leave.style.display = "";
    } else {
      leave.removeAttribute("href");
      leave.style.display = "none";
    }
    scrim.classList.add("open");
    stay.focus();
  };
  stay.addEventListener("click", close);
  leave.addEventListener("click", () => setTimeout(close, 50));
  scrim.addEventListener("click", (e) => {
    if (e.target === scrim) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && scrim.classList.contains("open")) close();
  });

  const samePage = (a) => {
    const raw = a.getAttribute("href") || "";
    if (raw.startsWith("#")) return true;
    try {
      const u = new URL(a.href, location.href);
      return u.hash && u.origin + u.pathname === location.origin + location.pathname;
    } catch {
      return false;
    }
  };

  document.addEventListener(
    "click",
    (e) => {
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a || host.contains(a) || samePage(a)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      open(a.href, a.textContent);
    },
    true
  );
  document.addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      open("", "", true);
    },
    true
  );

  const mount = () => document.body.appendChild(host);
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
  window.__openDemoGate = open;
}

// The offer button floated over every public demo: "want this? get it".
// Added when the demo is served, so a change of wording or address reaches
// every demo already built.
export function offerConfig() {
  return {
    url: process.env.REDESIGN_OFFER_URL || "https://www.wintechpartners.com/100",
    text: process.env.REDESIGN_OFFER_TEXT || "Want this website? Get it here",
    small: process.env.REDESIGN_OFFER_SMALL || "Like what you see?",
  };
}

function offerButton(cfg) {
  if (window.__demoOffer) return;
  window.__demoOffer = true;
  const host = document.createElement("div");
  host.setAttribute("data-demo-offer-host", "");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host { all: initial; }
  a { position: fixed; left: 20px; bottom: 20px; z-index: 2147483645; display: flex; flex-direction: column; gap: 1px;
    padding: 12px 22px 12px 18px; border-radius: 16px; background: #14161b; color: #fff; text-decoration: none;
    font: 600 16px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; border: 2px solid #f5b843;
    box-shadow: 0 14px 40px rgba(0,0,0,.35); animation: in .5s 1.2s cubic-bezier(.16,1,.3,1) both; max-width: calc(100vw - 40px); }
  small { font-weight: 500; font-size: 12px; letter-spacing: .04em; color: #f5d38a; text-transform: uppercase; }
  span::after { content: " \u2192"; }
  a:hover { background: #23262e; }
  a:focus-visible { outline: 3px solid #4c8dff; outline-offset: 3px; }
  @keyframes in { from { opacity: 0; transform: translateY(16px) } }
  @media (max-width: 600px) { a { left: 12px; bottom: 12px; padding: 10px 16px; font-size: 15px; } }
  @media (prefers-reduced-motion: reduce) { a { animation: none } }
</style>
<a target="_blank" rel="noopener"><small></small><span></span></a>`;
  const a = root.querySelector("a");
  a.href = cfg.url;
  a.querySelector("small").textContent = cfg.small;
  a.querySelector("span").textContent = cfg.text;
  const mount = () => document.body.appendChild(host);
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
}

// "Cities we serve": every demo gets this link (added when the demo is served,
// so demos built earlier get it too). A click, on it or on any service-area
// link the design already has, opens a small balloon explaining that the
// production site lists each city served, and each city gets its own page.
export const CITIES_MESSAGE = {
  link: "Cities we serve",
  short: "Cities",
  title: "A page for every city you serve",
  body:
    "In the production site, this link opens a list of every city you serve, and each city gets its own page, built for AEO and SEO so you show up when people nearby search. This demo shows the home page only.",
  close: "Got it",
};

function citiesLink(msg) {
  if (window.__demoCities) return;
  window.__demoCities = true;
  const pattern = /(cities|city|service[\s-]?areas?|areas?\s+(we\s+)?serve|where\s+we\s+work|locations?\s+(we\s+)?serve|communities)/i;
  const host = document.createElement("div");
  host.setAttribute("data-demo-cities-host", "");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host { all: initial; }
  .tip { position: fixed; z-index: 2147483646; display: none; max-width: 340px; width: calc(100vw - 32px); box-sizing: border-box;
    background: #fff; color: #14161b; border-radius: 14px; padding: 18px 18px 14px; border: 2px solid #f5b843;
    box-shadow: 0 20px 60px rgba(0,0,0,.35); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .tip.open { display: block; animation: pop .22s cubic-bezier(.16,1,.3,1); }
  .tip::after { content: ""; position: absolute; left: var(--arrow, 24px); width: 14px; height: 14px; background: #fff;
    border: 2px solid #f5b843; transform: rotate(45deg); }
  .tip.below::after { top: -9px; border-right: 0; border-bottom: 0; }
  .tip.above::after { bottom: -9px; border-left: 0; border-top: 0; }
  .tag { display: block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #8a5a00; margin-bottom: 6px; }
  h2 { font-size: 18px; line-height: 1.25; margin: 0 0 8px; font-weight: 700; }
  p { margin: 0 0 12px; color: #3a3f4b; }
  button { font: inherit; font-weight: 600; border: 0; border-radius: 999px; padding: 8px 16px; background: #14161b; color: #fff; cursor: pointer; }
  button:focus-visible { outline: 3px solid #4c8dff; outline-offset: 2px; }
  @keyframes pop { from { opacity: 0; transform: translateY(6px) scale(.97) } }
  @media (prefers-reduced-motion: reduce) { .tip.open { animation: none } }
</style>
<div class="tip" role="dialog" aria-labelledby="ct"><span class="tag">Demo environment</span><h2 id="ct"></h2><p id="cb"></p><button type="button" id="cx"></button></div>`;
  const tip = root.querySelector(".tip");
  root.getElementById("ct").textContent = msg.title;
  root.getElementById("cb").textContent = msg.body;
  const closeBtn = root.getElementById("cx");
  closeBtn.textContent = msg.close;
  let lastFocus = null;
  const close = () => {
    if (!tip.classList.contains("open")) return;
    tip.classList.remove("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  const open = (anchor) => {
    lastFocus = document.activeElement;
    tip.classList.add("open");
    const r = anchor.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(16, Math.min(vw - w - 16, r.left + r.width / 2 - 24));
    const below = r.bottom + h + 16 < vh || r.top < h + 16;
    tip.classList.toggle("below", below);
    tip.classList.toggle("above", !below);
    tip.style.left = left + "px";
    tip.style.top = (below ? r.bottom + 12 : Math.max(8, r.top - h - 12)) + "px";
    tip.style.setProperty("--arrow", Math.max(12, Math.min(w - 26, r.left + r.width / 2 - left - 7)) + "px");
    closeBtn.focus();
  };
  closeBtn.addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  window.addEventListener("scroll", close, { passive: true });
  window.addEventListener("resize", close);
  // Window capture runs before the demo gate's document listener.
  window.addEventListener(
    "click",
    (e) => {
      if (host.contains(e.target)) return;
      const a = e.target.closest && e.target.closest("a[href], [data-demo-cities]");
      if (!a) { close(); return; }
      const isOurs = a.hasAttribute("data-demo-cities");
      const label = ((a.textContent || "") + " " + (a.getAttribute("aria-label") || "")).trim();
      let path = "";
      try { path = new URL(a.getAttribute("href") || "", location.href).pathname; } catch { /* no path */ }
      if (!isOurs && !pattern.test(label) && !pattern.test(path)) { close(); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      open(a);
    },
    true
  );

  const mount = () => {
    document.body.appendChild(host);
    const existing = Array.from(document.querySelectorAll("a[href]")).some((a) => pattern.test(a.textContent || ""));
    if (existing) return;
    const link = document.createElement("a");
    link.href = "#cities-we-serve";
    link.setAttribute("data-demo-cities", "");
    link.textContent = msg.link;
    const nav = document.querySelector("header nav ul, header nav, nav ul, nav");
    const footer = document.querySelector("footer");
    if (nav) {
      const before = nav.getBoundingClientRect().height;
      const sample = nav.querySelector("a");
      if (sample) link.className = sample.className;
      if (nav.tagName === "UL" || nav.tagName === "OL") {
        const li = document.createElement("li");
        const sampleLi = nav.querySelector("li");
        if (sampleLi) li.className = sampleLi.className;
        li.appendChild(link);
        nav.appendChild(li);
      } else nav.appendChild(link);
      // Never push the design's menu onto a second line: try a shorter label, else keep only the footer link.
      const grew = () => before > 0 && nav.getBoundingClientRect().height > before + 4;
      if (grew()) {
        link.textContent = msg.short || "Cities";
        if (grew()) (link.parentElement && link.parentElement.tagName === "LI" ? link.parentElement : link).remove();
      }
    }
    // Also in the footer, where service-area links usually live.
    if (footer) {
      const extra = link.cloneNode(true);
      extra.textContent = msg.link;
      extra.className = "";
      extra.style.cssText = "display:inline-block;margin:12px 16px;color:inherit;text-decoration:underline;text-underline-offset:3px;";
      const wrap = document.createElement("p");
      wrap.style.cssText = "margin:0;text-align:center;";
      wrap.appendChild(extra);
      footer.appendChild(wrap);
    } else if (!nav) {
      link.style.cssText = "display:block;margin:24px auto;text-align:center;color:inherit;text-decoration:underline;";
      document.body.appendChild(link);
    }
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
}

export function citiesScript(msg = CITIES_MESSAGE) {
  return `<script data-demo-cities-script>(${citiesLink.toString()})(${JSON.stringify(msg).replace(/</g, "\\u003c")});</script>`;
}

export function offerScript(cfg = offerConfig()) {
  if (!/^https?:\/\//i.test(cfg.url)) return "";
  return `<script data-demo-offer>(${offerButton.toString()})(${JSON.stringify(cfg).replace(/</g, "\\u003c")});</script>`;
}

// Adds the offer button to a served demo (before </body>, or at the end).
export function withOffer(html, cfg = offerConfig()) {
  let s = String(html);
  if (!/data-demo-cities-script/.test(s)) {
    const c = citiesScript();
    const j = s.toLowerCase().lastIndexOf("</body>");
    s = j >= 0 ? s.slice(0, j) + c + s.slice(j) : s + c;
  }
  if (/data-demo-offer/.test(s)) return s;
  const tag = offerScript(cfg);
  if (!tag) return s;
  const i = s.toLowerCase().lastIndexOf("</body>");
  return i >= 0 ? s.slice(0, i) + tag + s.slice(i) : s + tag;
}

export function gateScript(message = DEMO_MESSAGE) {
  return `<script data-demo-gate>(${gate.toString()})(${JSON.stringify(message).replace(/</g, "\\u003c")});</script>`;
}

// Point relative links and images back at the client's real site, then add the
// gate. Idempotent: an already-gated page is returned unchanged.
export function prepareDemo(html, siteUrl, message = DEMO_MESSAGE) {
  if (/data-demo-gate/.test(html)) return html;
  const $ = cheerio.load(html);
  const absolute = (v) => {
    if (!v || /^(#|data:|blob:|mailto:|tel:|sms:|javascript:)/i.test(v)) return v;
    try {
      return new URL(v, siteUrl).toString();
    } catch {
      return v;
    }
  };
  $("a[href]").each((_, el) => {
    $(el).attr("href", absolute($(el).attr("href")));
  });
  $("img[src]").each((_, el) => {
    $(el).attr("src", absolute($(el).attr("src")));
  });
  $("form").each((_, el) => {
    $(el).attr("action", "#");
  });
  if (!$("meta[name='robots']").length) $("head").append('<meta name="robots" content="noindex, nofollow">');
  let msg = message;
  if (message.kinds || message.service) {
    try {
      msg = { ...message, siteHost: new URL(siteUrl).hostname.replace(/^www\./, "") };
    } catch {
      /* keep message as given */
    }
  }
  $("body").append(gateScript(msg));
  return $.html();
}
