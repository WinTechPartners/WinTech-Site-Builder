// The URL-to-redesign pipeline, run as a background job so a three-model build
// (which can take many minutes) survives the browser tab closing.
//
//   1. Read the site      crawl.js, real browser, hidden content included
//   2. Identify + inventory  analyst model -> industry, keyword, every content item
//   3. Research           analyst model with web search -> industry best practices
//   4. Build x3           three design models in parallel, Steve's brief verbatim
//   5. Demo-gate          links absolutised, "this is a demo" popup injected
//   6. Audit x3           machine check + model-written content audit per option
//   7. Thumbnails         a screenshot of each option after its opening plays
//
// Everything is written to disk under PUBLISH_DIR/redesigns/<id>/ so results
// and their public links outlive a restart.
import { audienceOf, HS_DEMO_MESSAGE } from "./homeservice.js";
import fs from "node:fs/promises";
import fssync from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { crawlSite, crawlForPrompt, getBrowser, normalizeUrl, lastBrowserError } from "./crawl.js";
import { layoutCheck, layoutProblems, qaPrompt, repairPrompt } from "./qa.js";
import { analystPrompt, researchPrompt, designPrompt, auditPrompt, selectionPrompt, rationalePrompt, praisePrompt, OPTION_LABELS, MAX_GENERATED } from "./prompts.js";
import * as cheerio from "cheerio";
import { pickRandom } from "./models.js";
import { readPublicProfile, summarizePublic, publicForPrompt } from "./social.js";
import { prepareDemo } from "./demo-gate.js";
import { machineCheck, summarizeCheck } from "./verify.js";
import { generateImages } from "../media.js";

const ROOT = path.join(process.env.PUBLISH_DIR || path.join(process.cwd(), "published"), "redesigns");
const MAX_RUNNING = Number(process.env.REDESIGN_MAX_RUNNING || 2);
const ID = /^[a-z0-9][a-z0-9-]{2,80}$/;

const jobs = new Map(); // id -> job (in memory while running; disk is the record)
const queue = [];
let running = 0;

const dirFor = (id) => path.join(ROOT, id);
const letter = (i) => "abcdefg"[i];

export function validJobId(id) {
  return ID.test(String(id || ""));
}

async function save(job) {
  await fs.mkdir(dirFor(job.id), { recursive: true });
  const tmp = path.join(dirFor(job.id), "job.json.tmp");
  await fs.writeFile(tmp, JSON.stringify(job, null, 1));
  await fs.rename(tmp, path.join(dirFor(job.id), "job.json"));
}

export async function readJob(id) {
  if (!validJobId(id)) return null;
  if (jobs.has(id)) return jobs.get(id);
  try {
    return JSON.parse(await fs.readFile(path.join(dirFor(id), "job.json"), "utf8"));
  } catch {
    return null;
  }
}

export async function readJobFile(id, name) {
  if (!validJobId(id) || !/^[a-z0-9.-]+$/.test(name)) return null;
  try {
    return await fs.readFile(path.join(dirFor(id), name));
  } catch {
    return null;
  }
}

// Public demo links use a random 10-character slug, never the client's name.
const SLUG_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";
export function newSlug() {
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (b) => SLUG_CHARS[b % SLUG_CHARS.length]).join("");
}
export const validSlug = (s) => /^[a-z0-9]{10}$/.test(String(s || ""));
const slugIndex = new Map();
async function indexSlugs({ assign = false } = {}) {
  let names = [];
  try {
    names = await fs.readdir(ROOT);
  } catch {
    return;
  }
  for (const name of names) {
    const job = await readJob(name);
    if (!job) continue;
    if (!job.slug && assign && !jobs.has(job.id)) {
      job.slug = newSlug();
      await save(job);
    }
    if (job.slug) slugIndex.set(job.slug, job.id);
  }
}
// Gives every saved job a slug; run once at startup, before any job runs.
export async function ensureSlugs() {
  await indexSlugs({ assign: true });
}
export async function jobIdForSlug(slug) {
  if (!validSlug(slug)) return null;
  if (!slugIndex.has(slug)) await indexSlugs();
  return slugIndex.get(slug) || null;
}

export async function listJobs() {
  let names = [];
  try {
    names = await fs.readdir(ROOT);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    const job = await readJob(name);
    if (!job) continue;
    out.push({
      id: job.id,
      url: job.url,
      business: job.analysis?.business_name || "",
      industry: job.analysis?.industry || "",
      status: job.status,
      createdAt: job.createdAt,
      options: (job.options || []).map((o) => ({ label: o.label, family: o.family, status: o.status })),
      selection: job.selection?.method || "",
      mode: job.mode || "premium",
      audience: audienceOf(job.audience),
      cost: job.cost || 0,
      slug: job.slug || "",
      gallery: job.gallery || {},
      done: (job.options || []).filter((o) => o.status === "done").map((o) => ({ key: o.key, thumb: !!o.hasThumb })),
      hasOriginal: !!job.crawl?.hasScreenshot,
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Showcase settings per run: shown in the public gallery, and whether its
// thumbnails link through to the previews. Unset means the app default.
export async function setGallery(id, { show, link }) {
  const job = jobs.get(id) || (await readJob(id));
  if (!job) return null;
  job.gallery = { ...(job.gallery || {}) };
  if (typeof show === "boolean") job.gallery.show = show;
  if (typeof link === "boolean") job.gallery.link = link;
  await save(job);
  return job.gallery;
}

export async function deleteJob(id) {
  if (!validJobId(id)) return false;
  const job = await readJob(id);
  if (!job || job.status === "running" || job.status === "queued") return false;
  await fs.rm(dirFor(id), { recursive: true, force: true });
  jobs.delete(id);
  return true;
}

// Jobs that were mid-run when the process stopped cannot resume.
export async function recoverInterrupted() {
  let names = [];
  try {
    names = await fs.readdir(ROOT);
  } catch {
    return;
  }
  for (const name of names) {
    const job = await readJob(name);
    if (job && (job.status === "running" || job.status === "queued")) {
      job.status = "failed";
      job.error = "The server restarted while this redesign was running. Start it again.";
      for (const o of job.options || []) if (o.status !== "done") o.status = "failed";
      await save(job);
    }
  }
}

// pool: the resolved families with a model on this account (resolveFamilies).
// designModels: optional manual override of exactly three { family, modelId }.
// deps: { client: () => OpenAI, describe }
export async function startJob({ url, pool, poolSource, designModels, analystModel, mode, all, audience, lead }, deps) {
  const normalized = normalizeUrl(url);
  const available = (pool || []).filter((f) => f.modelId);
  if (designModels && designModels.length && designModels.length !== 3) {
    throw new Error("Choose exactly three models, or let the app choose.");
  }
  if (!designModels?.length && available.length < 3) {
    throw new Error(
      `Only ${available.length} of the WebDev leaderboard's top models are available on this OpenRouter account (${available.map((f) => f.label).join(", ") || "none"}). Three are needed.`
    );
  }
  const host = new URL(normalized).hostname.replace(/^www\./, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const id = `${host}-${crypto.randomBytes(3).toString("hex")}`.slice(0, 80);
  const job = {
    id,
    slug: newSlug(),
    url: normalized,
    createdAt: new Date().toISOString(),
    status: "queued",
    step: "Waiting to start",
    log: [],
    mode: mode === "premium" || mode === "open" ? mode : "prospect",
    audience: audienceOf(audience),
    lead: lead || null,
    buildAll: !!all,
    cost: 0,
    analystModel,
    pool: available,
    poolSource: poolSource || null,
    manualModels: designModels?.length ? designModels : null,
    selection: null,
    analysis: null,
    research: "",
    crawl: null,
    options: [],
  };
  jobs.set(id, job);
  slugIndex.set(job.slug, id);
  await save(job);
  queue.push(() => run(job, deps));
  pump();
  return job;
}

function makeOptions(picks) {
  return picks.map((p, i) => ({
    key: letter(i),
    label: OPTION_LABELS[i],
    family: p.family,
    modelId: p.modelId,
    reason: p.reason || "",
    status: "waiting",
    error: "",
    check: null,
    checkSummary: "",
    audit: "pending",
    seconds: 0,
  }));
}

// Chooses three models for this site now that everything about it is known.
async function chooseModels(job, deps) {
  if (job.buildAll) {
    const every = job.pool.slice(0, 7);
    job.selection = {
      method: "all",
      rationale: `Every model in the pool builds one, so they can be compared on the same site (${every.length} models).`,
      picks: every.map((f) => ({ family: f.key, reason: "Comparison run." })),
    };
    return every.map((f) => ({ family: f.label, modelId: f.modelId, reason: "Comparison run." }));
  }
  if (job.manualModels) {
    job.selection = { method: "manual", rationale: "Chosen by hand when the redesign was started.", picks: job.manualModels };
    return job.manualModels.map((m) => ({ ...m, reason: "Chosen by hand." }));
  }
  const pool = job.pool;
  const byKey = new Map(pool.map((f) => [f.key, f]));
  let decided = null;
  try {
    const { text } = await complete(deps, {
      job,
      model: job.analystModel,
      prompt: selectionPrompt({ analysis: job.analysis, research: job.research, pool, mode: job.mode, audience: job.audience }),
      maxTokens: 4000,
      effort: "medium",
    });
    decided = parseJson(text);
  } catch (err) {
    note(job, `Model choice could not be reasoned (${err.message}); drawing at random.`);
  }
  const picks = (decided?.picks || [])
    .filter((p, i, a) => byKey.has(p.family) && a.findIndex((q) => q.family === p.family) === i)
    .slice(0, 3);
  if (decided?.clear_preference && picks.length === 3) {
    job.selection = { method: "reasoned", rationale: decided.rationale || "", picks };
    return picks.map((p) => ({ family: byKey.get(p.family).label, modelId: byKey.get(p.family).modelId, reason: p.reason }));
  }
  const random = pickRandom(pool, 3);
  job.selection = {
    method: "random",
    rationale:
      (decided?.rationale ? decided.rationale + " " : "") +
      "No clear reason to prefer particular models for this site, so three were drawn at random.",
    picks: random.map((f) => ({ family: f.key, reason: "Drawn at random." })),
  };
  return random.map((f) => ({ family: f.label, modelId: f.modelId, reason: "Drawn at random." }));
}

function pump() {
  while (running < MAX_RUNNING && queue.length) {
    const task = queue.shift();
    running++;
    task().finally(() => {
      running--;
      pump();
    });
  }
}

function note(job, msg) {
  job.log.push({ t: new Date().toISOString(), msg });
  if (job.log.length > 300) job.log.splice(0, job.log.length - 300);
}

const round4 = (n) => Math.round(n * 10000) / 10000;

// One streamed completion, collected. Streaming keeps long generations from
// tripping idle timeouts between OpenRouter and the model provider.
async function complete(deps, { model, prompt, maxTokens, effort, image, images, onProgress, job, opt }) {
  const pics = [...(image ? [image] : []), ...(images || [])];
  const content = pics.length
    ? [{ type: "text", text: prompt }, ...pics.map((b64) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } }))]
    : prompt;
  const base = { model, max_tokens: maxTokens, stream: true, usage: { include: true }, messages: [{ role: "user", content }] };
  const attempts = effort ? [{ ...base, reasoning: { effort } }, base] : [base];
  let lastErr;
  for (const params of attempts) {
    try {
      const stream = await deps.client().chat.completions.create(params, { timeout: 45 * 60 * 1000 });
      let text = "";
      let thinking = 0;
      let finish = null;
      for await (const chunk of stream) {
        const c = chunk.choices?.[0];
        if (c?.delta?.content) text += c.delta.content;
        const r = c?.delta?.reasoning || c?.delta?.reasoning_content;
        if (r) thinking += r.length;
        if (c?.finish_reason) finish = c.finish_reason;
        // OpenRouter reports what the call cost in the last chunk.
        const cost = Number(chunk.usage?.cost);
        if (cost > 0) {
          if (job) job.cost = round4((job.cost || 0) + cost);
          if (opt) opt.cost = round4((opt.cost || 0) + cost);
        }
        if (onProgress && (c?.delta?.content || r)) onProgress({ chars: text.length, thinking });
      }
      if (!text.trim()) {
        const why =
          finish === "length"
            ? "it used its whole token budget thinking and wrote nothing"
            : finish === "content_filter"
              ? "the provider's content filter stopped it"
              : thinking
                ? `it thought (${Math.round(thinking / 1000)}k characters) but wrote nothing; finish reason ${finish || "none"}`
                : `the stream ended with no text; finish reason ${finish || "none"}`;
        const e = new Error(`The model returned an empty response (${why}).`);
        e.empty = true;
        throw e;
      }
      return { text, finish };
    } catch (err) {
      lastErr = err;
      // Only retry without the reasoning setting when the request itself was refused.
      if (!(err?.status === 400 && params.reasoning)) throw err;
    }
  }
  throw lastErr;
}

function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the reply.");
  return JSON.parse(text.slice(start, end + 1));
}

export function extractHtmlDocument(raw) {
  let text = String(raw || "").trim();
  const fence = text.match(/```(?:html)?\s*\n([\s\S]*?)```/i);
  if (fence && /<html[\s>]/i.test(fence[1])) text = fence[1].trim();
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start < 0) return "";
  text = text.slice(start);
  const end = text.toLowerCase().lastIndexOf("</html>");
  if (end >= 0) text = text.slice(0, end + 7);
  else text += "\n</body></html>";
  return text;
}

// Renders the page as a visitor would, lets the opening sequence play, then
// measures how much text is actually visible (not hidden, not transparent)
// and saves a thumbnail. visibleChars is null when no browser is available.
export const MIN_VISIBLE_CHARS = Number(process.env.REDESIGN_MIN_VISIBLE_CHARS || 200);
async function renderCheck(html, file) {
  let ctx;
  try {
    const browser = await getBrowser();
    if (!browser) return { visibleChars: null, thumb: false };
    ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 160)));
    await page.setContent(html, { waitUntil: "load", timeout: 30000 }).catch(() => {});
    // Let the opening sequence play before measuring and capturing.
    await page.waitForTimeout(Number(process.env.REDESIGN_THUMB_WAIT_MS || 6000));
    const visibleChars = await page
      .evaluate(() => {
        const shown = (el) => {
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
        let n = 0;
        const walk = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          const txt = t.nodeValue.trim();
          if (!txt || !t.parentElement || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(t.parentElement.tagName)) continue;
          if (shown(t.parentElement)) n += txt.length;
        }
        return n;
      })
      .catch(() => 0);
    let thumb = false;
    try {
      await fs.writeFile(file, await page.screenshot({ type: "jpeg", quality: 72 }));
      thumb = true;
    } catch {}
    return { visibleChars, thumb, errors };
  } catch {
    return { visibleChars: null, thumb: false };
  } finally {
    await ctx?.close().catch(() => {});
  }
}

async function runQa(job, opt, raw, deps) {
  const check = await layoutCheck(prepareDemo(raw, job.url));
  if (!check) return null;
  const problems = layoutProblems(check);
  const measured = Object.fromEntries(
    Object.entries(check).map(([k, v]) => [k, v.metrics && { overflowX: v.metrics.overflowX, crampedCount: v.metrics.crampedCount, lowContrastCount: v.metrics.lowContrastCount, cramped: v.metrics.cramped.slice(0, 3), lowContrast: v.metrics.lowContrast.slice(0, 3) }])
  );
  let review = null;
  try {
    const { text } = await complete(deps, {
      job,
      opt,
      model: job.analystModel,
      prompt: qaPrompt({ business: job.analysis?.business_name || job.url, optionLabel: opt.label, measured, audience: job.audience }),
      images: [...(check.desktop?.shots || []), ...(check.mobile?.shots || [])],
      maxTokens: 6000,
      effort: "medium",
    });
    review = parseJson(text);
  } catch (err) {
    review = { pass: null, issues: [], error: err.message };
  }
  const high = (review.issues || []).filter((i) => i.severity === "high");
  const all = [...problems, ...high.map((i) => `${i.view === "both" ? "" : `On ${i.view}, `}${i.where}: ${i.problem}${i.fix ? ` Fix: ${i.fix}` : ""}`)];
  return {
    passed: all.length === 0,
    problems: all,
    measured,
    issues: (review.issues || []).slice(0, 12),
    reviewError: review.error || "",
  };
}

async function qaAndRepair(job, opt, raw, { deps, say, dir }) {
  opt.phase = "qa";
  await say(null, `${opt.label}: QA is checking the layout on desktop and phone...`);
  let qa = await runQa(job, opt, raw, deps);
  if (!qa) {
    opt.qa = { passed: null, note: "No browser available, so the layout could not be checked." };
    return raw;
  }
  const first = qa;
  const rounds = Number(process.env.REDESIGN_QA_REPAIRS || 2);
  for (let round = 1; round <= rounds && !qa.passed; round++) {
    await say(null, `${opt.label}: QA found ${qa.problems.length} problem(s): ${qa.problems.map((p) => p.split(". ")[0]).join("; ")}. Asking ${opt.family} to fix them (round ${round} of ${rounds})...`);
    opt.phase = "repairing";
    try {
      const { text, finish } = await complete(deps, {
        job,
        opt,
        model: opt.modelId,
        prompt: repairPrompt({ html: raw, problems: qa.problems, optionLabel: opt.label }),
        maxTokens: Number(process.env.REDESIGN_MAX_TOKENS || 64000),
        effort: "medium",
      });
      const fixed = extractHtmlDocument(text);
      const bad = unusable(text, finish, fixed, job.analysis);
      if (bad) throw new Error(bad);
      const shot = await renderCheck(prepareDemo(fixed, job.url), path.join(dir, `thumb-${opt.key}.jpg`));
      if (shot.visibleChars != null && shot.visibleChars < MIN_VISIBLE_CHARS) throw new Error("the repaired page renders blank");
      opt.hasThumb = shot.thumb || opt.hasThumb;
      opt.phase = "qa";
      const after = await runQa(job, opt, fixed, deps);
      // Keep the repair unless it made things worse.
      if (!after || after.problems.length <= qa.problems.length) {
        raw = fixed;
        qa = after || qa;
        qa.repaired = true;
      } else break;
    } catch (err) {
      note(job, `${opt.label}: the QA repair did not work (${err.message}); keeping the page as built.`);
      break;
    }
  }
  opt.qa = {
    passed: qa.passed,
    repaired: !!qa.repaired,
    problemsFound: first.problems,
    problemsLeft: qa.passed ? [] : qa.problems,
    issues: qa.issues,
    reviewError: qa.reviewError,
  };
  await say(
    null,
    qa.passed
      ? `${opt.label}: QA passed${qa.repaired ? ` after fixing ${first.problems.length} problem(s)` : ""}.`
      : `${opt.label}: QA still sees ${qa.problems.length} problem(s) after ${rounds} repair round(s); shown on the option for review.`
  );
  return raw;
}

// Pictures the design asked for that the client does not have: each
// <img data-generate="..."> without a src is made with Runware, saved with the
// job and served from /r/<id>/<key>/img/<n>.webp. Without a key, or when a
// picture fails, the empty <img> is removed so nothing shows broken.
const origin = () => (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 8787}`).replace(/\/$/, "");
async function fillGeneratedImages(job, opt, raw, { say, dir }) {
  const $ = cheerio.load(raw, { decodeEntities: false });
  const wanted = $("img[data-generate]").filter((_, el) => !$(el).attr("src"));
  if (!wanted.length) return raw;
  opt.generated = opt.generated || [];
  const room = Math.max(0, MAX_GENERATED - opt.generated.length);
  const els = wanted.toArray();
  const items = els.slice(0, room).map((el, i) => ({
    id: String(opt.generated.length + i + 1),
    prompt: `${$(el).attr("data-generate")}. Photorealistic, natural light, no text, no logos, no watermarks, no readable signs.`,
    aspect: $(el).attr("data-aspect") || "16:9",
    alt: $(el).attr("alt") || "",
  }));
  const apiKey = process.env.RUNWARE_API_KEY;
  let made = new Map();
  if (items.length && apiKey) {
    opt.phase = "pictures";
    await say(null, `${opt.label}: creating ${items.length} picture(s) the design needs that the client's site doesn't have...`);
    try {
      const { results, cost } = await generateImages(items, { apiKey, model: process.env.REDESIGN_IMAGE_MODEL_ID || undefined });
      if (cost) {
        job.cost = (job.cost || 0) + cost;
        opt.cost = (opt.cost || 0) + cost;
      }
      for (const r of results) {
        const resp = await fetch(r.url);
        if (!resp.ok) continue;
        const buf = Buffer.from(await resp.arrayBuffer());
        await fs.writeFile(path.join(dir, `gen-${opt.key}-${r.id}.webp`), buf);
        made.set(r.id, `${origin()}/r/${job.id}/${opt.key}/img/${r.id}.webp`);
      }
    } catch (err) {
      note(job, `${opt.label}: could not create pictures (${err.message}); those spots were left out.`);
    }
  } else if (items.length) {
    note(job, `${opt.label}: the design asked for ${items.length} picture(s), but no Runware key is set, so they were left out.`);
  }
  els.forEach((el, i) => {
    const item = items[i];
    const url = item && made.get(item.id);
    if (url) {
      $(el).attr("src", url).attr("data-generated", "true").removeAttr("data-generate");
      opt.generated.push({ n: Number(item.id), alt: item.alt, prompt: item.prompt.slice(0, 300) });
    } else {
      $(el).remove();
    }
  });
  opt.phase = "";
  return $.html();
}

// Reasons a reply is not a usable page, or "" when it is.
function unusable(text, finish, raw, analysis) {
  if (!raw) return "The reply did not contain an HTML document.";
  const closed = /<\/html>/i.test(text);
  if (finish === "length" && !closed) return "The page was cut off at the length limit before it was finished.";
  const items = (analysis?.inventory || []).length;
  if (items >= 10) {
    const c = machineCheck(raw, analysis);
    const checkable = c.found + c.missingCount;
    if (checkable >= 10 && c.found / checkable < 0.3) return `The page holds only ${c.found} of ${checkable} checkable content items, so it is not a finished page.`;
  }
  return "";
}

async function run(job, deps) {
  const say = async (step, msg) => {
    if (step) job.step = step;
    if (msg) note(job, msg);
    await save(job).catch(() => {});
  };
  const fail = async (msg) => {
    job.status = "failed";
    job.error = msg;
    await say("Failed", msg);
  };

  job.status = "running";
  try {
    // 1. Read the site.
    if (job.poolSource) {
      note(job, `Model pool: top ${job.pool.length} of the WebDev leaderboard (${job.poolSource.source}): ${job.pool.map((f) => `#${f.rank} ${f.label}`).join(", ")}.`);
    }
    await say("Reading the site", `Reading ${job.url}`);
    const crawl = await crawlSite(job.url, { onNote: (m) => note(job, m) });
    const crawlJson = crawlForPrompt(crawl);
    await fs.writeFile(path.join(dirFor(job.id), "crawl.json"), crawlJson);
    if (crawl.screenshot) {
      await fs.writeFile(path.join(dirFor(job.id), "original.jpg"), Buffer.from(crawl.screenshot, "base64"));
    }
    job.crawl = {
      method: crawl.method,
      title: crawl.title,
      finalUrl: crawl.finalUrl,
      links: crawl.links.length,
      images: crawl.images.length,
      hiddenBlocks: crawl.hiddenBlocks.length,
      innerPages: crawl.innerPages.map((p) => p.url),
      contacts: crawl.contacts,
      hasScreenshot: !!crawl.screenshot,
    };
    if (crawl.method === "fetch") note(job, `Read without a browser (${lastBrowserError() || "browser read failed"}); script-rendered and hidden content may be missing.`);
    await say(null, `Read ${crawl.links.length} links, ${crawl.hiddenBlocks.length} hidden blocks and ${crawl.innerPages.length} inner pages (${crawl.method}).`);
    if (!crawl.innerPages.length) note(job, "No other pages of this site are linked from the home page (a one-page site, or its links are all #anchors), so only the home page was read.");

    // 2. Industry and inventory.
    await say("Identifying the industry and taking inventory", "Building the content inventory...");
    let analysis;
    for (let attempt = 1; attempt <= 2 && !analysis; attempt++) {
      const { text } = await complete(deps, {
        job,
        model: job.analystModel,
        prompt: analystPrompt(crawlJson),
        maxTokens: 32000,
        effort: job.mode === "premium" ? "high" : "medium",
        image: crawl.screenshot,
      });
      try {
        analysis = parseJson(text);
      } catch (err) {
        if (attempt === 2) throw new Error(`The inventory was not valid JSON: ${err.message}`);
        note(job, "Inventory reply was not valid JSON; asking again...");
      }
    }
    analysis.inventory = (analysis.inventory || []).map((it, i) => ({
      ...it,
      id: it.id || `C${String(i + 1).padStart(2, "0")}`,
    }));
    job.analysis = analysis;
    await say(null, `${analysis.business_name}: ${analysis.industry}. ${analysis.inventory.length} content items inventoried.`);

    // 3a. Public profiles (Google reviews, social), alongside the research.
    note(job, "Reading Google reviews and the social profiles the site links to...");
    const publicRead = readPublicProfile({ crawl, analysis })
      .then(async (pub) => {
        job.publicData = pub;
        job.publicSummary = summarizePublic(pub);
        note(job, `Public profiles: ${job.publicSummary}.`);
        await fs.writeFile(path.join(dirFor(job.id), "public.json"), JSON.stringify(pub, null, 1)).catch(() => {});
      })
      .catch((err) => note(job, `Public profiles could not be read (${err.message}).`));

    // 3. Research.
    await say("Researching industry best practices", "Researching what wins in this industry...");
    let research = "";
    for (const m of [`${job.analystModel}:online`, job.analystModel]) {
      try {
        research = (await complete(deps, { job, model: m, prompt: researchPrompt(analysis, job.audience), maxTokens: 8000 })).text;
        if (m.endsWith(":online")) note(job, "Research used live web search.");
        else note(job, "Web search unavailable; research is from the model's own knowledge.");
        break;
      } catch (err) {
        if (!m.endsWith(":online")) throw err;
      }
    }
    job.research = research;
    await publicRead;
    await fs.writeFile(path.join(dirFor(job.id), "research.md"), research);
    await say(null, "Research done.");

    // 3b. Now that the site, industry, region and best practices are known,
    // decide which three models should design it.
    await say("Choosing three models for this site", "Choosing the three models best suited to this site...");
    job.options = makeOptions(await chooseModels(job, deps));
    await say(
      null,
      `${job.selection.method === "random" ? "Random draw" : job.selection.method === "manual" ? "Manual choice" : job.selection.method === "all" ? "All of the pool" : "Chose"}: ${job.options
        .map((o) => `${o.label} = ${o.family} (${o.modelId})`)
        .join(", ")}. ${job.selection.rationale}`
    );

    // 4-7. Three builds in parallel, each audited as soon as it lands.
    await say("Designing three options", `${job.options.length} models are designing in parallel. This usually takes several minutes.`);
    await Promise.all(job.options.map((opt) => buildOption(job, opt, { crawlJson, deps, say })));

    const ok = job.options.filter((o) => o.status === "done").length;
    if (!ok) return fail("None of the models produced a usable page. " + job.options.map((o) => `${o.label}: ${o.error}`).join(" "));
    job.status = "done";
    job.finishedAt = new Date().toISOString();
    await say("Done", `${ok} of ${job.options.length} options ready.`);
  } catch (err) {
    await fail(deps.describe ? deps.describe(err) : err.message);
  } finally {
    jobs.delete(job.id);
  }
}

async function buildOption(job, opt, { crawlJson, deps, say }) {
  const started = Date.now();
  const dir = dirFor(job.id);
  try {
    opt.status = "designing";
    opt.startedAt = new Date(started).toISOString();
    opt.error = "";
    await say(null, `${opt.label}: ${opt.modelId} is designing...`);
    const prompt = designPrompt({
      audience: job.audience,
      url: job.url,
      analysis: job.analysis,
      research: job.research,
      crawlJson,
      optionLabel: opt.label,
      optionCount: job.options.length,
      publicJson: publicForPrompt(job.publicData),
    });
    let lastSave = 0;
    const onProgress = ({ chars, thinking }) => {
      opt.chars = chars;
      opt.thinking = thinking;
      opt.phase = chars ? "writing" : "thinking";
      if (Date.now() - lastSave > 4000) {
        lastSave = Date.now();
        save(job).catch(() => {});
      }
    };
    // Up to three tries: the chosen model at high effort, the same model with
    // no reasoning setting, then a pool model not already used by this job.
    const attempts = [
      { model: opt.modelId, effort: "high" },
      { model: opt.modelId, effort: null },
    ];
    const used = new Set(job.options.map((o) => o.modelId));
    const spare = (job.pool || []).find((f) => !used.has(f.modelId));
    if (spare) attempts.push({ model: spare.modelId, effort: attempts[0].effort, family: spare.label });
    let text = "";
    let finish = null;
    let raw = "";
    let lastErr = null;
    for (let i = 0; i < attempts.length && !raw; i++) {
      const a = attempts[i];
      if (i > 0) {
        if (a.family) {
          await say(null, `${opt.label}: ${opt.family} failed twice (${lastErr?.message}). Falling back to ${a.family}.`);
          opt.fallbackFrom = opt.family;
          opt.family = a.family;
          opt.modelId = a.model;
        } else {
          await say(null, `${opt.label}: ${lastErr?.message} Trying ${opt.modelId} again without the reasoning setting...`);
        }
        opt.chars = 0;
        opt.thinking = 0;
      }
      try {
        const again = lastErr
          ? `\n\nA previous attempt at this page failed: ${lastErr.message} Avoid that: keep the CSS and scripts compact so the whole document fits, close every tag through </html>, and make sure all content is visible even if an animation or script fails.`
          : "";
        ({ text, finish } = await complete(deps, { job, opt, model: a.model, prompt: prompt + again, maxTokens: Number(process.env.REDESIGN_MAX_TOKENS || 64000), effort: a.effort, onProgress }));
        raw = extractHtmlDocument(text);
        const bad = unusable(text, finish, raw, job.analysis);
        if (bad) {
          raw = "";
          throw new Error(bad);
        }
        // A page that renders blank (a script error, or an intro that never
        // reveals the content) is not Ready either.
        opt.phase = "checking";
        const shot = await renderCheck(prepareDemo(raw, job.url), path.join(dir, `thumb-${opt.key}.jpg`));
        opt.hasThumb = shot.thumb;
        opt.visibleChars = shot.visibleChars;
        if (shot.visibleChars != null && shot.visibleChars < MIN_VISIBLE_CHARS) {
          raw = "";
          throw new Error(
            `The page renders blank after its opening (${shot.visibleChars} characters visible${shot.errors?.length ? `; script error: ${shot.errors[0]}` : ""}).`
          );
        }
      } catch (err) {
        lastErr = err;
        // Billing and auth problems will not get better by retrying.
        if (err?.status === 401 || err?.status === 402) throw err;
      }
    }
    if (!raw) throw lastErr || new Error("The reply did not contain an HTML document.");
    raw = await fillGeneratedImages(job, opt, raw, { say, dir });
    // QA: measure the layout on desktop and phone, have a vision model review
    // the screenshots, and send real defects back to the design model once.
    if (process.env.REDESIGN_QA !== "off") raw = await qaAndRepair(job, opt, raw, { deps, say, dir });
    raw = await fillGeneratedImages(job, opt, raw, { say, dir });
    opt.phase = "";
    const concept = (raw.match(/<!--\s*Option [A-G]:\s*([\s\S]*?)-->/i) || [])[1];
    opt.concept = (concept || "").trim().slice(0, 300);

    const demo = prepareDemo(raw, job.url, job.audience === "homeservice" ? HS_DEMO_MESSAGE : undefined);
    await fs.writeFile(path.join(dir, `option-${opt.key}.raw.html`), raw);
    await fs.writeFile(path.join(dir, `option-${opt.key}.html`), demo);
    opt.htmlBytes = Buffer.byteLength(demo);
    opt.status = "auditing";
    await say(null, `${opt.label}: page built (${Math.round(opt.htmlBytes / 1024)} KB). Auditing content...`);

    opt.check = machineCheck(raw, job.analysis);
    opt.checkSummary = summarizeCheck(opt.check);
    opt.imagesReused = await countImagesReused(job.id, raw).catch(() => null);
    try {
      const { text: audit } = await complete(deps, {
        job,
        opt,
        model: job.analystModel,
        prompt: auditPrompt({
          audience: job.audience,
          url: job.url,
          analysis: job.analysis,
          html: raw,
          machineCheck: { ...opt.check, items: undefined },
          optionLabel: opt.label,
          modelName: opt.modelId,
          publicJson: publicForPrompt(job.publicData),
        }),
        maxTokens: 24000,
        effort: job.mode === "premium" ? "high" : "medium",
      });
      const header = `> Automated check: ${opt.checkSummary}\n\n`;
      await fs.writeFile(path.join(dir, `audit-${opt.key}.md`), header + audit.trim() + "\n");
      opt.audit = "done";
      const line = audit.match(/(\d+)\s+of\s+(\d+)\s+placed[^\n]*/i);
      opt.selfCheck = line ? line[0].trim() : "";
    } catch (err) {
      opt.audit = "failed";
      opt.auditError = deps.describe ? deps.describe(err) : err.message;
    }

    await writeRationale(job, opt, raw, deps);
    opt.status = "done";
    opt.seconds = Math.round((Date.now() - started) / 1000);
    await say(null, `${opt.label}: done in ${Math.round(opt.seconds / 60)} min. ${opt.selfCheck || opt.checkSummary}`);
  } catch (err) {
    opt.status = "failed";
    opt.error = deps.describe ? deps.describe(err) : err.message;
    opt.seconds = Math.round((Date.now() - started) / 1000);
    await say(null, `${opt.label} (${opt.modelId}) failed: ${opt.error}`);
  }
}

// How many of the original site's images the new page uses.
async function countImagesReused(id, raw) {
  const crawl = JSON.parse(await fs.readFile(path.join(dirFor(id), "crawl.json"), "utf8"));
  const srcs = [...new Set((crawl.images || []).map((i) => (typeof i === "string" ? i : i.src)).filter(Boolean))];
  const base = (u) => String(u).split("?")[0].split("/").pop();
  const used = srcs.filter((s) => raw.includes(s) || (base(s).length > 6 && raw.includes(base(s))));
  return { used: used.length, available: srcs.length };
}

const pageTextOf = (html) => {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg").remove();
  return $("body").text().replace(/\s+/g, " ").trim();
};

// The client-page notes on why this direction was made for this business.
export const RATIONALE_VERSION = 2;
async function writeRationale(job, opt, raw, deps) {
  try {
    const { text } = await complete(deps, {
      job,
      opt,
      model: job.analystModel,
      prompt: rationalePrompt({ analysis: job.analysis, research: job.research, concept: opt.concept, pageText: pageTextOf(raw), publicJson: publicForPrompt(job.publicData), imagesReused: opt.imagesReused, generated: opt.generated, audience: job.audience }),
      maxTokens: 5000,
      effort: "medium",
    });
    opt.rationale = text.trim().replace(/^["']|["']$/g, "").slice(0, 5000);
    opt.rationaleVersion = RATIONALE_VERSION;
  } catch (err) {
    note(job, `${opt.label}: could not write the explanation for the client page (${err.message}).`);
  }
}

// Fills in client-page explanations for options built before they existed.
const backfilling = new Set();
export function backfillRationales(id, deps) {
  if (backfilling.has(id) || jobs.has(id)) return;
  backfilling.add(id);
  (async () => {
    const job = await readJob(id);
    if (!job?.analysis) return;
    let changed = false;
    if (!job.praise) {
      try {
        const { text } = await complete(deps, { job, model: job.analystModel, prompt: praisePrompt({ analysis: job.analysis, publicJson: publicForPrompt(job.publicData) }), maxTokens: 1500, effort: "medium" });
        job.praise = text.trim().replace(/^["']|["']$/g, "").slice(0, 600);
        changed = !!job.praise;
      } catch {}
    }
    for (const opt of job.options.filter((o) => o.status === "done" && (o.rationaleVersion || 1) < RATIONALE_VERSION)) {
      const raw = await fs.readFile(path.join(dirFor(id), `option-${opt.key}.raw.html`), "utf8").catch(() => "");
      if (!raw) continue;
      await writeRationale(job, opt, raw, deps);
      changed = changed || opt.rationaleVersion === RATIONALE_VERSION;
    }
    if (changed && !jobs.has(id)) await save(job);
  })()
    .catch(() => {})
    .finally(() => backfilling.delete(id));
}

// Builds one failed option again, using what the job already learned.
export async function retryOption(id, key, deps) {
  if (jobs.has(id)) throw Object.assign(new Error("This redesign is still running."), { status: 409 });
  const job = await readJob(id);
  if (!job) throw Object.assign(new Error("Not found."), { status: 404 });
  const opt = (job.options || []).find((o) => o.key === key);
  if (!opt) throw Object.assign(new Error("No such option."), { status: 404 });
  if (opt.status !== "failed" && opt.status !== "done") throw Object.assign(new Error("This option is still being built."), { status: 409 });
  if (!job.analysis) throw Object.assign(new Error("This redesign failed before the site was analysed; start it again."), { status: 409 });
  const crawlJson = await fs.readFile(path.join(dirFor(id), "crawl.json"), "utf8");
  const say = async (step, msg) => {
    if (step) job.step = step;
    if (msg) note(job, msg);
    await save(job).catch(() => {});
  };
  jobs.set(id, job);
  job.status = "running";
  opt.status = "waiting";
  opt.audit = "pending";
  opt.fallbackFrom = "";
  await say("Designing three options", `${opt.label}: retrying.`);
  (async () => {
    try {
      await buildOption(job, opt, { crawlJson, deps, say });
      const ok = job.options.filter((o) => o.status === "done").length;
      job.status = ok ? "done" : "failed";
      await say(ok ? "Done" : "Failed", `${ok} of ${job.options.length} options ready.`);
    } finally {
      jobs.delete(id);
    }
  })();
  return job;
}

export function redesignRoot() {
  return ROOT;
}

export function hasAnyJobs() {
  return fssync.existsSync(ROOT);
}
