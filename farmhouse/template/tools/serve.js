// serve.js: serve out/hosted at http://127.0.0.1:<port>/ws/<slug> with the SAME headers production
// sends (copied live from the WinTech checkout's serve.json), so CSP problems show up locally.
// usage: node tools/serve.js <site_dir>/out/hosted <slug> [port]
const http = require('http'), fs = require('fs'), path = require('path');
const [root, slug, port = 8770] = process.argv.slice(2);
if (!root || !slug) { console.error('usage: node tools/serve.js <out/hosted> <slug> [port]'); process.exit(1); }
const SERVE_JSON = 'C:/Users/SteveWinfiel_12vs805/Documents/WinTech Partnersv2/app/public/serve.json';
const hdrs = {};
try {
  for (const rule of JSON.parse(fs.readFileSync(SERVE_JSON, 'utf8')).headers || [])
    if (rule.source === '**' || rule.source === 'ws/**') for (const h of rule.headers) hdrs[h.key] = h.value;
} catch (e) { console.error('could not read', SERVE_JSON, '- using the preview CSP only'); }
hdrs['Content-Security-Policy'] ||= "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
delete hdrs['Strict-Transport-Security']; // meaningless on plain http and sticky in the browser
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8', '.xml':'application/xml' };
const base = `/ws/${slug}`;
http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/' ) { res.writeHead(302, { Location: base }); return res.end(); }
  // The page checker, loadable under the CSP (same origin) and never part of the site folder. In the browser tool:
  // await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/__check.js?' + Date.now(); s.onload = ok; s.onerror = no; document.head.append(s); }); window.__check
  if (p === '/__check.js') { res.writeHead(200, { ...hdrs, 'Content-Type': types['.js'] }); return res.end('window.__check = ' + fs.readFileSync(path.join(__dirname, 'check-page.js'), 'utf8')); }
  if (p === base + '/') { res.writeHead(301, { ...hdrs, Location: base }); return res.end(); }
  if (p !== base && !p.startsWith(base + '/')) { res.writeHead(404, hdrs); return res.end('Not found'); }
  // Production redirects /ws/<slug>/<page>/ to /ws/<slug>/<page> and serves that folder's index.html; do the same.
  if (p.length > base.length + 1 && p.endsWith('/')) { res.writeHead(301, { ...hdrs, Location: p.slice(0, -1) }); return res.end(); }
  let f = path.join(root, p === base ? 'index.html' : p.slice(base.length + 1));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!path.resolve(f).startsWith(path.resolve(root)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, hdrs); return res.end('Not found'); }
  res.writeHead(200, { ...hdrs, 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(f));
}).listen(+port, '127.0.0.1', () => console.log(`serving http://127.0.0.1:${port}${base}`));
