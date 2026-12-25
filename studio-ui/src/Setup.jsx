import React, { useEffect, useState } from "react";
import { authHeaders, setPassword } from "./lib/session.js";

// Shown until the server holds a working key and model, so the app is usable
// without editing a dotfile by hand.
export default function Setup({ health, onReady }) {
  const [key, setKey] = useState("");
  const [password, setPw] = useState("");
  const [model, setModel] = useState(health.model || "");
  const [models, setModels] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canSave = health.canSaveKey;

  // Fetch the real catalogue once there is a key to authenticate with.
  const loadModels = async (candidateKey) => {
    setLoadingModels(true);
    setError("");
    try {
      if (candidateKey) {
        await fetch("/api/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({ apiKey: candidateKey, model: "probe" }),
        });
      }
      const res = await fetch("/api/models", { headers: authHeaders() });
      const data = await res.json();
      if (data.ok) setModels(data.models);
      else setError(data.error || "Could not load the model list.");
    } catch {
      setError("Could not reach OpenRouter to list models.");
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (health.hasKey) loadModels("");
  }, [health.hasKey]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    if (password) setPassword(password);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ apiKey: key.trim(), model: model.trim() }),
      });
      const data = await res.json();
      if (data.ok) onReady();
      else setError(data.error || "That did not work.");
    } catch {
      setError("Could not reach the server. Is it still running?");
    } finally {
      setBusy(false);
    }
  };

  const field =
    "w-full bg-slate-900 border border-slate-700 rounded px-4 py-3 text-stone-100 placeholder-stone-600 focus:outline-none focus:border-amber-600/70";

  return (
    <div className="min-h-screen bg-slate-950 text-stone-200 flex items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-lg">
        <h1
          className="text-3xl text-stone-100 tracking-tight"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          One step to go
        </h1>
        <p className="text-sm text-stone-400 mt-3 leading-relaxed">
          This app builds websites through OpenRouter, so it needs a key and a
          model.{" "}
          {canSave
            ? "Both are saved to .env on this machine."
            : "This is a hosted deployment, so set OPENROUTER_API_KEY and OPENROUTER_MODEL_ID in the platform's variables instead — anything entered here lasts only until the next restart."}
        </p>
        <a
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noreferrer"
          className="inline-block mt-3 text-sm text-amber-500 hover:text-amber-400"
        >
          Get a key at openrouter.ai/keys →
        </a>

        {health.needsPassword && (
          <label className="block mt-5">
            <span className="text-sm text-stone-400">App password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPw(e.target.value)}
              placeholder="the APP_PASSWORD you configured"
              className={`${field} mt-2`}
            />
          </label>
        )}

        <label className="block mt-5">
          <span className="text-sm text-stone-400">OpenRouter API key</span>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={health.hasKey ? "already set — leave blank to keep" : "sk-or-v1-..."}
            autoFocus
            className={`${field} mt-2`}
          />
        </label>

        <div className="mt-5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-stone-400">Model</span>
            <button
              type="button"
              onClick={() => loadModels(key.trim())}
              disabled={loadingModels || (!key.trim() && !health.hasKey)}
              className="text-xs text-amber-500 hover:text-amber-400 disabled:opacity-40"
            >
              {loadingModels ? "Loading..." : "Load models from OpenRouter"}
            </button>
          </div>
          {models.length > 0 ? (
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className={`${field} mt-2`}
            >
              <option value="">Choose a model...</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. anthropic/claude-sonnet-4.5"
              className={`${field} mt-2`}
            />
          )}
          <p className="mt-2 text-xs text-stone-600">
            Building a whole site is a long generation. Pick a model with a large
            output limit, and remember every pass costs credits.
          </p>
        </div>

        <button
          type="submit"
          disabled={busy || (!key.trim() && !health.hasKey) || !model.trim()}
          className="w-full mt-5 px-5 py-3 rounded bg-amber-600/90 text-slate-950 font-medium hover:bg-amber-500 disabled:opacity-40 transition-colors"
        >
          {busy ? "Checking..." : "Save and start building"}
        </button>

        {error && (
          <p className="mt-4 text-sm text-rose-400 border border-rose-900/60 bg-rose-950/30 rounded px-3 py-2">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
