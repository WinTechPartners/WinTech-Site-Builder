import { authHeaders } from "./session.js";
// Streams a generation from the server, calling onDelta with each text chunk.
export async function streamGenerate(body, { onDelta, onNotice, signal } = {}) {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.error) message = data.error;
    } catch {
      // non-JSON error body
    }
    throw new Error(message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let failure = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let index;
    while ((index = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);

      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;

      const parsed = JSON.parse(data);
      if (event === "delta") {
        text += parsed.text;
        onDelta?.(parsed.text, text);
      } else if (event === "notice") {
        onNotice?.(parsed.message);
      } else if (event === "failed") {
        failure = parsed.error;
      }
    }
  }

  if (failure) throw new Error(failure);
  if (!text.trim()) throw new Error("The model returned an empty response.");
  return text.trim();
}

// Models sometimes wrap the document in a fence or add a sentence of preamble.
export function extractHtml(raw) {
  let text = raw.trim();
  const fence = text.match(/```(?:html)?\s*\n([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start > 0) text = text.slice(start);

  const end = text.toLowerCase().lastIndexOf("</html>");
  if (end !== -1) text = text.slice(0, end + 7);

  return text.trim();
}

// Audit passes prepend a "STUDIO NOTES" comment saying what they changed.
export function extractNotes(html) {
  const match = html.match(/<!--\s*STUDIO NOTES\s*([\s\S]*?)-->/i);
  return match ? match[1].trim() : "";
}
