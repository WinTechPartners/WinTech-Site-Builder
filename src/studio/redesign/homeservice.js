// Home-service mode (Steve, 2026-12-20): the same Prospect process we run for
// tech partners, for very small service providers (plumbers, electricians,
// HVAC, lawn, tree, restoration, roofing and any other trade or niche).
// The page's goal is a phone call or a quick-callback request, not a meeting.
// Research builds a playbook (must / should / nice to have) for the trade,
// climbing to the parent industry when the niche itself has little written
// about it, so no business is ever turned away.
// Plan: https://claude.ai/artifact/NcyMpyyR1QjFrFcyHa8H9B

export const AUDIENCES = ["tech", "homeservice"];
export const audienceOf = (v) => (v === "homeservice" ? "homeservice" : "tech");

export const HS_DESIGN_NOTE =
  "This is a home-service business. The phone number and call button are visible from the very first moment; the opening motion plays around them, never in front of them.";

export const HS_MAIN_GOAL = `MAIN GOAL: This is a home-service business. The main goal of this page is to get the visitor to contact the business right now: a phone call, or a quick-callback request through the contact form. Every section and every call to action should move the visitor toward that. Use the client's real phone number (as a tel: link) and contact routes from the inventory. Put the proof that earns the call (Google rating and review count, license, insured, years in business, service area) right next to the ask.

JOB TYPE: decide from the inventory and research whether this business is mainly emergency (burst pipes, no heat, outages, water or storm damage), recurring (lawn, pest, pool, cleaning) or project work (roofing, fencing, remodels, custom builds), and design for it:
- emergency: the phone number, a tap-to-call button and any response promise must be visible on the very first paint, before any animation and with no loader. On phones, a call button stays fixed at the bottom of the screen.
- recurring: lead with the service area and "get my price"; the quick-quote form asks for the address.
- project: lead with finished work (the client's own photos) and "free estimate"; show financing if the client offers it.
Only say 24/7, emergency service, same-day, licensed, insured, bonded, certified, financing or a guarantee if the inventory or public profiles state it.

PHONE AND CONTACT, required:
- The phone number as a tel: link in the header, in the opening section and in the footer; on screens under 768px a sticky "Call now" bar.
- A short "Request a quick callback" form: name, phone, address or ZIP, what's wrong, best time to call. Keep any fields from the original form as well. It does not need to submit anywhere. A person at the business answers it, so say so honestly (for example "We'll call you back"). Do not build a chatbot, chat bubble or "chat with us" button.

TRUST AND LOCAL, wherever the inventory or public profiles back them:
- Google rating and review count, linked to the Google listing, and two or three recent reviews verbatim.
- License number, insured and bonded statements, certifications, years in business.
- The towns, neighborhoods or ZIPs served, written out in words.
- Services named the way homeowners search for them, each linking to its original page.
- Prices, fees, financing and guarantees exactly as the client states them.

DEMO VS PRODUCTION: this page is the demo of a full site. Links to service areas or "cities covered", individual services, reviews and about pages are normal links; the demo popup explains that the production site builds those sub-pages for AEO/SEO.`;

export const HS_JOB_TOOL = `JOB TOOL: Include one small interactive tool that helps this kind of customer. It replaces an ROI calculator. Choose what fits the job type, for example: a "what to do right now" checklist for an emergency (find the water shut-off, stay away from sparking outlets), a repair-or-replace helper, a price-per-visit estimator for recurring work, or a project size or cost range estimator. Rules:
- The visitor's own inputs, labelled controls that work by mouse, touch and keyboard, live results.
- Any default, rate or price not in the client's own content is visibly labelled as an illustrative estimate the visitor can change, never presented as the client's price or a promise.
- Its call to action is the main goal: call, or request a callback with these details.
- It is an addition, so it does not count against the inventory, and it must not push any inventory item off the page.`;

// Replaces item 2 of the research brief, plus the playbook the design teams use.
export const HS_RESEARCH = `2. The page's main goal is a phone call or a quick-callback request from a homeowner (or property manager). What makes this kind of customer pick up the phone right away, what makes them hesitate, and the patterns that work best (and the ones that hurt), with the reason. Say whether this business is mainly emergency, recurring or project work.

ALSO write a section "## Playbook" with three lists, each item followed by its reason and source:
- Must have
- Should have
- Nice to have
Start from what every home-service site needs (tap-to-call phone number, reviews with rating and count, license and insurance, service area, services named as homeowners search them, consistent name/address/phone, real photos), then add what this trade and this niche specifically need. If little is written about this exact niche, say so and use the nearest parent industry instead (for example: urban backyard chicken coops, then backyard structures and outdoor carpentry, then home improvement projects, then home services in general). Label each item with the level it came from: niche, parent industry, or general home services. Never refuse for lack of niche research.`;

export const HS_SELECTION_GOAL =
  "The page's main goal is to get a homeowner to call the business or request a quick callback, with the phone number visible from the first moment.";

export const HS_RATIONALE_ANGLE =
  "6. Getting the visitor to take the next step: how the page makes it easy to call them or ask for a quick callback (from a phone too), and how the small tool on the page helps their kind of customer.";

export const HS_AUDIT_GOAL =
  'Then one line on the main goal: is the phone number a tel: link in the header, the opening section and the footer, is there a sticky call bar on phones, and is there a quick-callback form (and no chatbot)? Then one line on the job tool: is there one, does the visitor enter the inputs, are default prices or rates labelled as illustrative estimates, and does its result lead to a call or callback request. Then one line on trust: are the Google rating, license or insurance and the service area shown where the inventory or profiles back them, and is any 24/7, emergency, licensed, insured or guarantee claim made that the inventory does not support.';

// Client page (/r/<id>) copy for trades: homeowner research, not B2B.
export const HOMEOWNER_STATS = [
  {
    figure: "97%",
    text: "of consumers read online reviews when choosing a local business, and 68% want at least a 4-star rating.",
    source: "BrightLocal, Local Consumer Review Survey 2026",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
  },
  {
    figure: "78%",
    text: "of homeowners say they are more likely to call a contractor that shows its pricing on its website.",
    source: "Roofing Contractor, 2025 homeowner survey",
    url: "https://roofingcontractor.com/articles/100649-2025-homeowner-roofing-survey-tracking-the-journey",
  },
  {
    figure: "52%",
    text: "of inbound calls to home-service businesses reach a person. The rest can go to the next company on the list.",
    source: "Invoca, Home Services Lead Conversion Benchmarks 2026",
    url: "https://invoca.com/reports/the-invoca-home-services-lead-conversion-benchmarks-report-2026",
  },
  {
    figure: "62%",
    text: "of homeowners are more likely to go ahead with a job when financing is offered.",
    source: "Housecall Pro, Home Service Spending Report 2026",
    url: "https://www.housecallpro.com/resources/home-service-spending-report-2026-release/",
  },
];

// The demo popup: what each kind of link becomes in the production site.
export const HS_DEMO_MESSAGE = {
  title: "This is a design preview",
  body:
    "This demo shows the style, look and feel of your new website, so only the home page is live. When you choose us, we build the full site in this same style, with every page and all of your content.",
  stay: "Keep exploring the design",
  leave: "Open this page on your current site",
  kinds: [
    {
      match: "(cities|city|areas?|service[- ]?areas?|locations?|counties|county|neighbou?rhoods?|towns?|zip)",
      title: "A page for every city you serve",
      body:
        "In the live site we build a separate page for each city and area you cover, enough sub-pages to put you in front of local searches and AI answers (AEO/SEO). This preview shows the home page only.",
    },
    {
      match: "(reviews?|testimonials?)",
      title: "Your reviews, front and center",
      body:
        "In the live site your reviews get their own page, kept up to date, because homeowners read reviews before they call. This preview shows the home page only.",
    },
    {
      match: "(about|our-story|team|who-we-are)",
      title: "Your story, on its own page",
      body: "In the live site your story, your team and your trucks get their own page. This preview shows the home page only.",
    },
  ],
  service: {
    title: "A page for every service",
    body:
      "In the live site each service gets its own page, written the way homeowners search for it, so you show up for each job you do (AEO/SEO). This preview shows the home page only.",
  },
  form: {
    title: "In the live site, this goes straight to you",
    body: "On your real website this form sends the request to you right away, so you can call the customer back. In this preview nothing is sent.",
  },
};

export const HS_OFFER = {
  url: process.env.HOMESERVICE_OFFER_URL || "https://homeservice.wintechpartners.com/",
  text: process.env.HOMESERVICE_OFFER_TEXT || "Want this website? Get it here",
};
