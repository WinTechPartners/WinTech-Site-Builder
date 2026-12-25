// Public information about the business beyond its own website.
//   Google reviews: through the official Google Places API, when a key is set
//     (GOOGLE_PLACES_API_KEY, or GOOGLE_API_KEY with Places enabled).
//   Social profiles the site links to (LinkedIn, Facebook, Instagram, X,
//     YouTube, TikTok, Yelp): the public page as a logged-out visitor sees it.
//     A login wall or bot check is recorded and left alone; never bypassed.
// Everything returned is quoted from its source with its URL, so a design may
// use it as backing without inventing anything.
import { getBrowser } from "./crawl.js";

const NETWORKS = [
  ["linkedin", /linkedin\.com/i],
  ["facebook", /facebook\.com|fb\.com/i],
  ["instagram", /instagram\.com/i],
  ["x", /(^|\.)x\.com|twitter\.com/i],
  ["youtube", /youtube\.com|youtu\.be/i],
  ["tiktok", /tiktok\.com/i],
  ["yelp", /yelp\.com/i],
];
const WALL = /(authwall|\/login|\/signin|accounts\/login|checkpoint|\/uas\/|login\.php|consent\.)/i;
const CHALLENGE = /(captcha|are you a robot|verify you are human|unusual traffic|just a moment|security check)/i;
const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

export function networkOf(url) {
  try {
    const h = new URL(url).hostname;
    return (NETWORKS.find(([, re]) => re.test(h)) || [null])[0];
  } catch {
    return null;
  }
}

// ---- Google reviews (official API) ----
const placesKey = () => String(process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_API_KEY || "").trim();

export async function googleReviews({ name, location, website }) {
  const key = placesKey();
  if (!key) return { status: "no_key", note: "No Google Places API key is set, so Google reviews were not read." };
  try {
    const resp = await fetch(process.env.GOOGLE_PLACES_URL || "https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri,places.websiteUri,places.reviews",
      },
      body: JSON.stringify({ textQuery: [name, location].filter(Boolean).join(" "), maxResultCount: 5 }),
      signal: AbortSignal.timeout(20000),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { status: "error", note: `Google Places answered ${resp.status}: ${clip(data?.error?.message, 160)}` };
    const host = (u) => {
      try {
        return new URL(u).hostname.replace(/^www\./, "");
      } catch {
        return "";
      }
    };
    const places = data.places || [];
    // Prefer the listing whose website is the client's own site.
    const place = places.find((p) => p.websiteUri && host(p.websiteUri) === host(website)) || places[0];
    if (!place) return { status: "not_found", note: "No Google listing matched the business name and location." };
    return {
      status: "ok",
      name: place.displayName?.text || "",
      address: place.formattedAddress || "",
      rating: place.rating ?? null,
      count: place.userRatingCount ?? null,
      url: place.googleMapsUri || "",
      matchedWebsite: !!(place.websiteUri && host(place.websiteUri) === host(website)),
      reviews: (place.reviews || []).slice(0, 5).map((r) => ({
        author: (r.authorAttribution?.displayName || "").split(" ")[0],
        rating: r.rating ?? null,
        when: r.relativePublishTimeDescription || "",
        text: clip(r.originalText?.text || r.text?.text, 700),
      })),
    };
  } catch (err) {
    return { status: "error", note: `Google Places could not be reached: ${clip(err.message, 120)}` };
  }
}

// ---- Public social profiles ----
async function readProfile(browser, url) {
  const network = networkOf(url);
  const out = { network, url, status: "", title: "", description: "", text: "" };
  let ctx;
  try {
    ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(1500);
    const got = await page.evaluate(() => {
      const meta = (n) => document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content || "";
      return {
        finalUrl: location.href,
        title: meta("og:title") || document.title,
        description: meta("og:description") || meta("description"),
        text: (document.querySelector("main") || document.body)?.innerText || "",
        hasPassword: !!document.querySelector('input[type="password"]'),
      };
    });
    out.title = clip(got.title, 200);
    out.description = clip(got.description, 600);
    if (CHALLENGE.test(got.text.slice(0, 2000)) || CHALLENGE.test(got.title)) {
      out.status = "blocked";
      out.note = "The site showed a bot check, so it was left alone.";
      out.text = "";
    } else if (WALL.test(got.finalUrl) || (got.hasPassword && got.text.length < 1500)) {
      // A login wall often still leaves the public summary in the page's meta tags.
      out.status = out.description ? "summary_only" : "login_required";
      out.note = "The full profile needs a login; only the public summary was read.";
    } else {
      out.status = "ok";
      out.text = clip(got.text, 3000);
    }
  } catch (err) {
    out.status = "error";
    out.note = clip(err.message, 120);
  } finally {
    await ctx?.close().catch(() => {});
  }
  return out;
}

export async function readPublicProfile({ crawl, analysis }) {
  const socials = [...new Set(crawl?.contacts?.socials || [])].filter((u) => networkOf(u));
  // One profile per network: the first link the site gives for it.
  const byNet = new Map();
  for (const u of socials) if (!byNet.has(networkOf(u))) byNet.set(networkOf(u), u);
  const browser = byNet.size ? await getBrowser() : null;
  const [google, ...profiles] = await Promise.all([
    googleReviews({ name: analysis?.business_name, location: analysis?.location, website: crawl?.finalUrl }),
    ...[...byNet.values()].map((u) => (browser ? readProfile(browser, u) : Promise.resolve({ network: networkOf(u), url: u, status: "error", note: "No browser available." }))),
  ]);
  return { google, profiles, readAt: new Date().toISOString() };
}

// One line per source, for the run log.
export function summarizePublic(pub) {
  const g = pub.google;
  const parts = [
    g.status === "ok" ? `Google: ${g.rating ?? "?"} stars from ${g.count ?? "?"} reviews (${g.reviews.length} read)` : `Google reviews: ${g.note || g.status}`,
    ...pub.profiles.map((p) => `${p.network}: ${{ ok: "read", summary_only: "public summary only", login_required: "needs a login, skipped", blocked: "bot check, skipped", error: "could not open" }[p.status] || p.status}`),
  ];
  if (!pub.profiles.length) parts.push("the site links to no social profiles");
  return parts.join("; ");
}

// What the design and audit prompts get: only the sourced facts.
export function publicForPrompt(pub) {
  if (!pub) return "";
  const g = pub.google;
  const usable = pub.profiles.filter((p) => p.status === "ok" || p.status === "summary_only");
  if (g.status !== "ok" && !usable.length) return "";
  return JSON.stringify(
    {
      google: g.status === "ok" ? { rating: g.rating, review_count: g.count, url: g.url, reviews: g.reviews } : undefined,
      profiles: usable.map((p) => ({ network: p.network, url: p.url, title: p.title, summary: p.description, text: p.text || undefined })),
    },
    null,
    1
  );
}
