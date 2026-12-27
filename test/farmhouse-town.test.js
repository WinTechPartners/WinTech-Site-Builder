import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {townHero,townPlaces,townColor} from '../src/farmhouse-town.js';
import {buildTheme,contrast,hexToHsl} from '../src/farmhouse-theme.js';

const named=(...names)=>names.map(name=>({name}));
test('the town shows the kinds of places the partner names, each once, and plain offices when it names few',()=>{
  assert.deepEqual(townPlaces(named('K-12 Schools','Public Libraries','Local Government','Small Business','Non-profits')).map(p=>p.n),['School','Library','City Hall','Local business','Non-profit']);
  assert.deepEqual(townPlaces(named('Healthcare','Medical practices','Legal')).map(p=>p.n),['Clinic','Law firm','Local business']);
  assert.equal(townPlaces([]).length,3);assert.equal(townPlaces(named('Retail','Legal','Banking','Schools','Dental','Hotels')).length,5);
});
test('the light is the partner color, bright enough to glow, and a gray brand gets a default',()=>{
  const hue=c=>Math.round(hexToHsl(c)[0]),glow=townColor(buildTheme({primary:'#1d2e59'}));
  assert.ok(Math.abs(hue(glow)-hue('#1d2e59'))<=2);assert.ok(hexToHsl(glow)[2]>=56);
  assert.equal(townColor(buildTheme({primary:'#555555'})),'#7db4ff');
});
test('dark sections keep the brand button only where it stands out',()=>{
  const red=buildTheme({primary:'#c8102e'}).tokens,navy=buildTheme({primary:'#1d2e59'}).tokens;
  assert.equal(red['alt-btn'],red.btn);assert.notEqual(navy['alt-btn'],navy.btn);
  for(const t of [red,navy]){assert.ok(contrast(t['alt-btn'],t['alt-bg'])>=3);assert.ok(contrast(t['alt-btn-ink'],t['alt-btn'])>=4.5);}
});
test('each hero version has its own layout and evening, escapes the partner name, and loads a script that is in the template',()=>{
  const plan={partnerName:'A "B" & Sons, LLC',industries:named('Legal')},theme=buildTheme({primary:'#c8102e'});
  const pages=[0,1,2].map(v=>townHero(plan,theme,v,'<h1>Hi</h1>',''));
  assert.deepEqual(pages.map(p=>p.match(/data-layout="(\w+)" /)[1]+' '+p.match(/data-sky="(\w+)"/)[1]),['left ember','right blue','center violet']);
  for(const p of pages){assert.ok(p.includes('data-name="A &quot;B&quot; &amp; Sons"'));assert.ok(p.includes('id="town-pause"'));assert.ok(p.includes('{{P}}town.js'));}
  const bundle=fs.readFileSync(new URL('../farmhouse/template/src/town.js',import.meta.url),'utf8');
  for(const blocked of ['eval(','new Function','data:image'])assert.ok(!bundle.includes(blocked),blocked);
});
