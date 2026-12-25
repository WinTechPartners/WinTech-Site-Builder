// HTTP surface for the URL-to-redesign generator.
//   /api/redesign/*  private, behind APP_PASSWORD like the rest of /api
//   /r/:id           public client page: the three options side by side
//   /r/:id/:key      public demo of one option (sandboxed, like /s/:slug)
import { resolvePool, scheduleNightlyRefresh, refreshBoard } from "./models.js";
import { getBrowser } from "./crawl.js";
import { withOffer, offerConfig } from "./demo-gate.js";
import { HOMEOWNER_STATS, HS_OFFER } from "./homeservice.js";
import { BUYER_STATS } from "./buyer-stats.js";

// Steve's own sites and test partners: never shown in the public gallery.
const DEFAULT_GALLERY_EXCLUDE = "wintechpartners.com,leadhydration.com,clearsignalsai.com,bibleforlifestages.com,getthedrix.com,harborit.com,zagtech.com";
import { startJob, retryOption, backfillRationales, RATIONALE_VERSION, ensureSlugs, jobIdForSlug, readJob, readJobFile, listJobs, deleteJob, setGallery, validJobId, recoverInterrupted } from "./jobs.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// The client never sees which model built what.
const MODEL_NAMES = /\b(claude|gpt|gemini|astra|opus|fable|sonnet|haiku|kimi|deepseek|qwen|glm|minimax|grok|llama|mistral|openai|anthropic|chatgpt|mimo|inkling|hunyuan)\b/i;

// On the demo host (demo.wintechpartners.com) the slug is the whole path,
// and nothing else of this app is reachable there.
const demoHost = () => String(process.env.REDESIGN_DEMO_HOST || "demo.wintechpartners.com").toLowerCase();
export async function demoHostGate(req, res, next) {
  const host = String(req.get("x-forwarded-host") || req.hostname || "").split(",")[0].split(":")[0].trim().toLowerCase();
  if (host !== demoHost()) return next();
  const m = req.path.match(/^\/([a-z0-9]{10})(\/.*)?$/);
  if (!m || !["GET", "HEAD"].includes(req.method)) return res.redirect(302, process.env.REDESIGN_DEMO_HOME || "https://wintechpartners.com/");
  const id = await jobIdForSlug(m[1]);
  if (!id) return res.status(404).type("text/plain").send("This preview could not be found.");
  req.publicBase = `/${m[1]}`;
  req.url = `/r/${id}${m[2] && m[2] !== "/" ? m[2] : ""}`;
  next();
}

export function registerRedesign(app, { client, getModel, origin }) {
  recoverInterrupted().catch(() => {});
  if (!process.env.REDESIGN_NO_SCHEDULE) scheduleNightlyRefresh(getBrowser);

  const describe = (err) => {
    const status = err?.status;
    const detail = err?.error?.message || err?.message || "";
    if (status === 401) return "The OpenRouter key was rejected.";
    if (status === 402) return "OpenRouter reports insufficient credits. Top up at openrouter.ai/credits.";
    if (status === 404) return `Model not found on OpenRouter. ${detail}`.trim();
    if (status === 429) return "Rate limited by OpenRouter. Try again in a moment.";
    if (status >= 500) return `OpenRouter or the model provider had a problem (${status}). ${detail}`.trim();
    return detail || "Something went wrong.";
  };

  // The top 7 WebDev leaders this account can call (models.js).
  const currentPool = async () => {
    const list = await client().models.list();
    const models = (list.data || []).map((m) => ({ id: m.id, name: m.name || m.id, created: m.created || 0, pricing: m.pricing || null }));
    return { ...(await resolvePool(models, { getBrowser })), models };
  };

  // Read the leaderboard now instead of waiting for midnight.
  app.post("/api/redesign/models/refresh", async (req, res) => {
    const attempt = await refreshBoard(getBrowser);
    const { models, ...rest } = await currentPool();
    res.status(attempt.ok ? 200 : 502).json({ ok: attempt.ok, attempt, ...rest });
  });

  app.get("/api/redesign/models", async (req, res) => {
    try {
      const { models, ...rest } = await currentPool();
      res.json({ ok: true, ...rest, analystDefault: process.env.REDESIGN_ANALYST_MODEL || "" });
    } catch (err) {
      res.status(400).json({ ok: false, error: describe(err) });
    }
  });

  app.post("/api/redesign", async (req, res) => {
    const { url, models, analystModel } = req.body || {};
    const mode = ["premium", "open"].includes(req.body?.mode) ? req.body.mode : "prospect";
    try {
      const designModels = (models || [])
        .map((m) => ({ family: String(m.family || ""), modelId: String(m.modelId || "").trim() }))
        .filter((m) => m.modelId);
      const { pool: premiumPool, prospectPool, openPool, source, leaderboard, models: all } = await currentPool();
      const pool = mode === "premium" ? premiumPool : mode === "open" ? openPool : prospectPool;
      // The analyst reads the site, researches and chooses the models. The
      // newest Claude Fable by default: it follows long, strict instructions
      // most faithfully. Falls back to the builder's own model.
      const fable = all
        .filter((m) => /^anthropic\/claude-fable-[\d.]+$/.test(m.id))
        .sort((a, b) => (b.created || 0) - (a.created || 0))[0]?.id;
      // Prospect mode reads, researches and checks with the newest Gemini Flash:
      // it sees the screenshot and costs a small fraction of Fable.
      const flash = all
        .filter((m) => /^google\/gemini-[\d.]+-flash$/.test(m.id))
        .sort((a, b) => (b.created || 0) - (a.created || 0))[0]?.id;
      const analyst = String(
        analystModel ||
          (mode !== "premium" ? process.env.REDESIGN_PROSPECT_ANALYST_MODEL || flash : "") ||
          process.env.REDESIGN_ANALYST_MODEL ||
          fable ||
          getModel() ||
          ""
      ).trim();
      if (!analyst) throw new Error("No analyst model available.");
      const job = await startJob(
        { url, pool, poolSource: { source, leaderboard }, designModels, analystModel: analyst, mode, all: mode === "open" },
        { client, describe }
      );
      res.json({ ok: true, id: job.id });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  app.get("/api/redesign", async (req, res) => {
    res.json({ ok: true, jobs: await listJobs() });
  });

  // Where client links point: the WinTech site once its /demo/ proxy is live
  // (REDESIGN_DEMO_BASE_URL), otherwise this app's own address.
  const demoBase = () => (process.env.REDESIGN_DEMO_BASE_URL || `${origin()}/demo`).replace(/\/$/, "");

  // Public showcase feed for wintechpartners.com: every finished run, newest
  // first, as thumbnails and links only. No business names or URLs.
  // Public gallery feed: one row per company (Steve, 2026-12-20): its current
  // site on the left, then its latest 3 versions across all its runs. Steve's
  // own and test domains never show. No names or URLs leave this feed.
  app.get("/public/gallery.json", async (req, res) => {
    const all = await listJobs();
    const linkDefault = process.env.REDESIGN_GALLERY_LINKS === "on";
    const excluded = (process.env.REDESIGN_GALLERY_EXCLUDE || DEFAULT_GALLERY_EXCLUDE)
      .split(",").map((d) => d.trim().toLowerCase().replace(/^www\./, "")).filter(Boolean);
    const companyOf = (url) => {
      try {
        return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
      } catch {
        return "";
      }
    };
    const groups = new Map();
    for (const j of all) {
      if (!j.slug || !j.done.length || j.gallery.show === false) continue;
      const company = companyOf(j.url);
      if (!company || excluded.some((d) => company === d || company.endsWith(`.${d}`))) continue;
      if (!groups.has(company)) groups.set(company, []);
      groups.get(company).push(j); // listJobs is newest first
    }
    const runs = [...groups.values()].map((jobs) => {
      const newest = jobs[0];
      const withOriginal = jobs.find((j) => j.hasOriginal);
      const previews = [];
      for (const j of jobs) {
        const linked = typeof j.gallery.link === "boolean" ? j.gallery.link : linkDefault;
        for (const o of j.done) {
          if (previews.length >= 3) break;
          previews.push({
            label: `Version ${previews.length + 1}`,
            href: linked ? `${demoBase()}/${j.slug}/${o.key}` : "",
            thumb: o.thumb ? `${demoBase()}/${j.slug}/${o.key}/thumb.jpg` : "",
          });
        }
        if (previews.length >= 3) break;
      }
      const linked = typeof newest.gallery.link === "boolean" ? newest.gallery.link : linkDefault;
      return {
        code: newest.slug,
        createdAt: newest.createdAt,
        industry: jobs.find((j) => j.industry)?.industry || "",
        linked,
        page: linked ? `${demoBase()}/${newest.slug}` : "",
        original: withOriginal ? `${demoBase()}/${withOriginal.slug}/original.jpg` : "",
        previews,
      };
    });
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cache-Control", "public, max-age=120");
    res.json({ runs });
  });

  // Home-service lead magnet (homeservice.wintechpartners.com): a tradesperson
  // gives their website and contact details and gets 3 home-page designs in
  // Prospect mode, home-service audience. Public, so it is capped per IP and
  // per day, and a site already being designed returns its existing page.
  const hsCors = (req, res) => {
    const allowed = (process.env.HOMESERVICE_ORIGINS || "https://homeservice.wintechpartners.com,https://www.wintechpartners.com,https://wintechpartners.com")
      .split(",").map((o) => o.trim()).filter(Boolean);
    const o = req.get("origin") || "";
    if (allowed.includes(o) || allowed.includes("*")) {
      res.set("Access-Control-Allow-Origin", o || "*");
      res.set("Vary", "Origin");
      res.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
    }
  };
  const hsHits = new Map(); // ip -> [timestamps]
  const hsDay = { day: "", count: 0 };
  app.options("/public/homeservice/request", (req, res) => { hsCors(req, res); res.sendStatus(204); });
  app.options("/public/homeservice/status", (req, res) => { hsCors(req, res); res.sendStatus(204); });
  app.post("/public/homeservice/request", async (req, res) => {
    hsCors(req, res);
    const b = req.body || {};
    const clean = (v, n = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
    const lead = {
      name: clean(b.name, 120),
      email: clean(b.email, 200).toLowerCase(),
      phone: clean(b.phone, 40),
      trade: clean(b.trade, 120),
      business: clean(b.business, 160),
      at: new Date().toISOString(),
    };
    if (clean(b.fax)) return res.json({ ok: true, status: "building" }); // bot trap
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) return res.status(400).json({ ok: false, error: "Please enter a valid email address." });
    if (lead.phone.replace(/\D/g, "").length < 7) return res.status(400).json({ ok: false, error: "Please enter a phone number we can reach you on." });
    const rawUrl = clean(b.url, 300);
    if (!rawUrl) return res.status(400).json({ ok: false, error: "Please enter your website address, for example joesplumbing.com." });
    let host = "";
    try {
      host = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return res.status(400).json({ ok: false, error: "That website address doesn't look right. Try something like joesplumbing.com." });
    }
    if (!host.includes(".") && host !== "localhost") return res.status(400).json({ ok: false, error: "Please enter your website address, for example joesplumbing.com." });
    const link = (job) => (job.slug ? `${demoBase()}/${job.slug}` : `${origin()}/r/${job.id}`);
    // Same site asked for in the last 7 days: send them to the page already being built.
    const week = Date.now() - 7 * 864e5;
    const existing = (await listJobs()).find((j) => {
      try {
        return new URL(j.url).hostname.replace(/^www\./, "").toLowerCase() === host && j.audience === "homeservice" && Date.parse(j.createdAt) > week && j.status !== "error";
      } catch {
        return false;
      }
    });
    if (existing) return res.json({ ok: true, status: "exists", id: existing.id, link: link(existing) });
    const ip = String(req.get("x-forwarded-for") || req.ip || "").split(",")[0].trim();
    const now = Date.now();
    const recent = (hsHits.get(ip) || []).filter((t) => now - t < 864e5);
    if (recent.length >= Number(process.env.HOMESERVICE_PER_IP_DAY || 3)) {
      return res.status(429).json({ ok: false, error: "You've already asked for a few designs today. Please try again tomorrow, or call us." });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (hsDay.day !== today) Object.assign(hsDay, { day: today, count: 0 });
    if (hsDay.count >= Number(process.env.HOMESERVICE_DAILY_CAP || 40)) {
      return res.status(429).json({ ok: false, error: "Today's design slots are full. Please try again tomorrow." });
    }
    try {
      const { prospectPool, source, leaderboard, models: all } = await currentPool();
      const flash = all
        .filter((m) => /^google\/gemini-[\d.]+-flash$/.test(m.id))
        .sort((a, b2) => (b2.created || 0) - (a.created || 0))[0]?.id;
      const analyst = String(process.env.REDESIGN_PROSPECT_ANALYST_MODEL || flash || process.env.REDESIGN_ANALYST_MODEL || getModel() || "").trim();
      if (!analyst) throw new Error("No analyst model available.");
      const job = await startJob(
        { url: rawUrl, pool: prospectPool, poolSource: { source, leaderboard }, designModels: [], analystModel: analyst, mode: "prospect", audience: "homeservice", lead },
        { client, describe }
      );
      recent.push(now);
      hsHits.set(ip, recent);
      hsDay.count += 1;
      console.log(`[homeservice] lead ${lead.email} ${host} -> ${job.id}`);
      res.json({ ok: true, status: "building", id: job.id, link: link(job) });
    } catch (err) {
      console.error("[homeservice] request failed:", err.message);
      res.status(400).json({ ok: false, error: "We couldn't start your designs just now. Please check the website address and try again." });
    }
  });
  app.get("/public/homeservice/status", async (req, res) => {
    hsCors(req, res);
    const job = validJobId(String(req.query.id || "")) ? await readJob(String(req.query.id)) : null;
    if (!job || job.audience !== "homeservice") return res.json({ ok: true, status: "unknown" });
    const ready = (job.options || []).filter((o) => o.status === "done").length;
    res.json({ ok: true, status: job.status, ready, total: (job.options || []).length || 3 });
  });

  // Steve's list of trade leads from the home-service page (private, under /api).
  app.get("/api/homeservice/leads", async (req, res) => {
    const out = [];
    for (const j of await listJobs()) {
      if (j.audience !== "homeservice") continue;
      const job = await readJob(j.id);
      out.push({ id: j.id, url: j.url, createdAt: j.createdAt, status: j.status, lead: job?.lead || null, link: j.slug ? `${demoBase()}/${j.slug}` : "" });
    }
    res.json({ ok: true, leads: out });
  });

  app.get("/api/redesign/:id", async (req, res) => {
    const job = await readJob(req.params.id);
    if (!job) return res.status(404).json({ ok: false, error: "Not found." });
    const base = origin();
    res.json({
      ok: true,
      job: {
        ...job,
        links: {
          client: job.slug ? `${demoBase()}/${job.slug}` : `${base}/r/${job.id}`,
          options: Object.fromEntries(job.options.map((o) => [o.key, job.slug ? `${demoBase()}/${job.slug}/${o.key}` : `${base}/r/${job.id}/${o.key}`])),
        },
      },
    });
  });

  app.get("/api/redesign/:id/file/:name", async (req, res) => {
    const name = req.params.name;
    if (!/^(audit-[a-g]\.md|research\.md|crawl\.json|option-[a-g]\.raw\.html|option-[a-g]\.html)$/.test(name)) {
      return res.status(404).json({ ok: false, error: "Not found." });
    }
    const buf = await readJobFile(req.params.id, name);
    if (!buf) return res.status(404).json({ ok: false, error: "Not found." });
    if (req.query.download) res.attachment(name);
    res.type(name.endsWith(".json") ? "json" : name.endsWith(".md") ? "text/markdown" : "text/plain").send(buf);
  });

  app.post("/api/redesign/:id/options/:key/retry", async (req, res) => {
    try {
      await retryOption(req.params.id, req.params.key, { client, describe });
      res.json({ ok: true });
    } catch (err) {
      res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  app.post("/api/redesign/:id/gallery", async (req, res) => {
    const g = await setGallery(req.params.id, req.body || {});
    if (!g) return res.status(404).json({ ok: false, error: "Not found." });
    res.json({ ok: true, gallery: g });
  });

  app.delete("/api/redesign/:id", async (req, res) => {
    const ok = await deleteJob(req.params.id);
    res.status(ok ? 200 : 400).json({ ok, error: ok ? undefined : "Cannot delete a running or missing redesign." });
  });

  // ---- Public pages (outside the password gate) ----

  const sendImage = async (res, id, name) => {
    const buf = await readJobFile(id, name);
    if (!buf) return res.status(404).type("text/plain").send("Not found.");
    res.set("Cache-Control", "public, max-age=3600").type("jpeg").send(buf);
  };

  // Public demo address: /demo/<slug> (served on wintechpartners.com through
  // its proxy) maps onto the same pages as /r/<id>.
  ensureSlugs().catch(() => {});
  app.use("/demo", async (req, res, next) => {
    const m = req.path.match(/^\/([a-z0-9]{10})(\/.*)?$/);
    if (!m || !["GET", "HEAD"].includes(req.method)) return res.status(404).type("text/plain").send("Not found.");
    const id = await jobIdForSlug(m[1]);
    if (!id) return res.status(404).type("text/plain").send("Not found.");
    req.publicBase = `/demo/${m[1]}`;
    req.url = `/r/${id}${m[2] && m[2] !== "/" ? m[2] : ""}${req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : ""}`;
    app.handle(req, res, next);
  });

  app.get("/r/:id/original.jpg", async (req, res) => {
    sendImage(res, req.params.id, "original.jpg");
  });

  app.get("/r/:id/:key/thumb.jpg", async (req, res) => {
    if (!/^[a-g]$/.test(req.params.key)) return res.status(404).send("Not found.");
    sendImage(res, req.params.id, `thumb-${req.params.key}.jpg`);
  });

  app.get("/r/:id/:key/img/:n.webp", async (req, res) => {
    if (!/^[a-g]$/.test(req.params.key) || !/^\d{1,2}$/.test(req.params.n)) return res.status(404).send("Not found.");
    const buf = await readJobFile(req.params.id, `gen-${req.params.key}-${req.params.n}.webp`);
    if (!buf) return res.status(404).type("text/plain").send("Not found.");
    res.set("Cache-Control", "public, max-age=86400").type("image/webp").send(buf);
  });

  app.get("/r/:id/:key", async (req, res) => {
    if (!validJobId(req.params.id) || !/^[a-g]$/.test(req.params.key)) {
      return res.status(404).type("text/plain").send("Not found.");
    }
    const html = await readJobFile(req.params.id, `option-${req.params.key}.html`);
    if (!html) return res.status(404).type("text/plain").send("Not found.");
    // Same isolation as /s/: a generated page must not reach this origin's storage.
    res.set("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Robots-Tag", "noindex");
    const job = await readJob(req.params.id);
    const hs = job?.audience === "homeservice";
    res.type("html").send(withOffer(html, hs ? { ...offerConfig(), url: HS_OFFER.url, text: HS_OFFER.text } : offerConfig()));
  });

  app.get("/r/:id", async (req, res) => {
    const job = await readJob(req.params.id);
    if (!job) return res.status(404).type("text/plain").send("Not found.");
    const ready = job.options.filter((o) => o.status === "done");
    if (!job.praise || ready.some((o) => (o.rationaleVersion || 1) < RATIONALE_VERSION)) backfillRationales(job.id, { client, describe });
    const name = job.analysis?.business_name || new URL(job.url).hostname;
    const hs = job.audience === "homeservice";
    const offer = hs ? { ...offerConfig(), url: HS_OFFER.url, text: HS_OFFER.text } : offerConfig();
    const total = job.options.length || 3;
    const pending = job.status === "running" || job.status === "queued";
    const waitingText = ready.some((o) => !o.rationale);
    const paragraphs = (t) =>
      String(t || "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .flatMap((p) => {
          const m = p.match(/^#{2,4}\s*(.+?)\s*(?:\n([\s\S]*))?$/);
          if (!m) return [`<p>${esc(p.replace(/\*\*/g, ""))}</p>`];
          return [`<h4>${esc(m[1].replace(/\*\*/g, ""))}</h4>`, m[2] ? `<p>${esc(m[2].trim().replace(/\*\*/g, ""))}</p>` : ""];
        })
        .join("");
    const cards = ready
      .map((o, i) => {
        const label = `Direction ${i + 1}`;
        const view = `${esc(req.publicBase || `/r/${job.id}`)}/${o.key}`;
        return `
    <article class="option">
      <a class="shot" href="${view}" target="_blank" rel="noopener" aria-label="Open ${label} full screen">
        ${o.hasThumb ? `<img src="${view}/thumb.jpg" alt="${label} home page preview" loading="lazy">` : `<span>${label}</span>`}
        <span class="open">Open full screen &#8599;</span>
      </a>
      <div class="words">
        <div class="num">${label}</div>
        ${o.concept && !MODEL_NAMES.test(o.concept) ? `<h2>${esc(o.concept)}</h2>` : ""}
        <div class="why">
          <h3>Why we designed it this way</h3>
          ${o.rationale ? paragraphs(o.rationale) : `<p class="muted">The design notes for this direction are being written. Refresh in a minute.</p>`}
        </div>
        <div class="actions">
          <a class="btn ghost" href="${view}" target="_blank" rel="noopener">Explore this direction</a>
          ${/^https?:/i.test(offer.url) ? `<a class="btn" href="${esc(offer.url)}" target="_blank" rel="noopener">I want this one &rarr;</a>` : ""}
        </div>
      </div>
    </article>`;
      })
      .join("");
    res.set("X-Robots-Tag", "noindex");
    res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(name)}: your new website, ${ready.length === 1 ? "one direction" : `${ready.length} directions`}</title>
${pending || waitingText ? '<meta http-equiv="refresh" content="30">' : ""}
<style>
*{box-sizing:border-box}
body{margin:0;background:#f6f3ee;color:#1c1d21;font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1200px;margin:0 auto;padding:clamp(32px,6vw,88px) clamp(18px,4vw,48px) 80px}
.eyebrow{text-transform:uppercase;letter-spacing:.14em;font-size:12.5px;color:#6b6a66;font-weight:600}
h1{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(2.2rem,5.4vw,4rem);line-height:1.05;letter-spacing:-.015em;margin:.35em 0 .35em}
.lead{max-width:46rem;color:#45464c;font-size:1.12rem;margin:0 0 1em}
.praise{color:#1c1d21;font-size:1.22rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:22px 0 26px}
.stats figure{margin:0;padding:20px;border-radius:14px;background:#fff;border:1px solid #e4ded3}
.stats b{display:block;font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:2.4rem;line-height:1;color:#8a5a12}
.stats span{display:block;margin:.5em 0 .7em;color:#2e2f34;font-size:.98rem}
.stats figcaption{font-size:.78rem;color:#7a7974}.stats figcaption a{color:inherit}
h2.ideas{margin-top:1.6em}
.big{font-size:1.3rem;color:#1c1d21;max-width:52rem}
h2.sub{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(1.4rem,2.4vw,1.8rem);margin:1.6em 0 .2em}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px;margin:18px 0 8px}
.plan{padding:26px;border-radius:16px;background:#fff;border:1px solid #e4ded3}
.plan.featured{background:#1c1d21;color:#f6f3ee;border-color:#1c1d21}
.plan .tag{font-size:12.5px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:#8a5a12}
.plan.featured .tag{color:#f0b85a}
.plan h3{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:1.5rem;text-transform:none;letter-spacing:0;color:inherit;margin:.35em 0 .6em}
.plan ul{margin:0;padding-left:1.15em}.plan li{margin:.35em 0}
.steps{display:flex;flex-wrap:wrap;gap:10px 28px;margin:26px 0 0;padding:0;list-style:none;color:#45464c;font-size:.98rem}
.steps li::before{content:counter(s);counter-increment:s;display:inline-grid;place-items:center;width:24px;height:24px;margin-right:8px;border-radius:50%;background:#1c1d21;color:#fff;font-size:12.5px;font-weight:700}
.steps{counter-reset:s}
.pending{margin-top:22px;padding:12px 16px;border-radius:10px;background:#fff6df;color:#5c4a12;display:inline-block}
.option{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:clamp(22px,4vw,56px);align-items:start;margin-top:clamp(48px,8vw,96px);padding-top:clamp(32px,5vw,56px);border-top:1px solid #ddd7cc}
.shot{position:relative;display:block;border-radius:16px;overflow:hidden;background:#e6e0d5;aspect-ratio:16/10;box-shadow:0 24px 60px rgba(28,29,33,.16);color:#1c1d21;text-decoration:none}
.shot img{width:100%;height:100%;object-fit:cover;object-position:top;display:block;transition:transform .6s cubic-bezier(.16,1,.3,1)}
.shot:hover img,.shot:focus-visible img{transform:scale(1.02)}
.shot>span:first-child{display:grid;place-items:center;height:100%}
.open{position:absolute;right:14px;bottom:14px;background:rgba(255,255,255,.94);padding:7px 12px;border-radius:999px;font-size:14px;font-weight:600}
.num{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#8a5a12;font-weight:700}
h2{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(1.45rem,2.6vw,2rem);line-height:1.2;margin:.3em 0 .6em}
h3{font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#6b6a66;margin:0 0 .5em}
.why p{margin:0 0 .9em;color:#2e2f34}.why h4{margin:1.1em 0 .3em;font-size:1rem;color:#16171a}.muted{color:#7a7974!important;font-style:italic}
.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.btn{display:inline-block;padding:13px 22px;border-radius:999px;background:#1c1d21;color:#fff;text-decoration:none;font-weight:650;font-size:16px;border:2px solid #1c1d21}
.btn:hover{background:#000}.btn.ghost{background:transparent;color:#1c1d21}.btn.ghost:hover{background:#ebe5da}
a:focus-visible{outline:3px solid #2f6fe4;outline-offset:3px}
.note{margin-top:72px;color:#6b6a66;font-size:.95rem;max-width:46rem}
@media (max-width:860px){.option{grid-template-columns:1fr}}
</style></head><body><main>
<div class="eyebrow">Prepared for ${esc(name)}</div>
${hs ? `<h1>A website that makes your phone ring.</h1>
${job.praise ? `<p class="lead praise">${esc(job.praise)}</p>` : ""}
<p class="lead big">We'll give you a website that is <strong>easy to use on a phone, great to look at, and built so every visitor can call you or ask for a callback in one tap</strong>. And we don't build it and walk away. <strong>Every month we keep improving it so Google and AI tools keep sending people your way.</strong></p>
<h2 class="sub">Why it matters right now</h2>
<div class="stats">${HOMEOWNER_STATS.map((st) => `<figure><b>${esc(st.figure)}</b><span>${esc(st.text)}</span><figcaption><a href="${esc(st.url)}" target="_blank" rel="noopener">${esc(st.source)}</a></figcaption></figure>`).join("")}</div>
<p class="lead">Homeowners check your reviews, your prices and how easy you are to reach before they call. Your website is where that happens, so it should be as good as the work you already do.</p>
<h2 class="sub">One simple plan</h2>
<div class="plans">
  <section class="plan featured">
    <div class="tag">$100 a month, locked for life</div>
    <h3>Your website and a voice agent that answers when you can't</h3>
    <ul>
      <li>The full website, built from your own words, photos and reviews, with a page for every service and every city you cover</li>
      <li>Monthly search and AI optimisation (SEO and AEO) so you show up when people near you look for help${job.analysis?.location ? ` in ${esc(job.analysis.location)}` : ""}</li>
      <li>A callback form that sends requests straight to you, and two change requests by email every month</li>
      <li>The first 100 trades to sign up also get our standard voice agent: it answers questions, takes the job details and books appointments (300 minutes a month included)</li>
    </ul>
  </section>
</div>
` : `<h1>A state-of-the-art website that helps you sell.</h1>
${job.praise ? `<p class="lead praise">${esc(job.praise)}</p>` : ""}
<p class="lead big">We'll give you a website that is <strong>easy to use, great to look at, and built so every visitor knows exactly where to click next</strong>, with one job above all: moving buyers toward a conversation with you. And we don't build it and walk away. <strong>Every month we update it and keep making it better.</strong></p>
<h2 class="sub">Why it matters right now</h2>
<div class="stats">${BUYER_STATS.map((st) => `<figure><b>${esc(st.figure)}</b><span>${esc(st.text)}</span><figcaption><a href="${esc(st.url)}" target="_blank" rel="noopener">${esc(st.source)}</a></figcaption></figure>`).join("")}</div>
<p class="lead">Your buyers decide who makes the shortlist before they ever call. Your website is where that decision happens, so it should be as strong as the work you already do.</p>
<h2 class="sub">Two ways to work with us</h2>
<div class="plans">
  <section class="plan">
    <div class="tag">The website</div>
    <h3>A site that wins the first meeting</h3>
    <ul>
      <li>Modern design and motion, built around your own words, photos and reviews</li>
      <li>Clear, clickable paths that lead buyers to book time with you</li>
      <li>Fast and easy on phones and desktops</li>
      <li>Updated and improved every month</li>
    </ul>
  </section>
  <section class="plan featured">
    <div class="tag">The website + AI &amp; search visibility</div>
    <h3>Don't just get found. Get recommended.</h3>
    <ul>
      <li>Everything in the website plan</li>
      <li>Search optimisation (SEO) so you show up when buyers search Google</li>
      <li>AI optimisation (AEO) so tools like ChatGPT, Gemini and Perplexity know who you are</li>
      <li>And beyond being seen: when a buyer asks an AI who to call${job.analysis?.location ? ` in ${esc(job.analysis.location)}` : ""}, we work to make <strong>${esc(name)}</strong> the name it recommends</li>
    </ul>
  </section>
</div>
`}<h2 class="ideas">We already started. ${ready.length === 1 ? "Here is your new home page" : `Here are ${ready.length} versions of your new home page`}.</h2>
<p class="lead">Each one is built from your own content. Open them, and pick the one that feels most like you.</p>
<ol class="steps"><li>Open each one full screen</li><li>Pick the one you like</li><li>We build the rest of your site in that style</li></ol>
${pending ? `<p class="pending">Still being designed: ${ready.length} of ${total} ready. This page refreshes on its own.</p>` : ""}
${cards || '<p class="note">No directions are ready yet. This page refreshes on its own.</p>'}
<p class="note">These are previews of your home page. Links inside them explain what comes next instead of leaving the page.</p>
</main></body></html>`);
  });
}
