// QA for a built option, before it is marked Ready.
//   1. layoutCheck: render on desktop (1440) and phone (390), let the opening
//      play, and measure what a visitor gets: sideways scroll, text squeezed
//      into narrow columns, text that is hard to read against its background.
//      Also takes the screenshots the reviewer looks at.
//   2. qaPrompt: a vision model reviews those screenshots like a picky
//      designer and lists what is broken.
//   3. repairPrompt: the design model fixes exactly those problems.
import { getBrowser } from "./crawl.js";

const VIEWS = {
  desktop: { width: 1440, height: 900, screens: 4, narrow: 200 },
  mobile: { width: 390, height: 844, screens: 5, narrow: 120 },
};

// Runs in the page. Returns measurements, not judgements.
function measure(narrowPx) {
  const visible = (el) => {
    let op = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      op *= Number(cs.opacity || 1);
      if (op < 0.1) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const ownText = (el) =>
    [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.nodeValue)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  const rgba = (s) => {
    const m = String(s).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = (c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const background = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null; // image or gradient: leave to the reviewer
      const c = rgba(cs.backgroundColor);
      if (c && c.a > 0.85) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const snip = (t) => (t.length > 60 ? t.slice(0, 57) + "..." : t);

  const cramped = [];
  const lowContrast = [];
  for (const el of document.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, td, a, span, button, label")) {
    const t = ownText(el);
    if (t.length < 3 || !visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (t.length >= 40 && /^(P|LI|BLOCKQUOTE|DD|H2|H3|H4)$/.test(el.tagName) && r.width < narrowPx) {
      cramped.push({ text: snip(t), width: Math.round(r.width) });
    }
    const cs = getComputedStyle(el);
    const fg = rgba(cs.color);
    const bg = background(el);
    if (fg && bg && fg.a > 0.5) {
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5) - 1.5) lowContrast.push({ text: snip(t), ratio: Math.round(ratio * 10) / 10 });
    }
  }
  return {
    overflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    height: document.documentElement.scrollHeight,
    cramped: cramped.slice(0, 8),
    crampedCount: cramped.length,
    lowContrast: lowContrast.slice(0, 8),
    lowContrastCount: lowContrast.length,
  };
}

// Measures both views and takes the screenshots. null when no browser.
export async function layoutCheck(html, { waitMs = Number(process.env.REDESIGN_THUMB_WAIT_MS || 6000) } = {}) {
  const browser = await getBrowser();
  if (!browser) return null;
  const out = {};
  for (const [name, v] of Object.entries(VIEWS)) {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, isMobile: name === "mobile", hasTouch: name === "mobile" });
    try {
      const page = await ctx.newPage();
      await page.setContent(html, { waitUntil: "load", timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(waitMs);
      // Scroll through once so scroll-triggered reveals have fired, then back up.
      await page
        .evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
            scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 120));
          }
          scrollTo(0, 0);
        })
        .catch(() => {});
      await page.waitForTimeout(400);
      const metrics = await page.evaluate(measure, v.narrow).catch(() => null);
      // One screenshot per screenful, from the top, so a reviewer sees them at full size.
      const shots = [];
      const total = metrics?.height || v.height;
      for (let i = 0; i < v.screens && i * v.height < total; i++) {
        await page.evaluate((y) => scrollTo(0, y), i * v.height).catch(() => {});
        await page.waitForTimeout(350);
        const buf = await page.screenshot({ type: "jpeg", quality: 60 }).catch(() => null);
        if (buf) shots.push(buf.toString("base64"));
      }
      out[name] = { metrics, shots };
    } finally {
      await ctx.close().catch(() => {});
    }
  }
  return out;
}

// Hard failures from the measurements alone.
export function layoutProblems(check) {
  if (!check) return [];
  const p = [];
  for (const [name, { metrics: m } = {}] of Object.entries(check)) {
    if (!m) continue;
    if (m.overflowX > 4) p.push(`On ${name} the page scrolls sideways by ${m.overflowX}px; something is wider than the screen.`);
    if (m.crampedCount >= 3)
      p.push(
        `On ${name}, ${m.crampedCount} text blocks are squeezed into columns narrower than ${VIEWS[name].narrow}px, so they read one or two words per line (for example "${m.cramped[0].text}" at ${m.cramped[0].width}px wide). The grid or flex layout around them is broken.`
      );
    if (m.lowContrastCount >= 4)
      p.push(`On ${name}, ${m.lowContrastCount} pieces of text are hard to read against their background (for example "${m.lowContrast[0].text}" at a contrast ratio of ${m.lowContrast[0].ratio}:1).`);
  }
  return p;
}

export function qaPrompt({ business, optionLabel, measured, audience }) {
  return `You are the QA reviewer for a home page redesign ("${optionLabel}" for ${business}) before it goes to the client. You get screenshots in order: first the desktop browser (1440px wide), one per screenful from the top down, then the phone (390px wide), the same way. Long pages are cut off after a few screens.

Look at them the way a demanding designer would, and report only real, visible defects a client would notice:
- broken layout: columns squeezed so text runs one or two words per line, cards or grids collapsed, elements overlapping or cut off, things spilling off the side of the screen
- large empty areas where content should be, or sections that appear blank
- text that is hard to read: low contrast, text over busy imagery, text too small on the phone
- the main call to action (${audience === "homeservice" ? "the phone number / call button and the callback form; on the phone a call button should be visible on the first screen" : "booking a meeting"}) missing, hidden or unreadable
- broken images or icons, placeholder text, obvious rendering errors

Ignore the small "Demo environment" dialog and any floating "Want this website?" button: the app adds those. Do not comment on taste, copy or brand choices. Animation can't be seen here, so ignore it.

Automated measurements of the same page: ${JSON.stringify(measured)}

Reply with only a JSON object:
{
  "pass": true or false (false if any issue is "high"),
  "issues": [
    { "severity": "high" | "medium" | "low", "view": "desktop" | "mobile" | "both", "where": "which section", "problem": "what is wrong, specifically", "fix": "what to change in the HTML/CSS" }
  ]
}
"high" means a client would see the page as broken. Use an empty list if the page looks right.`;
}

export function repairPrompt({ html, problems, optionLabel }) {
  return `You built this home page ("${optionLabel}"). QA found these problems when it was rendered on a 1440px desktop and a 390px phone:

${problems.map((p, i) => `${i + 1}. ${p}`).join("\n")}

Fix exactly these problems and nothing else. Keep the design idea, every piece of content, every link and every script. Prefer robust CSS (minmax() grid tracks, flex-wrap, sensible min-widths, a mobile breakpoint) over fragile fixed widths. Make sure all text has strong contrast against what is behind it.

Return the complete corrected HTML document, from <!doctype html> through </html>, and nothing else.

The page:
${html}`;
}
