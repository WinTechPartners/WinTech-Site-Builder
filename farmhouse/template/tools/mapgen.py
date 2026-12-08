# mapgen.py: build the service-area map partials from us-atlas TopoJSON (states or counties).
# usage: py tools/mapgen.py map.json src/partials
# Writes partials/map.html (inline SVG) and partials/city-list.html, both styled by base.css.
# map.json example (see the template README for a county example):
# {"topo": "C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites/template/geo/states-10m.json",
#  "object": "states", "keep": {"41": "Oregon", "06": "California"}, "served": ["41"],
#  "labels": "served", "width": 700, "links": true, "title": "Map of PARTNER service cities",
#  "cities": [{"name": "Grants Pass", "st": "OR", "lat": 42.439, "lon": -123.328, "url": "https://...", "hq": true}]}
# Ids are FIPS codes: 2 digits for states, 5 for counties (state + county). Only cities the partner names.
# "keep" may also be a plain list of ids; the atlas's own names are used then.
# Find ids: py tools/mapgen.py --list 48    (counties of Texas; 'states' lists all states)
import json, math, sys, os, html

GEO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'geo')
if sys.argv[1] == '--list':
    st = sys.argv[2]
    t = json.load(open(os.path.join(GEO, 'states-10m.json' if st == 'states' else 'counties-10m.json'), encoding='utf-8'))
    geoms = t['objects']['states' if st == 'states' else 'counties']['geometries']
    for g in sorted(geoms, key=lambda g: g['id']):
        if st == 'states' or g['id'].startswith(st): print(g['id'], g['properties']['name'])
    sys.exit()

cfg = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]
topo = json.load(open(cfg['topo'], encoding='utf-8'))
if isinstance(cfg['keep'], list):
    names = {g['id']: g['properties']['name'] for g in topo['objects'][cfg['object']]['geometries']}
    cfg['keep'] = {k: names.get(k, k) for k in cfg['keep']}
sx, sy = topo['transform']['scale']; tx, ty = topo['transform']['translate']
arcs = []
for arc in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in arc:
        x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)

def ring(idxs):
    pts = []
    for i in idxs:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts.extend(a if not pts else a[1:])
    return [(lon - 360 if lon > 0 else lon, lat) for lon, lat in pts]  # Aleutians cross 180 degrees

keep = cfg['keep']; served = set(cfg.get('served', []))
geoms = {g['id']: g for g in topo['objects'][cfg['object']]['geometries'] if g.get('id') in keep}
missing = [k for k in keep if k not in geoms]
if missing: sys.exit(f'ids not found in {cfg["object"]}: {missing}')
shapes = {}
for gid, g in geoms.items():
    polys = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]
    shapes[gid] = [ring(r) for poly in polys for r in poly]

pts = [p for rs in shapes.values() for r in rs for p in r] + [(c['lon'], c['lat']) for c in cfg['cities']]
lon0, lon1 = min(p[0] for p in pts), max(p[0] for p in pts); lat0, lat1 = min(p[1] for p in pts), max(p[1] for p in pts)
pad = cfg.get('pad', .04); dl, dt = (lon1 - lon0) * pad, (lat1 - lat0) * pad
lon0, lon1, lat0, lat1 = lon0 - dl, lon1 + dl, lat0 - dt, lat1 + dt
C = math.cos(math.radians((lat0 + lat1) / 2)); W = cfg.get('width', 700); K = W / ((lon1 - lon0) * C); Hh = round((lat1 - lat0) * K)
proj = lambda lon, lat: ((lon - lon0) * C * K, (lat1 - lat) * K)

def area(r): return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]))) / 2
def centroid(r):
    a = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1])) / 2 or 1e-9
    cx = sum((x0 + x1) * (x0 * y1 - x1 * y0) for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1])) / (6 * a)
    cy = sum((y0 + y1) * (x0 * y1 - x1 * y0) for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1])) / (6 * a)
    return cx, cy

simp = cfg.get('simplify', 1.2); e = html.escape
paths, labels = [], []
lab = cfg.get('labels', 'served')
for gid, rs in shapes.items():
    d = ''; big = None
    for r in rs:
        pr = [proj(*p) for p in r]
        if area(pr) < cfg.get('min_ring_px', 3): continue
        seg, last = [], None
        for x, y in pr:
            if last and math.hypot(x - last[0], y - last[1]) < simp: continue
            seg.append(f'{x:.1f},{y:.1f}'); last = (x, y)
        if len(seg) > 2: d += 'M' + 'L'.join(seg) + 'Z'
        if not big or area(pr) > area(big): big = pr
    on = gid in served
    paths.append(f'<path class="st{" st-on" if on else ""}" d="{d}"><title>{e(keep[gid])}</title></path>')
    if big and (lab == 'all' or (lab == 'served' and on) or (isinstance(lab, list) and gid in lab)):
        cx, cy = cfg.get('label_at', {}).get(gid) and proj(*cfg['label_at'][gid]) or centroid(big)
        labels.append(f'<text class="stl{" stl-on" if on else ""}" x="{cx:.0f}" y="{cy:.0f}">{e(keep[gid])}</text>')

cities = [dict(c, x=round(proj(c['lon'], c['lat'])[0], 1), y=round(proj(c['lon'], c['lat'])[1], 1)) for c in cfg['cities']]
hq = next((c for c in cities if c.get('hq')), None)
links = ''
if cfg.get('links') and hq:
    links = ''.join(f'<path class="link" d="M{hq["x"]},{hq["y"]} Q{(hq["x"] + c["x"]) / 2:.1f},{min(hq["y"], c["y"]) - 40:.1f} {c["x"]},{c["y"]}"/>' for c in cities if c is not hq)
dots = ''.join(
    f'<a class="city{" hq" if c.get("hq") else ""}" href="{e(c["url"])}" data-city="{e(c["name"])}, {e(c["st"])}" aria-label="{e(c["name"])}, {e(c["st"])}{e(cfg.get("aria_suffix", ""))}"><title>{e(c["name"])}, {e(c["st"])}{e(cfg.get("aria_suffix", ""))}</title>'
    f'<circle class="pulse" cx="{c["x"]}" cy="{c["y"]}" r="{10 if c.get("hq") else 7}"/><circle class="dot" cx="{c["x"]}" cy="{c["y"]}" r="{6.5 if c.get("hq") else 4.5}"/></a>'
    for c in cities)
svg = f'<svg viewBox="0 0 {W} {Hh}" role="img" aria-labelledby="mapT"><title id="mapT">{e(cfg["title"])}</title>{"".join(paths)}{"".join(labels)}{links}{dots}</svg>'
clist = '<ul class="city-list">' + ''.join(f'<li><a href="{e(c["url"])}">{e(c["name"])}, {e(c["st"])}{" (headquarters)" if c.get("hq") else ""}</a></li>' for c in cities) + '</ul>'
os.makedirs(out, exist_ok=True)
open(os.path.join(out, 'map.html'), 'w', encoding='utf-8', newline='\n').write(svg)
open(os.path.join(out, 'city-list.html'), 'w', encoding='utf-8', newline='\n').write(clist)
print(f'map {W}x{Hh}, {len(paths)} shapes, {len(labels)} labels, {len(cities)} cities, {len(svg) // 1024} KB -> {out}')
