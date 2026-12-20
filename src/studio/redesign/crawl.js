// Reads a client's live site the way a visitor sees it: a real browser renders
// the home page, scrolls it so lazy content loads, then the DOM is walked for
// everything on it, including what is hidden until clicked (accordions, tabs,
// modals, collapsed menus). A handful of inner pages (services, about,
// industries, news) are read for backing material.
import * as cheerio from "cheerio";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const CRAWL_LIMITS = {
  innerPages: 8,
  innerPageChars: 6000,
  homeTextChars: 40000,
  links: 250,
  images: 80,
};

// Inner pages worth reading for "should add, backed" suggestions.
const INNER_HINTS =
  /(service|solution|about|who-we-are|team|industr|sector|client|case|portfolio|work|news|blog|insight|award|testimonial|review|faq|contact|location|product|pricing)/i;

let browserPromise = null;
let browserError = "";
export const lastBrowserError = () => browserError;
export async function getBrowser() {
  // A crashed or closed browser is replaced rather than handed out again.
  if (browserPromise) {
    const b = await browserPromise;
    if (b && !b.isConnected()) browserPromise = null;
  }
  if (!browserPromise) {
    browserPromise = (async () => {
      try {
        const { chromium } = await import("playwright");
        return await chromium.launch({
          executablePath: process.env.CHROME_PATH || undefined,
          args: ["--no-sandbox", "--disable-dev-shm-usage"],
        });
      } catch (err) {
        browserError = String(err?.message || err).split("\n")[0];
        console.warn("[redesign] browser unavailable:", browserError);
        return null;
      }
    })();
  }
  return browserPromise;
}

export function normalizeUrl(input) {
  let raw = String(input || "").trim();
  if (!raw) throw new Error("Enter the address of the site to redesign.");
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`"${input}" is not a web address.`);
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error("Only http and https sites can be read.");
  const host = url.hostname.toLowerCase();
  // Never let a public deploy be pointed at its own network.
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === "[::1]"
  ) {
    if (!process.env.REDESIGN_ALLOW_LOCAL) throw new Error("Private and local addresses cannot be crawled.");
  }
  url.hash = "";
  return url.toString();
}

// Runs inside the page. Collects everything a content inventory needs.
function extractInPage(limits) {
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const isHidden = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || n.hidden) return true;
      if (n.getAttribute("aria-hidden") === "true") return true;
      if (n.tagName === "DETAILS" && !n.open && n !== el) return true;
    }
    return false;
  };

  const abs = (href) => {
    try {
      return new URL(href, location.href).toString();
    } catch {
      return href;
    }
  };

  const headings = [...document.querySelectorAll("h1,h2,h3,h4")]
    .map((h) => ({ level: h.tagName.toLowerCase(), text: clean(h.textContent), hidden: isHidden(h) }))
    .filter((h) => h.text);

  const links = [];
  const seen = new Set();
  for (const a of document.querySelectorAll("a[href]")) {
    const raw = a.getAttribute("href") || "";
    if (!raw || raw.startsWith("javascript:")) continue;
    const href = raw.startsWith("#") ? raw : abs(raw);
    const text = clean(a.textContent) || clean(a.getAttribute("aria-label")) || clean(a.querySelector("img")?.alt);
    const key = href + "|" + text;
    if (seen.has(key)) continue;
    seen.add(key);
    const where = a.closest("footer") ? "footer" : a.closest("header,nav") ? "nav" : "body";
    links.push({ href, text, where, hidden: isHidden(a) });
    if (links.length >= limits.links) break;
  }

  const images = [];
  for (const img of document.querySelectorAll("img")) {
    const src = img.currentSrc || img.src || img.getAttribute("data-src") || "";
    if (!src || src.startsWith("data:")) continue;
    const r = img.getBoundingClientRect();
    images.push({
      src: abs(src),
      alt: clean(img.alt),
      w: Math.round(r.width) || img.naturalWidth || 0,
      h: Math.round(r.height) || img.naturalHeight || 0,
      logo: /logo/i.test(src + " " + img.alt + " " + img.className) || !!img.closest("header a"),
    });
    if (images.length >= limits.images) break;
  }

  // Content that a visitor only sees after an interaction.
  const hiddenBlocks = [];
  const hiddenSel =
    "details, [aria-expanded='false'] ~ *, .accordion, [class*='accordion'], [class*='faq'], [class*='tab-pane'], [role='tabpanel'], [class*='modal'], [class*='popup'], [role='dialog'], [class*='carousel'], [class*='slider'], [class*='swiper']";
  const hiddenSeen = new Set();
  for (const el of document.querySelectorAll(hiddenSel)) {
    const text = clean(el.textContent);
    if (text.length < 12 || hiddenSeen.has(text)) continue;
    hiddenSeen.add(text);
    hiddenBlocks.push({
      kind: (el.className && String(el.className).slice(0, 60)) || el.tagName.toLowerCase(),
      hidden: isHidden(el),
      text: text.slice(0, 2500),
    });
    if (hiddenBlocks.length > 40) break;
  }

  // Ordered page text, block by block, including hidden text (textContent
  // reads display:none nodes; innerText would not).
  const blocks = [];
  const blockSel = "header, nav, main > *, section, article, aside, footer, body > div";
  const used = new Set();
  for (const el of document.querySelectorAll(blockSel)) {
    if ([...used].some((u) => u.contains(el))) continue;
    const text = clean(el.textContent);
    if (text.length < 3) continue;
    used.add(el);
    blocks.push({
      tag: el.tagName.toLowerCase(),
      id: el.id || "",
      cls: String(el.className || "").slice(0, 80),
      text: text.slice(0, 6000),
    });
  }

  const videos = [...document.querySelectorAll("video, iframe")]
    .map((v) => ({ tag: v.tagName.toLowerCase(), src: v.currentSrc || v.src || v.getAttribute("data-src") || "", title: clean(v.title) }))
    .filter((v) => v.src && !/recaptcha|googletagmanager|doubleclick|facebook\.com\/tr/i.test(v.src));

  const forms = [...document.querySelectorAll("form")].map((f) => ({
    action: f.getAttribute("action") || "",
    fields: [...f.querySelectorAll("input,select,textarea")]
      .filter((i) => i.type !== "hidden")
      .map((i) => clean(i.getAttribute("placeholder") || i.getAttribute("name") || i.labels?.[0]?.textContent || i.type)),
  }));

  // The look of the current site, so a redesign can keep brand colours.
  const colorCount = {};
  for (const el of [...document.querySelectorAll("header, a, button, h1, h2, footer, [class*='btn']")].slice(0, 300)) {
    const cs = getComputedStyle(el);
    for (const c of [cs.color, cs.backgroundColor]) {
      if (!c || c === "rgba(0, 0, 0, 0)" || c === "transparent") continue;
      colorCount[c] = (colorCount[c] || 0) + 1;
    }
  }
  const colors = Object.entries(colorCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([c]) => c);
  const fonts = [
    ...new Set(
      [document.body, document.querySelector("h1"), document.querySelector("h2")]
        .filter(Boolean)
        .map((el) => getComputedStyle(el).fontFamily)
    ),
  ];

  const meta = (name) =>
    document.querySelector(`meta[name='${name}'], meta[property='${name}']`)?.getAttribute("content") || "";

  const jsonLd = [...document.querySelectorAll("script[type='application/ld+json']")]
    .map((s) => s.textContent.trim())
    .join("\n")
    .slice(0, 6000);

  return {
    finalUrl: location.href,
    title: document.title,
    description: meta("description"),
    ogTitle: meta("og:title"),
    lang: document.documentElement.lang || "",
    headings,
    links,
    images,
    hiddenBlocks,
    blocks,
    videos,
    forms,
    colors,
    fonts,
    jsonLd,
    text: clean(document.body.textContent).slice(0, limits.homeTextChars),
  };
}

// Contact details pulled from the text and links. Exact strings, because these
// are what the automated self-check looks for in each redesign.
export function findContacts(data) {
  const text = data.text || "";
  const phones = new Set();
  const emails = new Set();
  for (const l of data.links || []) {
    if (l.href.startsWith("tel:")) phones.add(decodeURIComponent(l.href.slice(4)).trim());
    if (l.href.startsWith("mailto:")) emails.add(decodeURIComponent(l.href.slice(7)).split("?")[0].trim());
  }
  for (const m of text.matchAll(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g)) phones.add(m[0].trim());
  for (const m of text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) emails.add(m[0]);
  const socials = (data.links || [])
    .map((l) => l.href)
    .filter((h) => /(facebook|linkedin|instagram|twitter|x\.com|youtube|tiktok|yelp|google\.com\/maps|g\.page|pinterest|threads)/i.test(h));
  return { phones: [...phones], emails: [...emails], socials: [...new Set(socials)] };
}

// The site a host belongs to, so app.example.com counts as example.com's
// (a naive registrable domain: keeps three labels for example.co.uk).
export function siteOf(hostname) {
  const parts = String(hostname || "").toLowerCase().replace(/^www\./, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const keep = parts[parts.length - 1].length === 2 && parts[parts.length - 2].length <= 3 ? 3 : 2;
  return parts.slice(-keep).join(".");
}

// Same-site pages to read: the ones whose address or link text says they
// matter first, then any other same-site page, so a one-page site whose real
// pages live on a subdomain still gets read.
export function pickInnerPages(data, origin) {
  const hinted = [];
  const other = [];
  const seen = new Set([data.finalUrl.replace(/\/$/, "")]);
  const site = siteOf(new URL(origin).hostname);
  for (const l of data.links) {
    let u;
    try {
      u = new URL(l.href);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol)) continue;
    if (siteOf(u.hostname) !== site) continue;
    if (/\.(pdf|jpe?g|png|gif|zip|docx?|xlsx?)$/i.test(u.pathname)) continue;
    if (/(login|log-in|signin|sign-in|signup|sign-up|register|cart|checkout|account|wp-admin|privacy|terms|cookie)/i.test(u.pathname)) continue;
    u.hash = "";
    const key = u.toString().replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    (INNER_HINTS.test(u.pathname + " " + l.text) ? hinted : other).push({ url: u.toString(), text: l.text });
  }
  return [...hinted, ...other].slice(0, CRAWL_LIMITS.innerPages);
}

async function readInnerWithBrowser(context, page) {
  const tab = await context.newPage();
  try {
    await tab.goto(page.url, { waitUntil: "domcontentloaded", timeout: 25000 });
    await tab.waitForTimeout(800);
    const got = await tab.evaluate(() => {
      const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
      const main = document.querySelector("main") || document.body;
      return {
        title: document.title,
        h1: clean(document.querySelector("h1")?.textContent),
        text: clean(main.textContent),
      };
    });
    return { url: page.url, linkText: page.text, ...got, text: got.text.slice(0, CRAWL_LIMITS.innerPageChars) };
  } catch (err) {
    return { url: page.url, linkText: page.text, error: err.message };
  } finally {
    await tab.close().catch(() => {});
  }
}

async function crawlWithBrowser(browser, url, onNote) {
  const context = await browser.newContext({
    userAgent: UA,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    onNote("Opening the home page in a real browser...");
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    if (resp && resp.status() >= 400) throw new Error(`The site answered ${resp.status()}.`);
    await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {});

    // Dismiss nothing, but wait a beat so timed popups and offers appear.
    await page.waitForTimeout(2500);
    const screenshot = (await page.screenshot({ type: "jpeg", quality: 70 })).toString("base64");

    onNote("Scrolling the page so lazy content loads...");
    await page.evaluate(async () => {
      const step = Math.max(400, innerHeight * 0.8);
      for (let y = 0; y < document.body.scrollHeight && y < 40000; y += step) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(800);

    // Open accordions and details so their text is in the DOM for sure.
    await page.evaluate(() => {
      document.querySelectorAll("details").forEach((d) => (d.open = true));
    });

    const data = await page.evaluate(extractInPage, CRAWL_LIMITS);
    data.status = resp ? resp.status() : 0;
    data.screenshot = screenshot;
    data.method = "browser";

    const inner = pickInnerPages(data, data.finalUrl);
    data.innerPages = [];
    for (const p of inner) {
      onNote(`Reading ${new URL(p.url).pathname}...`);
      data.innerPages.push(await readInnerWithBrowser(context, p));
    }
    return data;
  } finally {
    await context.close().catch(() => {});
  }
}

// No browser in the container: plain HTTP and cheerio. Misses script-rendered
// content, which the result says so the audit can flag it.
async function crawlWithFetch(url, onNote) {
  onNote("No browser available; reading the HTML directly...");
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
  if (!res.ok) throw new Error(`The site answered ${res.status}.`);
  const html = await res.text();
  const data = extractFromHtml(html, res.url || url);
  data.status = res.status;
  data.method = "fetch";
  data.innerPages = [];
  for (const p of pickInnerPages(data, data.finalUrl)) {
    try {
      onNote(`Reading ${new URL(p.url).pathname}...`);
      const r = await fetch(p.url, { headers: { "User-Agent": UA } });
      const $ = cheerio.load(await r.text());
      $("script,style,noscript").remove();
      data.innerPages.push({
        url: p.url,
        linkText: p.text,
        title: $("title").text().trim(),
        h1: $("h1").first().text().replace(/\s+/g, " ").trim(),
        text: ($("main").text() || $("body").text()).replace(/\s+/g, " ").trim().slice(0, CRAWL_LIMITS.innerPageChars),
      });
    } catch (err) {
      data.innerPages.push({ url: p.url, linkText: p.text, error: err.message });
    }
  }
  return data;
}

export function extractFromHtml(html, baseUrl) {
  const $ = cheerio.load(html);
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const abs = (h) => {
    try {
      return new URL(h, baseUrl).toString();
    } catch {
      return h;
    }
  };
  const jsonLd = $("script[type='application/ld+json']")
    .map((_, s) => $(s).text().trim())
    .get()
    .join("\n")
    .slice(0, 6000);
  $("script,style,noscript").remove();
  const links = [];
  $("a[href]").each((_, a) => {
    const raw = $(a).attr("href") || "";
    if (!raw || raw.startsWith("javascript:")) return;
    const where = $(a).closest("footer").length ? "footer" : $(a).closest("header,nav").length ? "nav" : "body";
    links.push({
      href: raw.startsWith("#") ? raw : abs(raw),
      text: clean($(a).text()) || clean($(a).attr("aria-label")) || clean($(a).find("img").attr("alt")),
      where,
      hidden: false,
    });
  });
  const blocks = [];
  $("header, nav, main > *, section, article, footer").each((_, el) => {
    const text = clean($(el).text());
    if (text.length > 2) blocks.push({ tag: el.tagName, id: $(el).attr("id") || "", cls: ($(el).attr("class") || "").slice(0, 80), text: text.slice(0, 6000) });
  });
  return {
    finalUrl: baseUrl,
    title: clean($("title").text()),
    description: $("meta[name='description']").attr("content") || "",
    ogTitle: $("meta[property='og:title']").attr("content") || "",
    lang: $("html").attr("lang") || "",
    headings: $("h1,h2,h3,h4")
      .map((_, h) => ({ level: h.tagName, text: clean($(h).text()), hidden: false }))
      .get()
      .filter((h) => h.text),
    links: links.slice(0, CRAWL_LIMITS.links),
    images: $("img")
      .map((_, i) => {
        const src = $(i).attr("src") || $(i).attr("data-src") || "";
        return { src: abs(src), alt: clean($(i).attr("alt")), w: 0, h: 0, logo: /logo/i.test(src + ($(i).attr("alt") || "")) };
      })
      .get()
      .filter((i) => i.src && !i.src.startsWith("data:"))
      .slice(0, CRAWL_LIMITS.images),
    hiddenBlocks: $("details, [class*='accordion'], [class*='faq'], [class*='modal'], [class*='popup']")
      .map((_, el) => ({ kind: $(el).attr("class") || el.tagName, hidden: true, text: clean($(el).text()).slice(0, 2500) }))
      .get()
      .filter((b) => b.text.length > 11)
      .slice(0, 40),
    blocks,
    videos: $("video, iframe")
      .map((_, v) => ({ tag: v.tagName, src: $(v).attr("src") || $(v).attr("data-src") || "", title: $(v).attr("title") || "" }))
      .get()
      .filter((v) => v.src),
    forms: $("form")
      .map((_, f) => ({ action: $(f).attr("action") || "", fields: $(f).find("input,select,textarea").map((_, i) => $(i).attr("placeholder") || $(i).attr("name") || "").get() }))
      .get(),
    colors: [],
    fonts: [],
    jsonLd,
    text: clean($("body").text()).slice(0, CRAWL_LIMITS.homeTextChars),
  };
}

export async function crawlSite(input, { onNote = () => {} } = {}) {
  const url = normalizeUrl(input);
  const browser = await getBrowser();
  let data;
  if (browser) {
    try {
      data = await crawlWithBrowser(browser, url, onNote);
    } catch (err) {
      onNote(`Browser read failed (${err.message}); trying plain HTTP...`);
      data = await crawlWithFetch(url, onNote);
    }
  } else {
    data = await crawlWithFetch(url, onNote);
  }
  data.requestedUrl = url;
  data.contacts = findContacts(data);
  return data;
}

// A compact, prompt-ready version of the crawl. Screenshots are sent separately.
export function crawlForPrompt(data) {
  const { screenshot, ...rest } = data;
  return JSON.stringify(rest, null, 1);
}
