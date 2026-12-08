// scan.js: run the WinTech Site Scanner and print the score Steve uses (overall excludes analytics).
// usage: node tools/scan.js <url>     Gate: 90+ on the LIVE https URL after deploy.
// A localhost scan has no HTTPS or PageSpeed, so treat it as a rehearsal, not the result.
const { fullScan } = require('C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Scanner/lib/scanner');
fullScan(process.argv[2]).then(r => {
  console.log('OVERALL (analytics excluded):', r.scores.overall, r.scores.overall >= 90 ? 'PASS' : 'BELOW 90');
  for (const c of Object.values(r.scores.categories)) console.log(' ', c.name + ':', c.score);
  console.log('FINDINGS:'); r.findings.forEach(f => console.log(' -', f.cat, '|', f.issue));
}).catch(e => { console.error(e); process.exit(1); });
