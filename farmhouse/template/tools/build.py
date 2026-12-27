# build.py: turn src/ into two finished copies of the site and run the static quality gates.
#   out/desktop : relative paths, opens straight from disk (the copy Steve reviews)
#   out/hosted  : /ws/<slug>/ paths, data-preview, noindex, concept banner (the copy deploy.sh ships)
# Pages: src/index.html is the home page. Every src/pages/<name>.html becomes <name>/index.html,
# served at /ws/<slug>/<name>. Link between pages with {{U:name}} ({{U:}} is home), for example
# href="{{U:services}}#backup". Assets use {{P}}. Shared chrome lives in partials: <!--@include partials/nav.html-->.
# usage: py tools/build.py <site_dir> --slug <slug>
# Exit code 1 when any FAIL gate trips. Fix every FAIL; read every WARN.
import sys, os, re, json, shutil, html as H, argparse
sys.stdout.reconfigure(encoding='utf-8', errors='replace')  # Windows consoles choke on stars and curly quotes

ap = argparse.ArgumentParser()
ap.add_argument('site_dir', nargs='?', default='.')
ap.add_argument('--slug', required=True)
a = ap.parse_args()
SITE = os.path.abspath(a.site_dir); SRC = os.path.join(SITE, 'src'); OUT = os.path.join(SITE, 'out'); SLUG = a.slug
fails, warns = [], []
def FAIL(m): fails.append(m)
def WARN(m): warns.append(m)
def read(p): return open(p, encoding='utf-8').read()

# ---------- assemble ----------
PAGES = {'': read(os.path.join(SRC, 'index.html'))}  # '' is home; other keys are folder names
pdir = os.path.join(SRC, 'pages')
if os.path.isdir(pdir):
    for f in sorted(os.listdir(pdir)):
        if f.endswith('.html'):
            name = f[:-5]
            if not re.fullmatch(r'[a-z0-9-]+', name): FAIL(f'page file pages/{f}: use lowercase letters, digits and hyphens only')
            PAGES[name] = read(os.path.join(pdir, f))
def include(m):
    p = os.path.join(SRC, m.group(1).strip())
    if not os.path.exists(p): FAIL(f'include not found: {m.group(1).strip()} (run tools/mapgen.py, or delete that TOOL block)'); return ''
    return read(p)
css = read(os.path.join(SRC, 'base.css')) + '\n' + read(os.path.join(SRC, 'brand.css'))
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)  # comments stay in src/ only
js = read(os.path.join(SRC, 'site.js'))
for k in PAGES:
    PAGES[k] = re.sub(r'<!--@include\s+(.+?)-->', include, PAGES[k]).replace('{{CSS}}', css)
m = re.search(r'<meta property="og:site_name" content="([^"]*)"', PAGES[''])
partner = H.unescape(m.group(1)) if m else SLUG

def variant(name, hosted):
    p = PAGES[name]
    up = '../' if name else ''
    def url(mm):
        t = mm.group(1)
        if t and t not in PAGES and not os.path.isdir(os.path.join(SRC, t)): FAIL(f'{name or "home"}: link {{{{U:{t}}}}} points at a page that does not exist')
        if hosted: return f'/ws/{SLUG}/{t}' if t else f'/ws/{SLUG}'
        return f'{up}{t}/index.html' if t else f'{up}index.html'
    p = re.sub(r'\{\{U:([a-z0-9/-]*)\}\}', url, p)
    p = p.replace('{{P}}', f'/ws/{SLUG}/' if hosted else up).replace('{{SLUG}}', SLUG)
    if hosted:
        assert p.count('<html lang=') == 1, f'{name or "home"}: needs exactly one <html lang=...>'
        p = p.replace('<html lang=', '<html data-preview="1" lang=', 1)
        vp = '<meta name="viewport" content="width=device-width, initial-scale=1">'
        assert vp in p, f'{name or "home"}: viewport meta missing'
        p = p.replace(vp, vp + '\n<meta name="robots" content="noindex,nofollow,noarchive">', 1)
        p = p.replace('<!--CONCEPT-->', f'<div class="concept" role="note">Independent redesign concept by WinTech Partners for {H.escape(partner)}. <a href="/ws/list">All partner previews</a></div>', 1)
    else:
        p = p.replace('<!--CONCEPT-->', '', 1)
    return re.sub(r'[ \t]*<!--.*?-->[ \t]*\n?', '', p, flags=re.S)  # template notes never ship

def emit(dirname, hosted):
    d = os.path.join(OUT, dirname)
    if os.path.isdir(d): shutil.rmtree(d)
    os.makedirs(d)
    for sub in ['img', 'fonts', 'products']:
        if os.path.isdir(os.path.join(SRC, sub)): shutil.copytree(os.path.join(SRC, sub), os.path.join(d, sub))
    for f in ['scene.js', 'favicon.svg', 'llms.txt', 'llms-full.txt', 'data.json', 'robots.txt', 'sitemap.xml']:
        if os.path.exists(os.path.join(SRC, f)): shutil.copy(os.path.join(SRC, f), os.path.join(d, f))
    built = {}
    for name in PAGES:
        p = variant(name, hosted)
        os.makedirs(os.path.join(d, name), exist_ok=True)
        open(os.path.join(d, name, 'index.html'), 'w', encoding='utf-8', newline='\n').write(p)
        # The main site's serve.json still rewrites /ws/<slug>/services and /about (and /privacy, /terms) to
        # <name>.html, from the old builder. Ship that file too, so those pages are not 404s in production.
        if hosted and name: open(os.path.join(d, name + '.html'), 'w', encoding='utf-8', newline='\n').write(p)
        built[name] = p
    open(os.path.join(d, 'site.js'), 'w', encoding='utf-8', newline='\n').write(js)
    return d, built

emit('desktop', False)
nf = len(fails)
HD, HP = emit('hosted', True)
del fails[nf:]  # link errors were already reported by the desktop pass

# ---------- gates ----------
# Built from character codes so this file itself stays free of the characters it hunts for.
DASHES = [chr(0x2014), chr(0x2013), chr(0x2012), chr(0x2015), '&' + 'mdash;', '&' + 'ndash;', '&#8212;', '&#8211;', '&#x2014;', '&#x2013;', '\\u2014', '\\u2013']
texts = {'site.js': js}
for name, p in HP.items(): texts[(name + '/' if name else '') + 'index.html'] = p
for f in ['llms.txt', 'llms-full.txt', 'data.json', 'robots.txt', 'sitemap.xml']:
    if os.path.exists(os.path.join(HD, f)): texts[f] = read(os.path.join(HD, f))
for f, t in texts.items():
    n = sum(t.count(d) for d in DASHES)
    if n: FAIL(f'{n} em/en dash(es) in {f}. Use commas, colons, periods or parentheses.')
    if not f.endswith('index.html') and '[[' in t: FAIL(f'unfilled [[placeholders]] in {f}')
for t in ['eval(', 'new Function', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'import(']:
    # The one allowed fetch is the channel lead form, which posts only to the https .../channel/v1/lead URL in form.dataset.channel (checked below).
    if t == 'fetch(' and js.count('fetch(') == 1 and 'form.dataset.channel' in js: continue
    if t in js: FAIL(f'site.js uses {t} (blocked by CSP)')
if re.search(r'url\(\s*["\']?https?:', css): FAIL('external url() in CSS (fonts and images must be self-hosted)')
if '@import' in css: FAIL('@import in CSS')

# Brand token contrast (hex tokens only)
def hexrgb(h):
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
def lum(rgb):
    c = [v / 255 for v in rgb]; c = [v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4 for v in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def ratio(a, b):
    x, y = lum(hexrgb(a)), lum(hexrgb(b)); return (max(x, y) + .05) / (min(x, y) + .05)
brand = read(os.path.join(SRC, 'brand.css'))
tok = {k: v for k, v in re.findall(r'--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b', brand)}
PAIRS = [('text', 'bg'), ('muted', 'bg'), ('accent', 'bg'), ('link', 'bg'), ('text', 'surface'), ('muted', 'surface'), ('accent', 'surface'), ('link', 'surface'), ('btn-ink', 'btn'),
         ('alt-text', 'alt-bg'), ('alt-muted', 'alt-bg'), ('alt-accent', 'alt-bg'), ('alt-link', 'alt-bg'), ('alt-text', 'alt-surface'), ('alt-muted', 'alt-surface'), ('alt-accent', 'alt-surface'), ('alt-btn-ink', 'alt-btn'),
         ('card-text', 'card-bg'), ('card-muted', 'card-bg'), ('card-accent', 'card-bg'), ('card-link', 'card-bg'), ('card-bg', 'card-accent'), ('yes-ink', 'yes-bg'), ('no-ink', 'no-bg')]
for fg, bg in PAIRS:
    if fg not in tok or bg not in tok: WARN(f'token --{fg} or --{bg} is not a plain hex color, so its contrast was not checked here'); continue
    r = ratio(tok[fg], tok[bg])
    if r < 4.5: FAIL(f'--{fg} {tok[fg]} on --{bg} {tok[bg]} is {r:.2f}:1 (needs 4.5)')
nb = re.search(r'--nav-bg\s*:\s*rgba\([^)]*,\s*([\d.]+)\s*\)', brand)
if nb and float(nb.group(1)) < .9: WARN('--nav-bg alpha under .9: nav text may lose contrast over busy content')

def px(v, unit): return float(v) * (16 if unit == 'rem' else 1)
pre = f'/ws/{SLUG}/'
titles, total_words, page_words = {}, 0, {}
for name, body in HP.items():
    tag = name or 'home'
    left = sorted(set(re.findall(r'\[\[[^\]]{0,60}\]\]', body)))
    if left: FAIL(f'{tag}: {len(left)} unfilled [[placeholders]], e.g. {", ".join(left[:6])}')
    if '{{' in body: FAIL(f'{tag}: leftover {{{{...}}}} build token')

    # CSP: script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'none'; form-action 'none'
    for s in re.findall(r'<script\b[^>]*>', body):
        if 'src=' not in s and 'application/ld+json' not in s: FAIL(f'{tag}: inline script blocked by CSP: {s}')
    for t in re.findall(r'<[a-zA-Z][^>]*\son[a-z]+\s*=[^>]*>', body): FAIL(f'{tag}: inline event handler blocked by CSP: {t[:90]}')
    if 'javascript:' in body.lower(): FAIL(f'{tag}: javascript: URL')
    if re.search(r'(?:src|href|srcset)\s*=\s*["\']\s*data:|url\(\s*["\']?\s*data:', body): FAIL(f'{tag}: data: URI (CSP img-src/font-src self only)')
    for ln in re.findall(r'<link\b[^>]*>', body):
        rel = (re.search(r'rel="([^"]*)"', ln) or [None, ''])[1]
        href = (re.search(r'href="([^"]*)"', ln) or [None, ''])[1]
        if 'stylesheet' in rel: FAIL(f'{tag}: <link rel=stylesheet> is blocked by CSP (style-src has no self); inline the CSS: {ln[:90]}')
        if rel in ('preload', 'modulepreload', 'icon', 'apple-touch-icon', 'manifest') and re.match(r'https?:', href): FAIL(f'{tag}: external {rel}: {href}')
    for t in re.findall(r'<(?:script|img|source|video|audio|track)\b[^>]*\ssrc="https?:[^"]*"', body): FAIL(f'{tag}: external resource blocked by CSP: {t[:100]}')
    for t in ['<iframe', '<object', '<embed']:
        if t in body: FAIL(f'{tag}: {t}> is blocked by CSP')
    for t in re.findall(r'data-channel="([^"]*)"', body):
        if not re.match(r'https://[a-z0-9.-]+/channel/v1/lead$', t): FAIL(f'{tag}: data-channel must be an https .../channel/v1/lead URL: {t[:90]}')
    if re.search(r'<form\b[^>]*\saction=', body): FAIL(f'{tag}: form with an action (form-action none; a mailto: action logs a Mixed Content warning)')

    # Readable text: 13px minimum
    for m in re.finditer(r'font-size\s*:\s*([\d.]+)(px|rem)', body):
        if px(m.group(1), m.group(2)) < 13: FAIL(f'{tag}: font-size {m.group(1)}{m.group(2)} is under 13px')
    for m in re.finditer(r'\bfont\s*:([^;}"]*)', body):
        sz = re.search(r'(?<![\w-])([\d.]+)(px|rem)\b', m.group(1))
        if sz and px(sz.group(1), sz.group(2)) < 13: FAIL(f'{tag}: font shorthand {sz.group(0)} is under 13px: font:{m.group(1).strip()[:60]}')
    if re.search(r'font-size="\d', body): WARN(f'{tag}: SVG font-size attributes found; their rendered size scales with the viewBox, so measure them in the browser at 375px')

    # SEO and structure (what the WinTech scanner rewards), on every page
    t = re.search(r'<title>(.*?)</title>', body, re.S)
    tt = H.unescape(t.group(1)).strip() if t else ''
    if not 10 <= len(tt) <= 60: FAIL(f'{tag}: <title> is {len(tt)} characters (needs 10 to 60)')
    if tt in titles: FAIL(f'{tag}: <title> repeats the {titles[tt]} page; every page needs its own')
    titles[tt] = tag
    if len(re.findall(r'<h1\b', body)) != 1: FAIL(f'{tag}: page needs exactly one <h1>')
    if '<meta name="description"' not in body: FAIL(f'{tag}: meta description missing')
    can = re.search(r'<link rel="canonical" href="([^"]*)"', body)
    if not can or 'wintechpartners' in can.group(1): FAIL(f'{tag}: canonical must point at the partner\'s real page (its matching page, or its home page)')
    if not re.search(r'<nav\b', body): FAIL(f'{tag}: no <nav>; include partials/nav.html so every page can reach the others')
    for img in re.findall(r'<img\b[^>]*>', body):
        if ' alt=' not in img: FAIL(f'{tag}: img without alt: {img[:80]}')
        if ' width=' not in img or ' height=' not in img: WARN(f'{tag}: img without width/height (layout shift): {img[:80]}')
    summaries = {H.unescape(re.sub(r'<[^>]+>', '', s)).strip() for s in re.findall(r'<summary>(.*?)</summary>', body, re.S)}
    for blk in re.findall(r'<script type="application/ld\+json">(.*?)</script>', body, re.S):
        try: data = json.loads(blk)
        except Exception as e: FAIL(f'{tag}: JSON-LD does not parse: {e}'); continue
        for node in data.get('@graph', [data]):
            if node.get('@type') == 'FAQPage':
                qs = [q.get('name', '') for q in node.get('mainEntity', [])]
                miss = [q for q in qs if q not in summaries]
                if miss: WARN(f'{tag}: {len(miss)} FAQPage question(s) not shown as a <summary> on this page, e.g. "{miss[0][:60]}"')
                if len(qs) != len(summaries): WARN(f'{tag}: FAQPage has {len(qs)} questions, the page shows {len(summaries)}')

    # Every same-page #anchor and id reference resolves
    ids = set(re.findall(r'\sid="([^"]+)"', body))
    for ref in set(re.findall(r'href="#([^"]+)"', body)):
        if ref not in ids: FAIL(f'{tag}: link to #{ref} but no element has that id')
    for attr in ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for']:
        for ref in re.findall(rf'\s{attr}="([^"]+)"', body):
            for r in ref.split():
                if r not in ids: FAIL(f'{tag}: {attr}="{r}" points at a missing id')
    # Links to another page's #anchor resolve too
    for target, frag in re.findall(r'href="/ws/' + re.escape(SLUG) + r'/?([a-z0-9/-]*)#([^"]+)"', body):
        other = HP.get(target.strip('/'))
        if other is not None and f'id="{frag}"' not in other: FAIL(f'{tag}: link to {target or "home"}#{frag} but that page has no id="{frag}"')

    # Every local asset the hosted page references exists
    for ref in set(re.findall(r'(?:src|href)="(' + re.escape(pre) + r'[^"#?]*)"', body) + re.findall(r'url\((' + re.escape(pre) + r'[^)"\']*)\)', body)):
        rel = ref[len(pre):]
        if not (os.path.exists(os.path.join(HD, rel)) or os.path.exists(os.path.join(HD, rel, 'index.html'))): FAIL(f'{tag}: missing asset or page: {ref}')

    words = len(re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style)\b.*?</\1>', ' ', body, flags=re.S)).split())
    page_words[tag] = words; total_words += words
    if name and words < 300: WARN(f'{tag}: {words} visible words; a thin page will not rank. Give it real content or fold it into another page')
    if name == 'services' and words < 950: WARN(f'services: {words} visible words; the playbook scans this page too and it needs about 1,000+')
    if len(re.findall(r'<h2\b', body)) < (3 if not name else 2): WARN(f'{tag}: fewer than {3 if not name else 2} <h2> headings')

if page_words['home'] < 950: WARN(f'home: {page_words["home"]} visible words; the scanner scans the home page alone and wants about 1,000+ (ProMAS home: 985 by this count, Content 90)')
ff = [f for f in os.listdir(os.path.join(HD, 'fonts'))] if os.path.isdir(os.path.join(HD, 'fonts')) else []
if not [f for f in ff if f.endswith('.woff2')]: WARN('no self-hosted .woff2 fonts yet (system fonts only)')

# Images and weight
imgdir = os.path.join(HD, 'img'); webps = []
if os.path.isdir(imgdir):
    for f in os.listdir(imgdir):
        kb = os.path.getsize(os.path.join(imgdir, f)) / 1024
        if f.endswith('.webp'): webps.append(f)
        if kb > 300: WARN(f'img/{f} is {kb:.0f} KB (keep each image under 300 KB)')
if len(webps) < 7: WARN(f'{len(webps)} .webp images in img/ (the playbook asks for at least 7 Runware images)')

# ---------- report ----------
print(f'built {SLUG}: {os.path.join(OUT, "desktop")} and {HD}')
print(f'  {len(HP)} page(s), {sum(len(p) for p in HP.values()) // 1024} KB html, {len(js) // 1024} KB js, {len(webps)} webp images, {total_words} words')
print('  ' + ', '.join(f'{k} {v}' for k, v in page_words.items()))
for w in warns: print('  WARN', w)
for f in fails: print('  FAIL', f)
print('RESULT:', 'FAIL' if fails else 'PASS', f'({len(fails)} fail, {len(warns)} warn)')
sys.exit(1 if fails else 0)
