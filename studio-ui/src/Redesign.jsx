import React, { useCallback, useEffect, useMemo, useState } from "react";
import { authHeaders, setPassword, getPassword } from "./lib/session.js";
import { markdownToHtml } from "./lib/markdown.js";

const api = async (url, opts = {}) => {
  const res = await fetch(url, {
    ...opts,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw Object.assign(new Error(data.error || "Password required."), { auth: true });
  if (!res.ok || data.ok === false) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
};

const STEPS = [
  "Reading the site",
  "Identifying the industry and taking inventory",
  "Researching industry best practices",
  "Choosing three models for this site",
  "Designing three options",
  "Done",
];

const STATUS_TEXT = {
  waiting: "Waiting",
  designing: "Designing",
  auditing: "Auditing content",
  done: "Ready",
  failed: "Failed",
};

const DEVICES = { desktop: "100%", mobile: "390px" };

export default function Redesign({ health = {} }) {
  const [url, setUrl] = useState("");
  const [families, setFamilies] = useState(null);
  const [poolInfo, setPoolInfo] = useState(null);
  const [famError, setFamError] = useState("");
  const [manual, setManual] = useState(false);
  const [mode, setMode] = useState("prospect");
  const [pools, setPools] = useState(null);
  const [picked, setPicked] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [activeId, setActiveId] = useState(() => new URLSearchParams(location.hash.split("?")[1] || "").get("job") || "");
  const [job, setJob] = useState(null);
  const [pollKey, setPollKey] = useState(0);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [needPw, setNeedPw] = useState(false);
  const [pw, setPw] = useState(getPassword());

  const handle = useCallback((err) => {
    if (err.auth) setNeedPw(true);
    setError(err.message);
  }, []);

  const loadJobs = useCallback(() => api("/api/redesign").then((d) => setJobs(d.jobs)).catch(handle), [handle]);

  useEffect(() => {
    loadJobs();
    api("/api/redesign/models")
      .then((d) => {
        setPools({ premium: d.pool, prospect: d.prospectPool || [], open: d.openPool || [] });
        setPoolInfo({ source: d.source, leaderboard: d.leaderboard, prospectMaxCost: d.prospectMaxCost });
      })
      .catch((err) => (err.auth ? handle(err) : setFamError(err.message)));
  }, [loadJobs, handle]);

  // Poll the open job while it runs.
  useEffect(() => {
    if (!activeId) {
      setJob(null);
      return;
    }
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const d = await api(`/api/redesign/${activeId}`);
        if (stop) return;
        setJob(d.job);
        if (d.job.status === "running" || d.job.status === "queued") timer = setTimeout(tick, 2500);
        else loadJobs();
      } catch (err) {
        if (!stop) handle(err);
      }
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [activeId, loadJobs, handle, pollKey]);

  const open = (id) => {
    setActiveId(id);
    history.replaceState(null, "", id ? `#redesign?job=${id}` : "#redesign");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    if (!pools) return;
    const list = pools[mode] || [];
    setFamilies(list);
    setPicked(list.slice(0, 3).map((f) => f.key));
  }, [pools, mode]);

  const start = async (e) => {
    e?.preventDefault();
    setError("");
    setStarting(true);
    try {
      const models = manual
        ? picked.map((k) => {
            const f = families.find((x) => x.key === k);
            return { family: f.label, modelId: f.modelId };
          })
        : [];
      const d = await api("/api/redesign", { method: "POST", body: JSON.stringify({ url, models, mode }) });
      open(d.id);
      setUrl("");
      loadJobs();
    } catch (err) {
      handle(err);
    } finally {
      setStarting(false);
    }
  };

  const togglePick = (key) =>
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : p.length >= 3 ? p : [...p, key]));

  const available = (families || []).filter((f) => f.modelId);

  return (
    <div className="max-w-7xl mx-auto px-5 py-8 overflow-x-hidden">
      <header className="border-b border-slate-800 pb-6 mb-6">
        <h1 className="text-3xl text-stone-100 tracking-tight" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
          Redesign any site from its URL
        </h1>
        <p className="text-sm text-stone-400 mt-2 max-w-3xl">
          Paste a client's website. The app reads every page block (hidden content included), works out the industry and
          region, researches what wins in that industry, chooses the three best-suited web-design models from the leaderboard
          for the job, and has each design a home page built to get the visitor to book a meeting, with a full content audit. Every link in the demos explains that the rest of the site comes
          once they choose us.
        </p>

        {needPw && (
          <form
            className="mt-4 flex gap-2 items-center"
            onSubmit={(e) => {
              e.preventDefault();
              setPassword(pw);
              setNeedPw(false);
              setError("");
              location.reload();
            }}
          >
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="App password"
              className="bg-slate-900 border border-slate-700 rounded px-3 py-2 text-stone-100"
            />
            <button className="px-4 py-2 rounded bg-amber-600 text-slate-950 font-medium">Unlock</button>
          </form>
        )}

        <form onSubmit={start} className="mt-5 flex flex-wrap gap-3">
          <label htmlFor="site-url" className="sr-only">
            Website address
          </label>
          <input
            id="site-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="clientsite.com"
            className="flex-1 min-w-[16rem] bg-slate-900 border border-slate-700 rounded px-4 py-3 text-lg text-stone-100 placeholder-stone-600 focus:outline-none focus:border-amber-600/70"
          />
          <button
            type="submit"
            disabled={!url.trim() || starting || (manual && picked.length !== 3)}
            className="px-6 py-3 rounded font-semibold text-lg bg-amber-400 hover:bg-amber-300 text-slate-950 disabled:bg-slate-800 disabled:text-stone-300 disabled:border disabled:border-slate-600 disabled:cursor-not-allowed"
          >
            {starting ? "Starting..." : mode === "open" ? `Generate ${families?.length || ""} redesigns` : "Generate three redesigns"}
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Mode">
          {[
            ["prospect", "Prospect", "Budget models, for cold outreach. Usually under $1 a run."],
            ["premium", "Premium", "Today's top 7 models, for warm leads. Several dollars a run."],
            ["open", "Open-source test", "Every top open-source model builds one, to compare them."],
          ].map(([k, name, hint]) => (
            <button
              type="button"
              key={k}
              role="radio"
              aria-checked={mode === k}
              onClick={() => {
                setMode(k);
                setManual(false);
              }}
              className={`px-4 py-2 rounded border text-left ${mode === k ? "border-amber-500 bg-amber-950/30" : "border-slate-700"}`}
            >
              <span className={`block font-semibold ${mode === k ? "text-amber-300" : "text-stone-200"}`}>{name}</span>
              <span className="block text-sm text-stone-400">{hint}</span>
            </button>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        <div className="mt-4 text-sm">
          {famError && <p className="text-red-400">Could not list models: {famError}</p>}
          {families && (
            <div className="text-stone-400">
              <span>
                {mode === "prospect"
                  ? `Model pool: the ${families.length} best-ranked models costing under $${(poolInfo?.prospectMaxCost || 0.5).toFixed(2)} a design on the `
                  : mode === "open"
                    ? `All ${families.length} best-ranked open-source models on OpenRouter, from the `
                    : `Model pool: top ${families.length} on the `}
                <a href={poolInfo?.leaderboard} target="_blank" rel="noopener" className="underline">
                  WebDev leaderboard
                </a>{" "}
                ({poolInfo?.source}; refreshed nightly at midnight Bangkok time):{" "}
                {families.map((f, i) => (
                  <span key={f.key} className="text-stone-300" title={f.modelId}>
                    {mode === "premium" && `#${f.rank} `}
                    {f.label}
                    {f.estCost != null && <span className="text-stone-400"> (~${f.estCost.toFixed(2)})</span>}
                    {i < families.length - 1 ? ", " : ""}
                  </span>
                ))}
                .{" "}
              </span>
              {mode === "open" ? (
                <span>Each one builds its own option from the same reading of the site.</span>
              ) : !manual ? (
                <span>
                  The app picks three per site, after the research.{" "}
                  <button type="button" onClick={() => setManual(true)} className="underline text-stone-400 hover:text-stone-300">
                    Choose by hand instead
                  </button>
                </span>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2 items-center">
                  {available.map((f) => (
                    <button
                      type="button"
                      key={f.key}
                      onClick={() => togglePick(f.key)}
                      title={f.modelId}
                      className={`px-3 py-1.5 rounded border ${
                        picked.includes(f.key) ? "border-amber-500 text-amber-300 bg-amber-950/30" : "border-slate-700 text-stone-400"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <span className="text-stone-400">{picked.length}/3</span>
                  <button type="button" onClick={() => setManual(false)} className="underline text-stone-400 hover:text-stone-300">
                    Let the app choose
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {job ? <JobView job={job} onClose={() => open("")} onRetried={() => setPollKey((k) => k + 1)} /> : <JobList jobs={jobs} onOpen={open} />}
    </div>
  );
}

function JobList({ jobs, onOpen }) {
  if (!jobs.length) return <p className="text-stone-400">No redesigns yet.</p>;
  return (
    <div>
      <h2 className="text-stone-300 mb-3">Past redesigns</h2>
      <ul className="divide-y divide-slate-800 border border-slate-800 rounded">
        {jobs.map((j) => (
          <li key={j.id}>
            <button onClick={() => onOpen(j.id)} className="w-full text-left px-4 py-3 hover:bg-slate-900 flex flex-wrap gap-x-4 gap-y-1 items-baseline">
              <span className="text-stone-100">{j.business || j.url}</span>
              <span className="text-stone-400 text-sm">{j.industry}</span>
              <span className="text-stone-400 text-sm">{j.options.map((o) => o.family).join(" / ")}</span>
              <span className={`ml-auto text-sm ${j.status === "done" ? "text-emerald-400" : j.status === "failed" ? "text-red-400" : "text-amber-400"}`}>
                {j.status}
              </span>
              <span className="text-stone-400 text-xs">
                {j.mode === "prospect" ? "Prospect" : j.mode === "open" ? "Open-source test" : "Premium"}
                {j.cost ? ` · $${j.cost.toFixed(2)}` : ""} · {new Date(j.createdAt).toLocaleString()}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Whether this run appears in the public gallery on wintechpartners.com, and
// whether its thumbnails link through to the previews.
function GalleryToggles({ job }) {
  const [g, setG] = useState(job.gallery || {});
  const set = async (patch) => {
    const r = await api(`/api/redesign/${job.id}/gallery`, { method: "POST", body: JSON.stringify(patch) });
    if (r?.gallery) setG(r.gallery);
  };
  const shown = g.show !== false;
  return (
    <span className="flex flex-wrap items-center gap-3 text-stone-300">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={shown} onChange={(e) => set({ show: e.target.checked })} /> Show in public gallery
      </label>
      <label className={`flex items-center gap-1.5 ${shown ? "" : "opacity-50"}`}>
        <input type="checkbox" disabled={!shown} checked={!!g.link} onChange={(e) => set({ link: e.target.checked })} /> Gallery links to it
      </label>
    </span>
  );
}

function JobView({ job, onClose, onRetried }) {
  const [tab, setTab] = useState("a");
  const [copied, setCopied] = useState("");
  const running = job.status === "running" || job.status === "queued";
  const stepIndex = STEPS.indexOf(job.step);
  const a = job.analysis;

  const copy = (text, what) => {
    navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  };

  useEffect(() => {
    if (job.options.length && !job.options.some((o) => o.key === tab)) setTab(job.options[0].key);
  }, [job.options, tab]);

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-3 mb-4">
        <button onClick={onClose} className="text-sm text-stone-400 hover:text-stone-300">
          &larr; All redesigns
        </button>
        <h2 className="text-2xl text-stone-100 break-all">{a?.business_name || job.url}</h2>
        <a href={job.url} target="_blank" rel="noopener" className="text-sm text-stone-300 underline break-all">
          {job.url}
        </a>
      </div>

      {a && (
        <div className="grid md:grid-cols-5 gap-3 mb-5 text-sm">
          <Fact label="Industry" value={a.industry + (a.sub_niche ? ` (${a.sub_niche})` : "")} />
          <Fact label="Region" value={a.location || "Not stated"} />
          <Fact label="Main keyword" value={a.main_keyword} />
          <Fact label="Content items" value={`${a.inventory?.length || 0} inventoried`} />
          <Fact
            label={`Cost so far (${job.mode === "prospect" ? "Prospect" : job.mode === "open" ? "Open-source test" : "Premium"})`}
            value={job.cost ? `$${job.cost.toFixed(2)}${job.options.some((o) => o.cost) ? ` (designs: ${job.options.map((o) => `${o.label.replace("Option ", "")} $${(o.cost || 0).toFixed(2)}`).join(", ")})` : ""}` : "Not reported yet"}
          />
        </div>
      )}

      {running && (
        <div className="mb-5 border border-slate-800 rounded p-4">
          <ol className="space-y-1.5 text-base">
            {STEPS.slice(0, -1).map((s, i) => (
              <li key={s} className={i < stepIndex ? "text-emerald-300" : i === stepIndex ? "text-amber-200 font-semibold" : "text-stone-400"}>
                <span className="inline-block w-6">{i < stepIndex ? "✓" : i === stepIndex ? "●" : "○"}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="text-base text-stone-100 mt-4 break-words">{job.log[job.log.length - 1]?.msg}</p>
        </div>
      )}
      {job.status === "failed" && <p className="mb-5 text-red-400">{job.error}</p>}

      {job.selection && (
        <div className="mb-5 border border-slate-800 rounded p-4 text-sm">
          <div className="text-stone-300 mb-1">
            {job.selection.method === "reasoned" ? "Why these three models" : job.selection.method === "random" ? "Models drawn at random" : "Models chosen by hand"}
          </div>
          <p className="text-stone-400">{job.selection.rationale}</p>
          <ul className="mt-2 text-stone-400 space-y-1">
            {job.options.map((o) => (
              <li key={o.key}>
                <span className="text-stone-200">{o.label}</span>: {o.family} <span className="text-stone-400">({o.modelId})</span>
                {o.reason && o.reason !== "Drawn at random." ? ` — ${o.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {job.links && job.options.some((o) => o.status === "done") && (
        <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-stone-400">Client link:</span>
          <a href={job.links.client} target="_blank" rel="noopener" className="text-amber-400 underline break-all">
            {job.links.client}
          </a>
          <button onClick={() => copy(job.links.client, "client")} className="px-3 py-1 rounded border border-slate-700 text-stone-300">
            {copied === "client" ? "Copied" : "Copy"}
          </button>
          <GalleryToggles job={job} />
        </div>
      )}

      {running && job.options.length > 0 && <LiveBuilds options={job.options} />}

      {job.options.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-slate-800" role="tablist">
            {job.options.map((o) => (
              <button
                key={o.key}
                role="tab"
                aria-selected={tab === o.key}
                onClick={() => setTab(o.key)}
                className={`px-4 py-2 -mb-px border-b-2 ${tab === o.key ? "border-amber-500 text-stone-100" : "border-transparent text-stone-400 hover:text-stone-300"}`}
              >
                {o.label} · {o.family}{" "}
                <span className={`text-xs ${o.status === "done" ? "text-emerald-400" : o.status === "failed" ? "text-red-400" : "text-amber-400"}`}>
                  {STATUS_TEXT[o.status] || o.status}
                </span>
              </button>
            ))}
          </div>
          {job.options
            .filter((o) => o.key === tab)
            .map((o) => (
              <OptionView key={o.key} job={job} option={o} copy={copy} copied={copied} onRetried={onRetried} />
            ))}
        </>
      )}

      {job.publicSummary && (
        <div className="mt-8 border border-slate-700 rounded px-4 py-3 text-[15px] text-stone-200">
          <span className="text-stone-400">Outside the website: </span>
          {job.publicSummary}.
          {job.publicData?.google?.status === "ok" && job.publicData.google.url && (
            <>
              {" "}
              <a href={job.publicData.google.url} target="_blank" rel="noopener" className="underline text-amber-300">
                Google listing
              </a>
            </>
          )}
        </div>
      )}
      {job.research && (
        <details className="mt-8 border border-slate-800 rounded">
          <summary className="px-4 py-3 cursor-pointer text-stone-300">Industry research</summary>
          <div className="px-5 pb-5 prose-audit" dangerouslySetInnerHTML={{ __html: markdownToHtml(job.research) }} />
        </details>
      )}
      <details className="mt-3 border border-slate-700 rounded" open={running}>
        <summary className="px-4 py-3 cursor-pointer text-stone-100 text-base">Run log</summary>
        <ol className="px-5 pb-4 text-[15px] leading-relaxed text-stone-100 space-y-1.5">
          {job.log.map((l, i) => (
            <li key={i} className="break-words">
              <span className="text-stone-400 tabular-nums mr-2">{new Date(l.t).toLocaleTimeString()}</span>
              {l.msg}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

// The three builds side by side, with a ticking clock, so it is plain they run at once.
function LiveBuilds({ options }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const clock = (o) => {
    const secs = o.status === "done" || o.status === "failed" ? o.seconds : o.startedAt ? Math.round((now - Date.parse(o.startedAt)) / 1000) : 0;
    return secs ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "";
  };
  const detail = (o) => {
    if (o.status === "designing") {
      if (o.phase === "pictures") return "Creating pictures the design needs";
      if (o.phase === "qa") return "QA: checking the layout on desktop and phone";
      if (o.phase === "repairing") return "Fixing what QA found";
      if (o.phase === "checking") return "Checking the page renders";
      if (o.phase === "writing") return `Writing the page: ${Math.round((o.chars || 0) / 1024)} KB so far`;
      if (o.phase === "thinking") return `Thinking (${Math.round((o.thinking || 0) / 1000)}k characters of reasoning)`;
      return "Waiting for the model's first words";
    }
    if (o.status === "auditing") return "Page built. Checking every content item";
    if (o.status === "done") return "Ready";
    if (o.status === "failed") return "Failed";
    return "Waiting";
  };
  return (
    <div className="grid md:grid-cols-3 gap-3 mb-5">
      {options.map((o) => (
        <div key={o.key} className="border border-slate-700 rounded p-4 bg-slate-900/60">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-stone-100 text-base font-semibold">{o.label}</span>
            <span className="text-stone-200 tabular-nums text-base">{clock(o)}</span>
          </div>
          <div className="text-stone-300 text-sm mt-0.5">
            {o.family}
            {o.fallbackFrom ? ` (fallback for ${o.fallbackFrom})` : ""}
            {o.cost ? ` · $${o.cost.toFixed(2)}` : ""}
          </div>
          <div
            className={`mt-2 text-[15px] ${o.status === "done" ? "text-emerald-300" : o.status === "failed" ? "text-red-400" : "text-amber-200"}`}
          >
            {o.status !== "done" && o.status !== "failed" && <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse mr-2 align-middle" />}
            {detail(o)}
          </div>
        </div>
      ))}
    </div>
  );
}

function OptionView({ job, option, copy, copied, onRetried }) {
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  const retry = async () => {
    setRetrying(true);
    setRetryError("");
    try {
      await api(`/api/redesign/${job.id}/options/${option.key}/retry`, { method: "POST" });
      onRetried?.();
    } catch (err) {
      setRetryError(err.message);
    } finally {
      setRetrying(false);
    }
  };
  const [device, setDevice] = useState("desktop");
  const [audit, setAudit] = useState("");
  const [view, setView] = useState("preview");
  const [reload, setReload] = useState(0);
  const link = job.links?.options?.[option.key];

  useEffect(() => {
    setAudit("");
    if (option.audit !== "done") return;
    fetch(`/api/redesign/${job.id}/file/audit-${option.key}.md`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.text() : ""))
      .then(setAudit)
      .catch(() => {});
  }, [job.id, option.key, option.audit]);

  const auditHtml = useMemo(() => (audit ? markdownToHtml(audit) : ""), [audit]);

  if (option.status === "failed")
    return (
      <div className="py-6">
        <p className="text-red-400 text-base">This option failed: {option.error}</p>
        {job.status !== "running" && (
          <button onClick={retry} disabled={retrying} className="mt-3 px-4 py-2 rounded bg-amber-500 text-slate-950 font-semibold disabled:opacity-60">
            {retrying ? "Starting..." : "Retry this option"}
          </button>
        )}
        {retryError && <p className="mt-2 text-red-400">{retryError}</p>}
        <p className="mt-2 text-sm text-stone-400">A retry tries the same model again, then falls back to another top-7 model not already used here.</p>
      </div>
    );
  if (option.status !== "done")
    return <p className="py-6 text-stone-400">{option.modelId} is {STATUS_TEXT[option.status]?.toLowerCase() || "working"}...</p>;

  return (
    <div className="pt-4">
      {option.concept && <p className="text-stone-300 mb-3 italic">{option.concept}</p>}
      {option.qa && (
        <div className={`mb-3 text-[15px] ${option.qa.passed === false ? "text-amber-200" : "text-emerald-300"}`}>
          {option.qa.passed === null
            ? option.qa.note
            : option.qa.passed
              ? `QA passed on desktop and phone${option.qa.repaired ? `, after fixing ${option.qa.problemsFound.length} problem${option.qa.problemsFound.length === 1 ? "" : "s"}` : ""}.`
              : `QA still sees ${option.qa.problemsLeft.length} problem${option.qa.problemsLeft.length === 1 ? "" : "s"} after one repair:`}
          {option.qa.passed === false && (
            <ul className="list-disc ml-6 mt-1 text-stone-200">
              {option.qa.problemsLeft.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {job.status !== "running" && (
        <p className="mb-3 text-sm text-stone-400">
          Looks wrong or blank?{" "}
          <button onClick={retry} disabled={retrying} className="underline text-amber-300 hover:text-amber-200">
            {retrying ? "Starting..." : "Rebuild this option"}
          </button>
          {retryError && <span className="ml-2 text-red-400">{retryError}</span>}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
        {["preview", "audit"].map((v) => (
          <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded ${view === v ? "bg-slate-800 text-stone-100" : "text-stone-400"}`}>
            {v === "preview" ? "Preview" : "Content audit"}
          </button>
        ))}
        <span className="w-px h-5 bg-slate-800 mx-1" />
        {view === "preview" &&
          Object.keys(DEVICES).map((d) => (
            <button key={d} onClick={() => setDevice(d)} className={`px-3 py-1.5 rounded ${device === d ? "bg-slate-800 text-stone-100" : "text-stone-400"}`}>
              {d === "desktop" ? "Desktop" : "Mobile"}
            </button>
          ))}
        {view === "preview" && (
          <button onClick={() => setReload((n) => n + 1)} className="px-3 py-1.5 text-stone-400 hover:text-stone-300" title="Replay the opening">
            Replay
          </button>
        )}
        <span className="ml-auto flex flex-wrap gap-2">
          <a href={link} target="_blank" rel="noopener" className="px-3 py-1.5 rounded border border-slate-700 text-stone-300">
            Open full screen
          </a>
          <button onClick={() => copy(link, option.key)} className="px-3 py-1.5 rounded border border-slate-700 text-stone-300">
            {copied === option.key ? "Copied" : "Copy link"}
          </button>
          <a href={`/api/redesign/${job.id}/file/option-${option.key}.html?download=1`} className="px-3 py-1.5 rounded border border-slate-700 text-stone-300" onClick={(e) => downloadWithAuth(e, job.id, `option-${option.key}.html`)}>
            HTML
          </a>
          {option.audit === "done" && (
            <a href="#" onClick={(e) => downloadWithAuth(e, job.id, `audit-${option.key}.md`)} className="px-3 py-1.5 rounded border border-slate-700 text-stone-300">
              Audit .md
            </a>
          )}
        </span>
      </div>

      <div className="text-sm text-stone-400 mb-3">
        {option.selfCheck && <span className="text-stone-200">{option.selfCheck} </span>}
        <span>Automated check: {option.checkSummary}</span>
        {option.check?.missing?.length > 0 && (
          <details className="mt-1">
            <summary className="cursor-pointer text-stone-400">{option.check.missing.length} exact strings not found (may be reworded)</summary>
            <ul className="mt-1 text-xs text-stone-400">
              {option.check.missing.map((m) => (
                <li key={m.id}>
                  {m.id} [{m.kind}] {m.check}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {view === "preview" ? (
        <div className="bg-slate-900 border border-slate-800 rounded p-2 flex justify-center">
          <iframe
            key={reload}
            title={`${option.label} preview`}
            src={link}
            style={{ width: DEVICES[device], height: "80vh" }}
            className="bg-white rounded"
          />
        </div>
      ) : (
        <div className="border border-slate-800 rounded p-5 prose-audit overflow-x-auto">
          {option.audit === "failed" ? <p className="text-red-400">The audit failed: {option.auditError}</p> : <div dangerouslySetInnerHTML={{ __html: auditHtml }} />}
        </div>
      )}
    </div>
  );
}

async function downloadWithAuth(e, id, name) {
  e.preventDefault();
  const res = await fetch(`/api/redesign/${id}/file/${name}`, { headers: authHeaders() });
  if (!res.ok) return;
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${id}-${name}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Fact({ label, value }) {
  return (
    <div className="border border-slate-800 rounded px-3 py-2">
      <div className="text-xs text-stone-400">{label}</div>
      <div className="text-stone-200">{value}</div>
    </div>
  );
}
