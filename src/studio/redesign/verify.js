// The automated half of the self-check: looks for each inventory item's exact
// "check" string in the redesign, plus the SEO basics. It cannot tell a good
// rewording from a loss, so the model-written audit makes the final call and
// this is reported next to it.
import * as cheerio from "cheerio";

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/&amp;/g, "&")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
const digits = (s) => String(s || "").replace(/\D/g, "");

function pathOf(href) {
  try {
    const u = new URL(href);
    return (u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "")).toLowerCase();
  } catch {
    return String(href || "").toLowerCase();
  }
}

export function machineCheck(html, analysis) {
  const $ = cheerio.load(html);
  const hrefs = $("a[href]")
    .map((_, a) => $(a).attr("href"))
    .get();
  const hrefPaths = new Set(hrefs.map(pathOf));
  const hrefDigits = hrefs.filter((h) => /^tel:/i.test(h)).map(digits);
  $("script,style").remove();
  const text = norm($.root().text());
  const full = norm(html);

  const items = (analysis.inventory || []).map((item) => {
    let found = null;
    if (item.href && /^https?:/i.test(item.href)) {
      found = hrefPaths.has(pathOf(item.href));
    } else if (item.kind === "contact" && digits(item.check).length >= 7) {
      const d = digits(item.check);
      found = digits(text).includes(d) || hrefDigits.some((h) => h.endsWith(d.slice(-10)));
    } else if (item.check) {
      const c = norm(item.check);
      found = text.includes(c) || full.includes(c);
    }
    return { id: item.id, kind: item.kind, check: item.check || item.href || "", status: found === null ? "unchecked" : found ? "found" : "missing" };
  });

  const h1 = norm($("h1").first().text());
  const sub = norm($("h1").first().nextAll("p, h2").first().text());
  const keyword = norm(analysis.main_keyword);
  const keywordIn = keyword ? h1.includes(keyword) || sub.includes(keyword) : null;

  const count = (s) => items.filter((i) => i.status === s).length;

  return {
    total: items.length,
    found: count("found"),
    missingCount: count("missing"),
    unchecked: count("unchecked"),
    h1Count: $("h1").length,
    h1: $("h1").first().text().replace(/\s+/g, " ").trim(),
    mainKeyword: analysis.main_keyword,
    mainKeywordInH1OrSubhead: keywordIn,
    missing: items.filter((i) => i.status === "missing"),
    items,
  };
}

export function summarizeCheck(c) {
  const kw =
    c.mainKeywordInH1OrSubhead === null
      ? "no main keyword identified"
      : c.mainKeywordInH1OrSubhead
        ? `main keyword "${c.mainKeyword}" is in the H1 or subhead`
        : `main keyword "${c.mainKeyword}" was NOT found in the H1 or subhead`;
  return `${c.found} of ${c.found + c.missingCount} checkable items found verbatim (${c.unchecked} not machine-checkable); ${kw}; ${c.h1Count} H1 tag(s).`;
}
