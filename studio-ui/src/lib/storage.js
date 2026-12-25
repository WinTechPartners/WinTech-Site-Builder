// Session persistence. Uses the artifact storage bridge when present so the
// component still works if it is dropped back into that environment.
const bridge = typeof window !== "undefined" ? window.storage : undefined;

export async function loadSession(key) {
  try {
    if (bridge?.get) {
      const saved = await bridge.get(key);
      return saved ? JSON.parse(saved.value) : null;
    }
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Supplied photographs are embedded as data URIs and run to megabytes, which
// blows the ~5MB localStorage quota. That failure is silent and takes the
// whole session with it, so they live in IndexedDB instead of the session blob.
const DB = "cinematic-assets";
const STORE = "assets";

function withStore(mode, fn) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const request = fn(tx.objectStore(STORE));
      tx.oncomplete = () => {
        open.result.close();
        resolve(request?.result ?? null);
      };
      tx.onerror = () => {
        open.result.close();
        reject(tx.error);
      };
    };
  });
}

export async function saveAssets(key, assets) {
  try {
    await withStore("readwrite", (store) => store.put(assets, key));
  } catch {
    // No IndexedDB, or quota refused: the photographs just will not persist.
  }
}

export async function loadAssets(key) {
  try {
    return (await withStore("readonly", (store) => store.get(key))) || [];
  } catch {
    return [];
  }
}

export async function saveSession(key, value) {
  try {
    const json = JSON.stringify(value);
    if (bridge?.set) await bridge.set(key, json);
    else window.localStorage.setItem(key, json);
  } catch {
    // storage full or unavailable; the session just will not persist
  }
}
