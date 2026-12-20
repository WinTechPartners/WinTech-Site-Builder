import { audienceOf, HS_DESIGN_NOTE, HS_MAIN_GOAL, HS_JOB_TOOL, HS_RESEARCH, HS_SELECTION_GOAL, HS_RATIONALE_ANGLE, HS_AUDIT_GOAL } from "./homeservice.js";
// Prompts for the URL-to-redesign pipeline. The design brief is Steve's own
// wording and is sent to every model verbatim; everything after it is context.

export const DESIGN_BRIEF = `Redesign the home page for a given URL. Redesign the home page with a bold, original, visual direction you invent yourself, and add motion graphics that make it really compelling. The first 15 seconds on the page must be the most impressive part. Don't copy the current site or fall back on generic minimal text styling. Nobody should be able to tell AI made it. This site needs to specialize on the industry of the given URL and be considered an award-winning example of current cutting edge web design and implementation that will be seen by millions.`;

// Steve, Dec 2026: the page exists to get the client's customers to book a
// meeting with the client.
export const MAIN_GOAL = `MAIN GOAL: The main goal of this page is to get a meeting set up between the client (this business) and its customer (the visitor). Every section, every call to action and the first 15 seconds should move the visitor toward booking that meeting. Make booking the most obvious next step from anywhere on the page, use the client's own contact routes (their booking link, contact form, phone or email from the inventory) to do it, and put the proof that earns the meeting right next to the ask.`;

export const ROI_CALCULATOR = `ROI CALCULATOR: Include an interactive ROI calculator on the page, built for this industry and this client's offer (for an IT provider, for example, the cost of downtime or of handling IT in-house versus a managed plan). Rules:
- The visitor enters their own numbers (for example team size, hours lost, hourly cost). Use sliders, steppers or inputs that work by mouse, touch and keyboard, with labels, and update the result live.
- Any default or assumption that is not in the client's own content (rates, percentages, time saved) must be visibly labelled on the calculator as an illustrative industry estimate the visitor can change, never presented as the client's results or a promise. Use the client's real figures only where the inventory states them.
- Show the result in plain money and time, with a one-line note on how it was worked out.
- The result leads straight into booking the meeting: the calculator's own call to action asks the visitor to talk through their numbers with the client, using the client's real contact routes.
- It is an addition, so it does not count against the inventory, and it must not push any inventory item off the page.`;

export const CONTENT_RULES = `Content rules

1. Inventory first. Open the original home page in a real browser and list every content block. That includes what's hidden until you click or scroll: FAQs and accordions, carousels, popups and offers, footer links, address, phone and email, social and legal links, awards, certifications, partner logos, testimonials and videos.
2. Keep every fact. Every claim, number, award, service, industry, location, testimonial, link and contact detail must appear on the new page. You can reword, merge or move things, but nothing gets lost. Testimonials may only be trimmed with an ellipsis, never reworded.
3. Keep the SEO basics. The main keyword from the original H1 or title has to be in the new H1 or its subhead, and every internal link has to keep working.
4. Never invent. No made-up stats, clients, quotes or awards. Any animated numbers get labelled as an illustration.
5. Look past the home page for backing. Read the service, about, industry and news pages before suggesting additions.
6. Deliver a content audit with the page, as a separate document, with:
   * a content map: each original block, its status, and where it lives now
   * didn't make it: each dropped item with the specific reason
   * should add, backed: additions supported by content elsewhere on their site, with the source page
   * should add, needs client: what to ask the client for (logos, case studies, proof numbers, team photos)
   * problems found on their current site
7. Self-check before delivering. Go through the inventory line by line and report a count, such as "62 of 64 placed, 2 dropped with reasons."`;

// Step 1: what is this business, and what exactly is on its home page.
export function analystPrompt(crawlJson) {
  return `You are a senior content strategist preparing a home page redesign. Below is a full machine read of a business's current website: the rendered home page (every block, including text hidden in accordions, tabs, carousels and popups), its links, images, contact details, structured data, and several inner pages.

Do two jobs and answer with ONE JSON object and nothing else.

Job 1, identify the business:
- "business_name"
- "industry": the specific industry, as a buyer would name it (e.g. "Managed IT services for small businesses", not "Technology")
- "sub_niche": narrower specialty if evident, else ""
- "location": where they operate (city, region, country), from the site only, else ""
- "language": the language the site is written in
- "audience": who the site is selling to
- "primary_conversion": the main action the site wants (call, quote form, booking, purchase)
- "main_keyword": the main keyword phrase from the original H1 or <title> (rule: it must appear in the new H1 or its subhead)
- "brand": { "colors": [hex or rgb strings from the read], "fonts": [...], "logo_url": "" , "tone": "" }

Job 2, the content inventory (rule 1). List EVERY content item a visitor can reach on the home page, in page order, including hidden ones. One item per distinct fact: each service, claim, number, award, certification, partner logo, testimonial, FAQ question+answer, video, offer/popup, nav link, footer link, address, phone, email, social link, legal link, form. Do not merge different facts into one item. Do not add anything that is not in the read.

"inventory": [
  {
    "id": "C01",
    "block": "which original block it is in (e.g. Hero, Services grid, FAQ, Footer)",
    "kind": "headline | claim | number | service | industry | location | award | certification | partner | testimonial | faq | video | offer | link | contact | social | legal | form | other",
    "content": "the fact, quoted exactly where possible (testimonials verbatim, full text)",
    "href": "for links: the absolute URL, else \"\"",
    "hidden": true/false (only visible after click/scroll interaction),
    "check": "a short exact string (3-40 chars) copied from the original that MUST appear in the redesign's HTML if this item was kept. Phone numbers, emails, distinctive names and numbers are ideal. Use the href path for links. Use \"\" only if nothing exact applies."
  }
]

Also return:
- "inner_page_notes": [{ "url": "...", "useful_facts": ["facts on this page that could back an addition to the home page"] }]
- "site_problems": ["concrete problems observed on the current site: broken or empty links, missing H1, weak or missing calls to action, outdated copyright year, missing contact details, inconsistent NAP, slow/heavy media, accessibility issues, etc. Only what the read shows."]
- "read_gaps": ["anything the machine read likely missed, e.g. 'site was read without a browser, script-rendered content may be missing'"]

THE SITE READ:
${crawlJson}`;
}

// Step 2: industry research, with web search where the model offers it.
export function researchPrompt(analysis, audience) {
  const hs = audienceOf(audience) === "homeservice";
  return `You are researching what an award-winning home page looks like for this specific industry, so three design teams can each invent an original direction.

Business: ${analysis.business_name}
Industry: ${analysis.industry}${analysis.sub_niche ? ` (${analysis.sub_niche})` : ""}
Location: ${analysis.location || "not stated"}
Audience: ${analysis.audience}
Primary conversion: ${analysis.primary_conversion}

Research current (this year) best practices for websites in THIS industry, using web search if you have it. Cover, concisely and specifically:
1. What buyers in this industry need to see in the first 15 seconds to trust a company enough to keep scrolling.
${hs ? HS_RESEARCH : `2. The page's main goal is to get the visitor to book a meeting with this business. What gets buyers in this industry to book a meeting (consultation, assessment, call, visit), what makes them hesitate, and the conversion patterns that work best (and the ones that hurt), with the reason.`}
3. Proof and trust signals buyers in this industry weigh most (certifications, guarantees, response times, reviews, case studies, licensing) and where on the page they belong.
4. Section order that suits this buyer's decision process.
5. Industry visual clichés to AVOID (the stock imagery and layouts every competitor uses), so the redesign stands out.
6. Motion and interaction ideas that would be genuinely meaningful for this industry (tie motion to what the business actually does), not decoration.
7. Accessibility, performance and local-SEO points that matter for this industry.
8. Two or three award-winning or widely admired sites in or near this industry and what specifically makes them work (describe the idea; never suggest copying them).

Write it as a tight, scannable brief in Markdown, under ${hs ? "1,800" : "1,200"} words. Cite sources inline as plain URLs where you used them. Do not invent statistics; if you quote a number, give its source.`;
}

// Step 3: the build. Each design model gets the same material.
export const MAX_GENERATED = Number(process.env.REDESIGN_MAX_GENERATED_IMAGES || 4);

export function designPrompt({ url, analysis, research, crawlJson, optionLabel, optionCount, publicJson, audience }) {
  const inventory = JSON.stringify(analysis.inventory, null, 1);
  const hs = audienceOf(audience) === "homeservice";
  return `${DESIGN_BRIEF}${hs ? ` ${HS_DESIGN_NOTE}` : ""}

${hs ? HS_MAIN_GOAL : MAIN_GOAL}

${hs ? HS_JOB_TOOL : ROI_CALCULATOR}

The given URL: ${url}
Business: ${analysis.business_name}
Industry: ${analysis.industry}${analysis.sub_niche ? ` (${analysis.sub_niche})` : ""}
Location: ${analysis.location || "not stated"}
Audience: ${analysis.audience}
Primary conversion: ${analysis.primary_conversion}
Main keyword (must appear in the new H1 or its subhead): "${analysis.main_keyword}"
Current brand cues (you may evolve them; keep the logo): ${JSON.stringify(analysis.brand)}

${CONTENT_RULES}

THE INVENTORY HAS BEEN DONE FOR YOU (rule 1). Below is every content item on the current home page, read from the rendered page including hidden content. Every item must be placed on your new page (rule 2) unless keeping it would be actively harmful, in which case leave it out and the separate audit will record why. Testimonials: verbatim, ellipsis trims only.

INVENTORY:
${inventory}

INDUSTRY RESEARCH (best practices for this industry${hs ? ", including the must / should / nice-to-have playbook: build every must-have the inventory can back" : ""}):
${research}

FULL SITE READ (home page blocks, hidden blocks, links, images, inner pages) for reference and backing (rule 5):
${crawlJson}
${
    publicJson
      ? `
PUBLIC PROFILES OUTSIDE THE WEBSITE (Google reviews and social profiles, read from their public pages, with sources). Use them as real backing and to get the business's voice right:
- You may quote Google reviews verbatim (ellipsis trims only) credited to the reviewer's first name and "Google review", and show the Google rating and review count exactly as given, linked to the Google listing.
- Use the social bios and posts for tone and for facts they state. Link to the profiles.
- Never change a number, never combine reviews, never invent anything that is not here. These are additions: they do not replace any inventory item.
${publicJson}
`
      : ""
  }

BUILD REQUIREMENTS
- You are building "${optionLabel}", one of ${optionCount || 3} competing directions a client will choose between. Make it unmistakably its own idea.
- Deliver ONE complete, self-contained HTML document: inline <style> and <script>. You may load Google Fonts and, if you truly need them, GSAP or Three.js from a well-known CDN (cdnjs, jsdelivr, unpkg). No other external code.
- Images: use as many of the client's own images from the site read as you can (absolute URLs): the logo, photos of their team, office, work and products, certification and partner badges, client logos. Their real photos are worth more than any illustration, so build the design around them; only leave one out if it is tiny, broken or clearly a stock placeholder. Never use stock photo URLs or placeholder services. Anything else must be art you make (SVG, CSS, canvas or WebGL) or a picture we generate for you.
- Generated pictures: when the design really needs a photo the client does not have (for example their region's skyline or landscape, the kind of place or equipment their customers deal with, a mood or texture for a section), ask for it with an <img> that has NO src, a data-generate attribute holding a detailed photographic description, a data-aspect of "16:9", "4:3", "1:1", "3:4" or "9:16", a real alt text, and width and height styling as you want it to appear. Example: <img data-generate="Early morning over the Denver skyline from a quiet office window, warm light, shallow depth of field, editorial photo" data-aspect="16:9" alt="Denver skyline at sunrise" style="width:100%;height:520px;object-fit:cover">. At most ${MAX_GENERATED} per page. The client's own photos always come first. Never ask for: logos, any readable text or signs, certificates, awards or badges, product screenshots, or people presented as the client's team, owner, customers or reviewers. People may appear only as anonymous figures in a scene (from behind, at a distance, or hands only). Never put a generated picture next to a name, quote or testimonial.
- Tone: echo the tone of voice of the original site (brand tone: ${analysis.brand?.tone || "read it from the inventory"}). If they are warm and folksy, stay warm and folksy; if they are formal and technical, stay formal. The design can be bold and new, but the business must still sound like itself, using their own words wherever possible.
- Motion: the first 15 seconds are a choreographed opening that tells this business's story${hs ? ", playing around the phone number and call button, which are never hidden or delayed" : ""}; then scroll-driven motion. Respect prefers-reduced-motion with a still, complete version. Keep it smooth (transform/opacity, requestAnimationFrame), no layout thrash, no blocking loaders longer than 1.5s, content readable without JS.
- Responsive from 360px to 2560px. Real semantic HTML: one H1, landmarks, alt text, visible focus, sufficient contrast.
- Links: keep every original link's destination as its ABSOLUTE original URL (tel: and mailto: too). The page is a demo; a script added afterwards intercepts link clicks and explains that, so do not build your own link handling or modal for that, and do not disable links. In-page anchors (#section) for your own navigation are fine.
- Any animated or counted-up number that is not a real figure from the inventory must carry a visible label such as "Illustration".
- Forms: keep the original form's fields; it does not need to submit anywhere.
- Put an HTML comment at the very top: <!-- ${optionLabel}: one sentence naming your concept -->

Output ONLY the HTML document, starting with <!doctype html>. No explanations before or after it.`;
}

// For the client page: why this direction looks the way it does, in plain
// words to the business owner. No model or AI names.
export function rationalePrompt({ analysis, research, concept, pageText, publicJson, imagesReused, generated, audience }) {
  const hs = audienceOf(audience) === "homeservice";
  const pick = (kinds, n) =>
    (analysis.inventory || [])
      .filter((i) => kinds.includes(i.kind))
      .slice(0, n)
      .map((i) => `- (${i.kind}) ${String(i.content).slice(0, 240)}`)
      .join("\n");
  const ownWords = pick(["headline", "claim", "service", "industry", "location", "award", "certification", "partner", "number"], 30);
  const testimonials = pick(["testimonial"], 6);
  const imgs = imagesReused && imagesReused.available ? `${imagesReused.used} of the ${imagesReused.available} images on their current site` : "unknown";
  return `You are writing the design notes that the owner of ${analysis.business_name} will read next to one proposed new home page. The goal: when the owner reads this, they think "this was made for me, not pulled from a template." So every point must name something specific and real about THEIR business, and say what we did about it on the page.

Write in plain, warm, everyday English, as the design team ("we") speaking to the owner ("you", "your customers"). No jargon (no "UX", "hero", "CTA", "above the fold", "conversion"). Never mention AI, models, tools, or how it was made.

Stay positive and helpful. Never criticise their current website or point out its flaws: no security warnings, errors, broken links, outdated pages, slowness or anything "missing". The owner should feel understood and looked after, never told off. Talk only about what we built for them and why.

Structure: four to six short sections. Start each section with a line beginning "## " and a short plain heading written about them (for example "## Built for the people who hire you" or "## Sounds like you"). Under each heading, one paragraph of two to four sentences. About 300 to 450 words in total. Pick from these angles, and SKIP any angle the evidence below does not support:
1. The big idea of this page, and what a visitor feels in the first few seconds.
2. Their customers: who they are (from the audience and the site's own words) and the specific worries or wants the page answers for them.
3. Their area: where they work, and how the page shows a local visitor they are close by and serve them. Only if a location is given.
4. Their voice: the tone of their current site and real words or phrases of theirs that we kept (quote two or three short ones exactly).
5. Their proof: their real photos we built around, their Google rating and reviews, what their Facebook, LinkedIn or Instagram says about them, their certifications, partners or awards. Use exact numbers and quote exactly.
${hs ? HS_RATIONALE_ANGLE : "6. Getting the visitor to take the next step: how the page leads visitors to book a meeting with them, and how the savings calculator helps their kind of customer see the value with their own numbers."}

The evidence rule, strictly: every specific fact, number, quote, place, customer type, review or social detail must come from the evidence below. Pattern sentences like "based on your customers, who are X, we did Y" are exactly what we want, but X must be in the evidence and Y must be visible in the page text. If you are not sure, leave it out. Do not invent results, promises, numbers or customer stories. Do not claim the page will increase sales.

EVIDENCE
Business: ${analysis.business_name}
Industry: ${analysis.industry}${analysis.sub_niche ? ` (${analysis.sub_niche})` : ""}
Where they work: ${analysis.location || "not stated (skip the area angle)"}
Who they sell to: ${analysis.audience || "not stated"}
What they want visitors to do: ${analysis.primary_conversion || (hs ? "call or request a callback" : "book a meeting")}
Tone of their current site: ${analysis.brand?.tone || "not stated"}
This direction's big idea: ${concept || "see the page text"}
Their own photos reused on this page: ${imgs}
Pictures we created for this design because their site had nothing suitable: ${generated && generated.length ? generated.map((g) => g.alt || g.prompt).join("; ") : "none"}. If there are any, say plainly that we made a few pictures for this design to show the idea and that they can be swapped for their own photos. Never call those their photos.
Their own words from the current site:
${ownWords || "- none listed"}
${testimonials ? `Testimonials on their current site:\n${testimonials}\n` : ""}What wins in their industry (research summary): ${String(research || "").slice(0, 2500)}
${publicJson ? `Their public profiles (Google reviews, social pages), quote exactly:\n${String(publicJson).slice(0, 3500)}\n` : "Their public profiles: none found (do not mention Google or social media).\n"}The new page's text, in order: ${String(pageText || "").slice(0, 6000)}`;
}

// The opening compliment on the client page: their standing, in their own words.
export function praisePrompt({ analysis, publicJson }) {
  const claims = (analysis.inventory || [])
    .filter((i) => ["headline", "claim", "award", "certification", "partner", "number", "location", "industry"].includes(i.kind))
    .slice(0, 30)
    .map((i) => `- ${String(i.content).slice(0, 200)}`)
    .join("\n");
  return `Write the opening compliment for a page we are showing the owner of ${analysis.business_name}. Two sentences, at most 55 words, addressed to them ("you", "your"). Celebrate their real standing: what they say about themselves (rankings, awards, partner levels, years in business, where they serve, who they serve), and their Google rating if given. Use their own claims as stated; do not add any claim, number or ranking that is not below. Warm, confident and plain. Never mention their website, never criticise anything, never mention AI. Answer with the two sentences only.

Business: ${analysis.business_name}
Industry: ${analysis.industry}
Where they work: ${analysis.location || "not stated"}
Who they serve: ${analysis.audience || "not stated"}
What they say about themselves:
${claims || "- nothing specific"}
${publicJson ? `Public profiles (Google rating, social bios):\n${String(publicJson).slice(0, 2000)}` : ""}`;
}

// Step 4: the separate content audit for one option (rule 6 and 7).
export function auditPrompt({ url, analysis, html, machineCheck, optionLabel, modelName, publicJson, audience }) {
  const hs = audienceOf(audience) === "homeservice";
  return `You are auditing a home page redesign against the original site's content inventory. Be exact and honest; the client will rely on this.

Original site: ${url}
Business: ${analysis.business_name} (${analysis.industry})
Redesign: ${optionLabel}, built by ${modelName}
Main keyword: "${analysis.main_keyword}"

${publicJson ? `PUBLIC PROFILES the page may also draw on (Google reviews, social profiles). Content from here is sourced, not invented, but any number or quote must match it exactly:\n${publicJson}\n\n` : ""}ORIGINAL INVENTORY (every item that was on the current home page):
${JSON.stringify(analysis.inventory, null, 1)}

INNER PAGE NOTES (backing for additions):
${JSON.stringify(analysis.inner_page_notes || [], null, 1)}

PROBLEMS SEEN ON THE CURRENT SITE (from the site read):
${JSON.stringify(analysis.site_problems || [], null, 1)}

AUTOMATED CHECK (exact-string search of the redesign's HTML for each item's "check" string; "missing" means the exact string was not found, which may still be a legitimate rewording):
${JSON.stringify(machineCheck, null, 1)}

THE REDESIGN'S HTML:
${html}

Write the content audit in Markdown with exactly these sections:

# Content audit: ${analysis.business_name}, ${optionLabel}

## Self-check
One line in the form "N of M placed, K dropped with reasons." Then one line on the main keyword (present in H1 or subhead, quote it) and one on links (do the original internal links still point to their original URLs?). ${hs ? HS_AUDIT_GOAL : `Then one line on the main goal: how clearly the page drives the visitor to book a meeting with the client (where the asks are, and whether they use the client's real contact routes). Then one line on the ROI calculator: is there one, does the visitor enter the inputs, are default assumptions labelled as illustrative estimates, and does its result lead to booking the meeting.`} Then any invented content you found in the redesign: stats, clients, quotes or awards that are NOT in the inventory, and any animated number not labelled as an illustration. Say "None found" if none.

## Content map
A table: | ID | Original block | Item (short) | Status | Where it lives now |
Status is one of: Placed, Reworded, Merged, Moved, Dropped. Every inventory ID appears once.

## Didn't make it
Each dropped item with the specific reason. If none, say so.

## Should add, backed
Additions supported by content elsewhere on their site, each with its source page URL.

## Should add, needs client
What to ask the client for: logos, case studies, proof numbers, team photos, and anything else the industry expects that the site lacks.

## Problems found on their current site
Concrete, specific, from the read.

Use the HTML to decide status, not the automated check alone. Never claim an item is placed unless you can see it in the HTML.`;
}

export const OPTION_LABELS = ["Option A", "Option B", "Option C", "Option D", "Option E", "Option F", "Option G"];

// Step 3b: choose three of the six models for THIS site, now that the
// industry, region, audience and best practices are known.
export function selectionPrompt({ analysis, research, pool, mode, audience }) {
  const families = pool
    .map((f) => `- key "${f.key}": ${f.label} by ${f.lab}, #${f.rank} on the Arena WebDev leaderboard right now.${f.profile ? " " + f.profile : ""}`)
    .join("\n");
  return `Three AI models will each design a competing home page redesign for this business. Choose which three of the available models should do it. ${
    mode === "prospect"
      ? `The available models are the ${pool.length} best-ranked models on the Arena WebDev leaderboard that are inexpensive enough for prospecting.`
      : `The available models are the current top ${pool.length} on the Arena WebDev leaderboard.`
  }

Business: ${analysis.business_name}
Industry: ${analysis.industry}${analysis.sub_niche ? ` (${analysis.sub_niche})` : ""}
Location / region: ${analysis.location || "not stated"}
Site language: ${analysis.language || "see brand and inventory"}
Audience: ${analysis.audience}
Primary conversion: ${analysis.primary_conversion}
Brand tone: ${analysis.brand?.tone || "not stated"}

Industry best-practice research:
${research.slice(0, 6000)}

Available models (only these keys are allowed):
${families}

${audienceOf(audience) === "homeservice" ? HS_SELECTION_GOAL : "The page's main goal is to get the visitor to book a meeting with the client."}

Pick the three that will give this particular client the strongest and most usefully DIFFERENT set of options, given the industry, region, language, audience and what the research says the page must do. Think about which strengths this job actually needs. Models from the same lab tend to share a taste, so prefer three different labs unless this job has a specific reason not to.

Be honest about uncertainty. If the site gives no real reason to prefer some models over others (for example, any three strong models would serve it equally well), set "clear_preference" to false and the app will draw three at random instead.

Answer with ONE JSON object and nothing else:
{
  "clear_preference": true or false,
  "rationale": "two or three sentences on what this job needs and why these three",
  "picks": [ { "family": "<key exactly as given>", "reason": "one sentence specific to this site" }, ... exactly 3, no duplicates ]
}`;
}
