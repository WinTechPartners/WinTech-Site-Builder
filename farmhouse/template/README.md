# Partner site starter template

The shared scaffolding for Channel Evolved partner redesign concepts. The full process (research, art direction,
tools, images, gates, hosting) is in `C:\Users\SteveWinfiel_12vs805\Documents\WinTech-Site-Builder\partner-sites\PLAYBOOK.md`.
Read that first.

## Start

```bash
cp -r "C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites/template" "C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites/<slug>"
cd "C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites/<slug>"
py tools/build.py . --slug <slug>      # fails until every [[placeholder]] is filled: that is the point
```

## What is here

| Path | What it is | Edit it? |
|---|---|---|
| `src/index.html` | Home page: head, JSON-LD, hero, proof strip, industry teasers, services overview, TOOL:CALC, steps, reviews, CTA band. `[[...]]` = content to fill, `{{P}}` = asset prefix, `{{U:page}}` = link to another page (build fills both). | Yes, all of it |
| `src/pages/*.html` | Inner pages, each served at `/ws/<slug>/<name>`: services (detail per service, TOOL:CHECK), industries (tabs), about (story, TOOL:MAP), faq, contact (form). Add or drop pages per partner (PLAYBOOK Step 3). | Yes, all of it |
| `src/partials/nav.html`, `src/partials/footer.html` | Shared nav and footer (with cookie notice and the site.js tag), included on every page. | Yes |
| `src/brand.css` | Every color, font, radius and the hero look. Ships as a grayscale wireframe so an unfinished brand is obvious. | Replace all of it |
| `src/base.css` | Shared structure for every component, colored only through brand tokens. `.alt` sections remap the tokens. | Structure only, never colors |
| `src/site.js` | All behavior: nav, mobile menu, cookie notice, typewriter, tabs, calculator, quiz, map, reviews loop, reveal, count-up, preview form guard, plus `loopWhenVisible()` for the hero. Blocks skip themselves when their section is gone. | Yes; write the hero here |
| `src/img/` | `check.svg`, placeholder `logo.svg`. Add the partner logo and the 7 Runware `.webp` images. | Yes |
| `src/fonts/` | Empty. Fill with `tools/fetch-fonts.sh`. | Yes |
| `src/llms.txt`, `src/sitemap.xml` | Templates; fill with the partner's real URLs. | Yes |
| `src/partials/map.html`, `city-list.html` | Written by `tools/mapgen.py`; included by `<!--@include ...-->`. | Generated |
| `tools/build.py` | Builds every page (home plus `src/pages/`), inlines CSS, writes `out/desktop` and `out/hosted`, runs every static gate on every page and checks every cross-page link. | No |
| `tools/serve.js` | Local server at `/ws/<slug>` (and `/ws/<slug>/<page>`) with production's exact headers and CSP, plus the checker at `/__check.js`. | No |
| `tools/check-page.js` | Browser check: every text element's contrast (including over photos), size, labels, opacity, and overflow. | No |
| `tools/check-reveal.js` | Scrolls like a visitor without forcing reveals, then lists any text still under full opacity. Run by live-check.js before check-page.js. | No |
| `tools/live-check.js` | Headless Chrome runner for check-reveal.js and check-page.js at an exact width, plus every console error and warning. Use on the live URL at 375 and 1280; must print `RESULT: PASS`. | No |
| `tools/scan.js` | Channel Evolved Site Scanner wrapper. | No |
| `tools/mapgen.py` | Service-area map from US states or counties. `py tools/mapgen.py --list 05` lists Arkansas county ids. | No |
| `tools/fetch-fonts.sh` | Self-hosted woff2 plus license from Fontsource. | No |
| `tools/deploy.sh` | Locked, verified deploy of one slug to wintechpartners.com. Only after Steve says yes. `--dry-run` touches nothing. | No |
| `tools/live-versions.sh` | Live and checkout version of every preview. | No |
| `geo/` | us-atlas 3.0.1 `states-10m.json` and `counties-10m.json`. | No |

## Map example (counties)

```json
{"topo": "C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites/template/geo/counties-10m.json",
 "object": "counties", "keep": ["05115", "05149", "05029", "05071"], "served": ["05115"],
 "labels": "served", "width": 700, "links": true, "title": "Map of ProMAS service area in the Arkansas River Valley",
 "aria_suffix": " IT support",
 "cities": [{"name": "Russellville", "st": "AR", "lat": 35.278, "lon": -93.134, "url": "https://promas.net/contact/", "hq": true}]}
```

`py tools/mapgen.py map.json src/partials` writes `map.html` and `city-list.html`. Use only places the partner names, and their real page URLs.
(The ids and URL above only illustrate the format; look up the real ones.)

## Tested

On 2026-10-19 a filled sample built clean and passed check-page at 1280x800 and 375px under the production CSP, with no console errors. Every interaction was clicked through, maps were generated for Western states, Houston-area counties and South-Central Alaska boroughs, `deploy.sh --dry-run` ran end to end, and a second deploy stopped correctly at the lock.
