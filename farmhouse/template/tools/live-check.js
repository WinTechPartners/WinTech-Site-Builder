// live-check.js: run tools/check-page.js in headless Chrome and report every console message.
// Works on the local server or the live site, and does not depend on the in-app browser pane
// (which freezes when hidden). Phones are emulated as real phones (mobile viewport, no scrollbar).
// usage: node tools/live-check.js <url> [width] [height]
//   node tools/live-check.js https://www.wintechpartners.com/ws/<slug> 375 812
//   node tools/live-check.js https://www.wintechpartners.com/ws/<slug> 1280 800
// PASS needs: check-reveal pass (every text fully visible after a real scroll), check-page pass, innerWidth equal to the requested width (wider means the page
// overflows and the phone zooms out), and zero console errors AND warnings.
const { spawn } = require('child_process');
const os = require('os'), path = require('path'), fs = require('fs');
const url = process.argv[2], W = +(process.argv[3] || 1280), H = +(process.argv[4] || 800);
if (!url) { console.error('usage: node tools/live-check.js <url> [width] [height]'); process.exit(2); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
const CHECK = fs.readFileSync(path.join(__dirname, 'check-page.js'), 'utf8').replace(/^\/\*[\s\S]*?\*\/\s*/, '');
const REVEAL = fs.readFileSync(path.join(__dirname, 'check-reveal.js'), 'utf8').replace(/^\/\*[\s\S]*?\*\/\s*/, '');
const port = 9300 + Math.floor(Math.random() * 600);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'live-check-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = code => { try { chrome.kill(); } catch (e) {} process.exit(code); };

(async () => {
  let tabs;
  for (let i = 0; i < 60 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch (e) { await sleep(250); } }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pending = {}; const msgs = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && pending[d.id]) { pending[d.id](d.result); delete pending[d.id]; }
    if (d.method === 'Log.entryAdded' && /error|warning/.test(d.params.entry.level)) msgs.push(`${d.params.entry.level}: ${d.params.entry.text}`);
    if (d.method === 'Runtime.consoleAPICalled' && /error|warning/.test(d.params.type)) msgs.push(`${d.params.type}: ${d.params.args.map(a => a.value ?? a.description).join(' ')}`);
    if (d.method === 'Runtime.exceptionThrown') msgs.push(`exception: ${d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text}`);
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 768 });
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'nc=' + Date.now() });
  await sleep(3000);
  // Scrolls like a visitor without forcing reveals; must run before check-page, which forces them on.
  const rv = await ev(REVEAL) || {pass: false, error: 'check-reveal returned nothing'};
  const c = await ev(`(()=>{const c=${CHECK};return {innerWidth,c}})()`);
  const r = c.c, fails = Object.values(r.fail || {}).flat();
  const widthOk = c.innerWidth === W;
  console.log(`url        ${url}`);
  console.log(`viewport   ${W}x${H}, page innerWidth ${c.innerWidth}${widthOk ? '' : '  <- page is wider than the screen'}`);
  console.log(`check-page pass=${r.pass} measured=${r.checked} overPhotos=${r.overMediaChecked} overflowPx=${r.overflowPx}${r.error ? ' error=' + r.error : ''}`);
  fails.slice(0, 20).forEach(f => console.log('  FAIL', JSON.stringify(f)));
  (r.overflowers || []).slice(0, 10).forEach(o => console.log('  OVERFLOW', o));
  console.log(`reveals    pass=${rv.pass} checked=${rv.checked}${rv.error ? ' error=' + rv.error : ''}`);
  (rv.stuck || []).slice(0, 10).forEach(s => console.log('  STUCK', JSON.stringify(s)));
  console.log(`console    ${msgs.length} error/warning message(s)`);
  msgs.forEach(m => console.log('  ' + m.slice(0, 400)));
  const ok = r.pass && rv.pass && widthOk && !msgs.length;
  console.log(ok ? 'RESULT: PASS' : 'RESULT: FAIL');
  ws.close(); done(ok ? 0 : 1);
})().catch(e => { console.error(e); done(2); });
