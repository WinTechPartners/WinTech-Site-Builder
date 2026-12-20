// The model pool: the current top 7 on the Arena WebDev leaderboard
// (arena.ai/leaderboard/code/webdev) that this OpenRouter account can call.
// Three are then chosen per site, after the site, industry, region and best
// practices are known (selectionPrompt in prompts.js); with no clear reason to
// prefer any, three are drawn at random.
//
// The leaderboard is read once a night at midnight Bangkok time and stored on
// the volume; a failed read keeps the last good board (Steve, Dec 2026). Older
// versions of a model line already in the pool (GPT-6.2 Astra under GPT-6.3
// Astra) are skipped, so the seven are seven different models. Until a first
// read succeeds, the dated snapshot below is used and the app says so.

import fs from "node:fs/promises";
import path from "node:path";

export const POOL_SIZE = 7;
const LEADERBOARD_URL = process.env.REDESIGN_LEADERBOARD_URL || "https://arena.ai/leaderboard/code/webdev";
// arena.ai puts automated visitors behind a bot check, which this app does not
// try to get past. These pages republish the same WebDev ranking and are read
// in order when arena.ai itself cannot be.
const MIRRORS = process.env.REDESIGN_LEADERBOARD_URL
  ? []
  : ["https://www.benchleader.com/benchmarks/lmarena_webdev", "https://llmlearner.com/rankings/code-arena-webdev"];

// Arena WebDev, 16 Dec 2026, best setting of each model, in rank order.
export const SNAPSHOT = {
  date: "2026-12-16",
  names: [
    "GPT-6.3 Astra", "Claude Opus 5.5", "Claude Fable 5.2", "GPT-6.2 Astra", "Claude Sonnet 5.5",
    "GPT-6 Astra", "Gemini 4 Carbon", "Gemini 4 Neon", "GPT-6.2 Sol", "GPT-6.1 Sol",
    "Claude Fable 5.1", "Qwen4-Max", "MAI-Code-2.1", "MiniMax-M4", "Muse Wonder Full",
    "DeepSeek V4.1 Flash", "Gemini 4 Hydrogen", "GPT-6.1 Terra", "Claude Opus 5",
    "GLM 5.4", "Kimi K3.1 Pro", "Grok 4.7",
  ],
};

const LABS = {
  anthropic: "Anthropic", openai: "OpenAI", google: "Google", "x-ai": "xAI", moonshotai: "Moonshot AI",
  "z-ai": "Z.ai", qwen: "Alibaba (Qwen)", deepseek: "DeepSeek", minimax: "MiniMax", microsoft: "Microsoft",
  "meta-llama": "Meta", mistralai: "Mistral",
};

// Short notes for models whose tendencies are known; others get rank only.
const NOTES = [
  [/fable/, "Strongest at following long, strict instructions and keeping content verbatim; refined editorial typography."],
  [/opus/, "Anthropic's largest model; deep reasoning, careful content fidelity, composed and sophisticated layouts."],
  [/sonnet/, "Anthropic's mid-size model; fast, reliable front-end code with a clean, restrained aesthetic."],
  [/astra/, "Strongest raw front-end engineering: complex scroll choreography, canvas and WebGL scenes."],
  [/-sol\b/, "OpenAI's Sol line; strong, efficient code generation with a crisp product-design feel."],
  [/neon/, "Strong visual reasoning; bold colour, big imagery, lively consumer-facing layouts. Lower cost."],
  [/carbon/, "Google's Carbon line; strong reasoning and structured, engineered layouts."],
  [/qwen/, "Strong multilingual (especially Chinese) content; solid, modern front-end output."],
  [/kimi|glm/, "Low-cost, design-forward front-end output; strong in Chinese-language content."],
  [/grok/, "Least conventional voice: irreverent, punchy, high-contrast."],
];

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[-_:/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The model "line" without its version, so newer and older versions collapse.
const lineOf = (id) => norm(id.split("/").pop()).replace(/\d+(\.\d+)*/g, "#");

// OpenRouter variants that are not the model itself.
const VARIANT = /(:|free|preview|exp\b|beta|vision|search|thinking|instruct)/i;

// Where in the leaderboard text each OpenRouter model first appears.
// A leaderboard row names the model and then gives its rating (a four-digit
// number such as 1949). Prose around the table mentions models too, so when
// ratings can be read the pool is ordered by rating, highest first; when they
// cannot (the built-in snapshot is names only) it is ordered by position.
const SCORE_AFTER = /^[^\d]{0,40}?\b(1[,.]?\d{3}|2[,.]?\d{3})\b/;

export function rankAgainstText(text, models) {
  const hay = " " + norm(text) + " ";
  const ranked = [];
  for (const m of models) {
    if (VARIANT.test(m.id)) continue;
    const keys = new Set([norm(m.id.split("/").pop()), norm(String(m.name || "").replace(/^[^:]+:\s*/, ""))]);
    let at = -1;
    let score = 0;
    for (const k of keys) {
      if (k.length < 4) continue;
      const re = new RegExp(`(?<![\\w.])${escapeRe(k)}(?![\\w]|\\.\\d)`, "g");
      for (const hit of hay.matchAll(re)) {
        if (at < 0 || hit.index < at) at = hit.index;
        const after = hay.slice(hit.index + hit[0].length, hit.index + hit[0].length + 60);
        const sc = after.match(SCORE_AFTER);
        if (sc) score = Math.max(score, Number(sc[1].replace(/\D/g, "")));
      }
    }
    if (at >= 0) ranked.push({ ...m, at, score });
  }
  const scored = ranked.filter((r) => r.score).length >= 3;
  if (scored) {
    ranked.sort((a, b) => (b.score || 0) - (a.score || 0) || a.at - b.at || a.id.length - b.id.length);
    // One OpenRouter id per leaderboard model: the shortest id wins.
    const out = [];
    const seen = new Set();
    for (const r of ranked) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
    }
    return out;
  }
  ranked.sort((a, b) => a.at - b.at || a.id.length - b.id.length);
  // One OpenRouter id per leaderboard position: prefer the shortest id there.
  ranked.sort((a, b) => a.at - b.at || a.id.length - b.id.length);
  const out = [];
  const seenAt = new Set();
  for (const r of ranked) {
    if (seenAt.has(r.at)) continue;
    seenAt.add(r.at);
    out.push(r);
  }
  return out;
}

// Rough cost of one design from a model's OpenRouter prices: about 35k tokens
// in (crawl, inventory, research, brief) and 40k out (reasoning plus the page).
export const DESIGN_TOKENS = { in: 35000, out: 40000 };
export function estimateDesignCost(m) {
  const pin = Number(m?.pricing?.prompt);
  const pout = Number(m?.pricing?.completion);
  if (!(pin >= 0) || !(pout >= 0) || (!pin && !pout)) return null;
  return Math.round((pin * DESIGN_TOKENS.in + pout * DESIGN_TOKENS.out) * 100) / 100;
}

// Prospect mode: the best-ranked leaderboard models whose design costs at most
// maxCost each. Same nightly leaderboard, just a price ceiling on it.
export const PROSPECT_MAX_DESIGN_COST = Number(process.env.REDESIGN_PROSPECT_MAX_COST || 0.5);
export function budgetPool(text, models, { maxCost = PROSPECT_MAX_DESIGN_COST, size = 5 } = {}) {
  return buildPool(text, models, 60)
    .filter((p) => p.estCost != null && p.estCost <= maxCost)
    .slice(0, size);
}

// Open-weight model makers (weights published for anyone to run).
const OPEN_WEIGHT = /^(deepseek|moonshotai|z-ai|qwen|minimax|tencent|xiaomi|thinkingmachines|thinking-machines|meta-llama|mistralai|nousresearch|allenai|nvidia|stepfun|baidu|ibm-granite|inclusionai)\/|^openai\/gpt-oss|^google\/gemma/i;
export const isOpenWeight = (id) => OPEN_WEIGHT.test(String(id || ""));

// The best-ranked open-weight models on the same leaderboard.
export function openPool(text, models, size = POOL_SIZE) {
  return buildPool(text, models, 80)
    .filter((p) => isOpenWeight(p.modelId))
    .slice(0, size);
}

// Models pulled from every pool because they keep failing (Steve, Dec 2026:
// Qwen). Override with REDESIGN_EXCLUDE_MODELS, a regex; "none" pulls nothing.
const EXCLUDE = process.env.REDESIGN_EXCLUDE_MODELS === "none" ? null : new RegExp(process.env.REDESIGN_EXCLUDE_MODELS || "^qwen/", "i");

export function buildPool(text, models, size = POOL_SIZE) {
  const pool = [];
  const lines = new Set();
  for (const m of rankAgainstText(text, models)) {
    if (EXCLUDE && EXCLUDE.test(m.id)) continue;
    const line = lineOf(m.id);
    if (lines.has(line)) continue; // an older version of a model already in
    lines.add(line);
    const vendor = m.id.split("/")[0];
    pool.push({
      key: m.id,
      modelId: m.id,
      label: String(m.name || m.id).replace(/^[^:]+:\s*/, ""),
      lab: LABS[vendor] || vendor,
      rank: pool.length + 1,
      score: m.score || undefined,
      profile: (NOTES.find(([re]) => re.test(m.id)) || [null, ""])[1],
      estCost: estimateDesignCost(m),
    });
    if (pool.length >= size) break;
  }
  return pool;
}

const HAS_NAMES = /astra|claude|gemini/i;

async function readOne(url, getBrowser, tried) {
  let text = "";
  let raw = "";
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(20000),
    });
    raw = await res.text();
    if (!res.ok) tried.push(`${host(url)} fetch: HTTP ${res.status}`);
    else {
      text = raw.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
      if (!HAS_NAMES.test(text)) tried.push(`${host(url)} fetch: no model names in the HTML`);
    }
  } catch (err) {
    tried.push(`${host(url)} fetch: ${err.message}`);
  }
  if (!HAS_NAMES.test(text) && getBrowser) {
    try {
      const browser = await getBrowser();
      if (!browser) throw new Error("no browser in this container");
      const page = await browser.newPage({
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      });
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
        await page.waitForFunction(() => /astra|claude|gemini/i.test(document.body.innerText), null, { timeout: 25000 }).catch(() => {});
        text = await page.evaluate(() => document.body.innerText);
        if (!HAS_NAMES.test(text)) tried.push(`${host(url)} browser: no model names (page title "${await page.title()}")`);
      } finally {
        await page.close().catch(() => {});
      }
    } catch (err) {
      tried.push(`${host(url)} browser: ${err.message.split("\n")[0]}`);
    }
  }
  // Last resort: the page's own data payload, in source order.
  if (!HAS_NAMES.test(text) && HAS_NAMES.test(raw)) {
    text = raw.replace(/\\"/g, '"').replace(/\\u0026/g, "&");
    tried.push(`${host(url)}: used the page's data payload`);
  }
  return HAS_NAMES.test(text) ? text : "";
}

const host = (u) => {
  try {
    return new URL(u).hostname;
  } catch {
    return u;
  }
};

// A read counts only if it looks like a real board: several models with
// four-digit ratings, not a bot check or an error page.
function looksLikeBoard(text) {
  return HAS_NAMES.test(text) && (norm(text).match(/\b1[,.]?\d{3}\b/g) || []).length >= 7;
}

async function readBoard(getBrowser) {
  const tried = [];
  for (const url of [LEADERBOARD_URL, ...MIRRORS]) {
    const text = await readOne(url, getBrowser, tried);
    if (text && looksLikeBoard(text)) {
      return { text, source: host(url), readAt: new Date().toISOString(), tried };
    }
    if (text) tried.push(`${host(url)}: page did not look like the ranking`);
  }
  return { text: "", tried };
}

// The board is read once a night at midnight Bangkok time (Steve's) and kept
// on the volume. A failed read keeps the last good board.
const STORE = () => path.join(process.env.PUBLISH_DIR || path.join(process.cwd(), "published"), "leaderboard.json");
let board = null; // { text, source, readAt }
let lastAttempt = null; // { at, ok, tried }

async function loadStored() {
  if (board) return board;
  try {
    board = JSON.parse(await fs.readFile(STORE(), "utf8"));
  } catch {
    board = null;
  }
  return board;
}

export async function refreshBoard(getBrowser) {
  const got = await readBoard(getBrowser);
  lastAttempt = { at: new Date().toISOString(), ok: !!got.text, tried: got.tried };
  if (got.text) {
    board = { text: got.text, source: got.source, readAt: got.readAt };
    await fs.mkdir(path.dirname(STORE()), { recursive: true }).catch(() => {});
    await fs.writeFile(STORE(), JSON.stringify(board)).catch(() => {});
    console.log(`[redesign] leaderboard refreshed from ${got.source}`);
  } else {
    console.warn("[redesign] leaderboard refresh failed, keeping the last good one:", got.tried.join("; "));
  }
  return lastAttempt;
}

// Midnight in Asia/Bangkok (UTC+7, no daylight saving) is 17:00 UTC.
const REFRESH_UTC_HOUR = Number(process.env.REDESIGN_REFRESH_UTC_HOUR ?? 17);
export function msUntilNextRefresh(now = new Date()) {
  const next = new Date(now);
  next.setUTCHours(REFRESH_UTC_HOUR, 0, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next - now;
}

let scheduled = false;
export function scheduleNightlyRefresh(getBrowser) {
  if (scheduled) return;
  scheduled = true;
  const tick = () => {
    refreshBoard(getBrowser).finally(() => setTimeout(tick, msUntilNextRefresh()));
  };
  setTimeout(tick, msUntilNextRefresh());
  // First start with nothing stored: read once now rather than wait for midnight.
  loadStored().then((b) => {
    if (!b) refreshBoard(getBrowser);
  });
}

// models: [{ id, name, created }] from OpenRouter.
export async function resolvePool(models, { getBrowser, text } = {}) {
  let use = text ? { text, source: "given", readAt: new Date().toISOString() } : await loadStored();
  if (!use && !text) {
    await refreshBoard(getBrowser);
    use = board;
  }
  let boardText = use?.text || "";
  let pool = use ? buildPool(boardText, models) : [];
  let source = use ? `${use.source}, read ${use.readAt.slice(0, 10)}` : "";
  if (pool.length < 3) {
    boardText = SNAPSHOT.names.join("\n");
    pool = buildPool(boardText, models);
    source = `built-in snapshot of ${SNAPSHOT.date}${use ? " (the stored board matched too few models)" : " (no board read yet)"}`;
  }
  return {
    pool,
    prospectPool: budgetPool(boardText, models),
    openPool: openPool(boardText, models),
    prospectMaxCost: PROSPECT_MAX_DESIGN_COST,
    source,
    leaderboard: LEADERBOARD_URL,
    nextRefresh: new Date(Date.now() + msUntilNextRefresh()).toISOString(),
    lastAttempt,
  };
}

// Fisher-Yates on a copy; the random fallback when nothing argues for a pick.
export function pickRandom(list, n, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}
