import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

const realFetch = window.fetch.bind(window);
window.fetch = (input, init) =>
  realFetch(typeof input === "string" && input.startsWith("/api/") ? "/studio" + input : input, init);
import Setup from "./Setup.jsx";
import Redesign from "./Redesign.jsx";

function App() {
  const [health, setHealth] = useState(null);

  const refresh = useCallback(
    () =>
      fetch("/api/health")
        .then((r) => r.json())
        .then(setHealth)
        .catch(() => setHealth({ ok: false, hasKey: false, model: "" })),
    []
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!health) return <div className="min-h-screen bg-slate-950" />;
  if (!health.hasKey || !health.model) {
    return <Setup health={health} onReady={refresh} />;
  }
  return <Shell health={health} />;
}

// One tool here: redesign from URL. The old nine-pass builder was retired
// when the two builders were combined (Steve, 2026-12-20).
function Shell({ health }) {
  return (
    <div className="min-h-screen bg-slate-950 text-stone-200">
      <Redesign health={health} />
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
