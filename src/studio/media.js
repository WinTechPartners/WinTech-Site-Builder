import { randomUUID } from "node:crypto";

const API = process.env.RUNWARE_BASE_URL || "https://api.runware.ai/v1";

// Defaults chosen from Runware's curated catalogue. Both are overridable so a
// change of model never needs a code change.
export const DEFAULT_IMAGE_MODEL = process.env.RUNWARE_IMAGE_MODEL_ID || "runware:101@1";
export const DEFAULT_VIDEO_MODEL =
  process.env.RUNWARE_VIDEO_MODEL_ID || "bytedance:seedance@2.0-mini";

// Generating a whole page of imagery costs real money, so the batch is capped.
export const MEDIA_LIMITS = {
  maxImages: 12,
  maxVideoSeconds: 6,
  imageWidth: 1344,
  imageHeight: 768,
};

// Runware sizes must be multiples of 64 within 128-2048.
const snap = (n) => Math.max(128, Math.min(2048, Math.round(n / 64) * 64));

function aspectToSize(ratio) {
  const [w, h] = String(ratio || "16:9")
    .split(":")
    .map(Number);
  if (!w || !h) return { width: MEDIA_LIMITS.imageWidth, height: MEDIA_LIMITS.imageHeight };
  const long = 1344;
  return w >= h
    ? { width: snap(long), height: snap((long * h) / w) }
    : { width: snap((long * w) / h), height: snap(long) };
}

async function call(tasks, apiKey, signal) {
  const res = await fetch(API, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(tasks),
  });

  let payload;
  const raw = await res.text();
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error(`Runware returned a non-JSON response (${res.status}).`);
  }

  // Runware reports task failures in an `errors` array, often with HTTP 200.
  const errors = payload?.errors || payload?.data?.errors;
  if (Array.isArray(errors) && errors.length) {
    throw new Error(describeError(errors[0], res.status));
  }
  if (!res.ok) {
    throw new Error(describeError(payload, res.status));
  }
  return Array.isArray(payload?.data) ? payload.data : [];
}

function describeError(err, status) {
  const message = err?.message || err?.error || "";
  if (status === 401 || /unauthor|invalid.*key/i.test(message)) {
    return "That Runware API key was rejected. Check it at runware.ai.";
  }
  if (status === 402 || /insufficient|balance|credit/i.test(message)) {
    return "Runware reports insufficient credit. Top up your balance.";
  }
  if (/model/i.test(message) && /not found|invalid/i.test(message)) {
    return `Runware does not recognise that model id. ${message}`.trim();
  }
  return message || `Runware request failed (${status}).`;
}

// Generates one image per request item. Items: [{ id, prompt, aspect }].
export async function generateImages(items, { apiKey, model, signal } = {}) {
  if (!apiKey) throw new Error("No Runware API key configured.");
  const batch = items.slice(0, MEDIA_LIMITS.maxImages);

  const tasks = batch.map((item) => {
    const { width, height } = aspectToSize(item.aspect);
    return {
      taskType: "imageInference",
      taskUUID: randomUUID(),
      model: model || DEFAULT_IMAGE_MODEL,
      positivePrompt: String(item.prompt).slice(0, 2900),
      width,
      height,
      numberResults: 1,
      outputType: "URL",
      outputFormat: "WEBP",
      includeCost: true,
    };
  });

  const data = await call(tasks, apiKey, signal);

  // Match results back by taskUUID; the API does not guarantee ordering.
  const byUuid = new Map(data.map((d) => [d.taskUUID, d]));
  let cost = 0;
  const results = tasks.map((task, index) => {
    const found = byUuid.get(task.taskUUID) || data[index];
    if (found?.cost) cost += found.cost;
    return {
      id: batch[index].id,
      url: found?.imageURL || found?.imageDataURI || "",
      cost: found?.cost ?? null,
    };
  });

  return { results: results.filter((r) => r.url), cost };
}

// Video generation is long-running, so this submits then polls.
export async function generateVideo(
  { prompt, seconds = 5, aspect = "16:9" },
  { apiKey, model, signal, pollMs = 5000, maxWaitMs = 480000 } = {}
) {
  if (!apiKey) throw new Error("No Runware API key configured.");
  const { width, height } = aspectToSize(aspect);
  const taskUUID = randomUUID();

  const submitted = await call(
    [
      {
        taskType: "videoInference",
        taskUUID,
        model: model || DEFAULT_VIDEO_MODEL,
        positivePrompt: String(prompt).slice(0, 2900),
        duration: Math.min(Number(seconds) || 5, MEDIA_LIMITS.maxVideoSeconds),
        width,
        height,
        outputType: "URL",
        includeCost: true,
        deliveryMethod: "async",
      },
    ],
    apiKey,
    signal
  );

  const first = submitted[0] || {};
  if (first.videoURL) return { url: first.videoURL, cost: first.cost ?? null };

  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error("Cancelled.");
    await new Promise((r) => setTimeout(r, pollMs));
    const polled = await call([{ taskType: "getResponse", taskUUID }], apiKey, signal);
    const entry = polled[0] || {};
    if (entry.videoURL) return { url: entry.videoURL, cost: entry.cost ?? null };
    if (entry.status && /fail|error/i.test(entry.status)) {
      throw new Error(`Runware video generation failed (${entry.status}).`);
    }
  }
  throw new Error("Runware video generation timed out. Try a shorter clip.");
}

// Finds the placeholders the build pass leaves behind.
// onlyMissing keeps the automatic pass from paying to regenerate images that
// already have a url. The manual button leaves it off, so pressing it is still
// how you ask for a different shot.
export function findImageRequests(html, { onlyMissing = false } = {}) {
  const requests = [];
  const re = /<img\b[^>]*?data-ai-prompt="([^"]+)"[^>]*>/gi;
  let match;
  let index = 0;
  while ((match = re.exec(html)) !== null) {
    const tag = match[0];
    const aspect = /data-ai-aspect="([^"]+)"/i.exec(tag)?.[1] || "16:9";
    const filled = /\ssrc="[^"]+"/i.test(tag);
    if (onlyMissing && filled) {
      index++;
      continue;
    }
    requests.push({
      id: `img-${index++}`,
      prompt: decodeEntities(match[1]),
      aspect,
      tag,
    });
  }
  return requests;
}

export function findVideoRequest(html, { onlyMissing = false } = {}) {
  const match = /<video\b[^>]*?data-ai-prompt="([^"]+)"[^>]*>/i.exec(html);
  if (!match) return null;
  const tag = match[0];
  // Video is the expensive one, so never re-render an already-filled hero.
  if (onlyMissing && /\ssrc="[^"]+"/i.test(tag)) return null;
  return {
    prompt: decodeEntities(match[1]),
    aspect: /data-ai-aspect="([^"]+)"/i.exec(tag)?.[1] || "16:9",
    seconds: Number(/data-ai-seconds="(\d+)"/i.exec(tag)?.[1]) || 5,
    tag,
  };
}

const decodeEntities = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// Swaps generated URLs into the document, leaving the prompt attributes in
// place so the pass can be re-run.
export function applyImageUrls(html, requests, results) {
  const urlById = new Map(results.map((r) => [r.id, r.url]));
  let out = html;
  for (const req of requests) {
    const url = urlById.get(req.id);
    if (!url) continue;
    const replaced = /\bsrc="[^"]*"/i.test(req.tag)
      ? req.tag.replace(/\bsrc="[^"]*"/i, `src="${url}"`)
      : req.tag.replace(/<img\b/i, `<img src="${url}"`);
    out = out.replace(req.tag, replaced);
  }
  return out;
}

export function applyVideoUrl(html, request, url) {
  if (!request || !url) return html;
  const tag = request.tag;
  const replaced = /\bsrc="[^"]*"/i.test(tag)
    ? tag.replace(/\bsrc="[^"]*"/i, `src="${url}"`)
    : tag.replace(/<video\b/i, `<video src="${url}"`);
  return html.replace(tag, replaced);
}
