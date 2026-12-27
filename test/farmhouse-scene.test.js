import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sceneHero,sceneFor,sceneFile,sceneShapes,GALLERY,townPlaces,townColor} from '../src/farmhouse-scene.js';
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
const partner=(partnerName,services=['Managed IT','Cyber Security','Cloud Backup'])=>({partnerName,industries:named('Legal'),services:named(...services)});
test('each hero version has its own layout, evening and scene, and escapes the partner name',()=>{
  const plan=partner('A "B" & Sons, LLC'),theme=buildTheme({primary:'#c8102e'});
  const pages=[0,1,2].map(v=>sceneHero(plan,theme,v,'<h1>Hi</h1>',''));
  assert.deepEqual(pages.map(p=>p.match(/data-layout="(\w+)" /)[1]+' '+p.match(/data-sky="(\w+)"/)[1]),['left ember','right blue','center violet']);
  assert.equal(new Set([0,1,2].map(v=>sceneFor(plan,v))).size,3);assert.ok(![0,1,2].some(v=>sceneFor(plan,v)==='lighthouse'));
  for(const p of pages){assert.ok(p.includes('data-name="A &quot;B&quot; &amp; Sons"'));assert.ok(p.includes('id="scene-pause"'));assert.ok(p.includes('{{P}}scene.js'));}
});
test('partners do not all open on the same scene, and only a partner that sells security gets the shield',()=>{
  const names=['Acme IT','Bluegrass Networks','Harbor Tech','ProMAS','Summit Systems','Lakeside IT','Pioneer Tech','Redwood IT','Keystone IT','Delta Tech'];
  assert.ok(new Set(names.map(n=>sceneFor(partner(n),0))).size>=2);
  for(const n of names)for(const v of [0,1,2])assert.notEqual(sceneFor(partner(n,['Managed IT','Cabling']),v),'shield');
  assert.deepEqual([0,1,2].map(v=>sceneFor(partner('Acme IT',['Cabling']),v)),['swarm','town','town'],'no security, so swarm leads and the cooled town only backs it up');
  assert.ok(names.every(n=>sceneFor(partner(n),0)!=='town'));
});
test('the swarm pictures come from the partner services',()=>{
  assert.deepEqual(sceneShapes(named('Cyber Security','Email Security','Cloud Hosting','Payroll')).map(s=>s.k+':'+s.n),['shield:Cyber Security','cloud:Cloud Hosting']);
  assert.equal(sceneShapes(named('Payroll')).length,1);
});
test('every gallery scene ships a script the site security rules allow',()=>{
  for(const scene of Object.keys(GALLERY)){const code=sceneFile({...partner('X'),scene},0);assert.ok(code.length>1000);for(const blocked of ['eval(','new Function','data:image'])assert.ok(!code.includes(blocked),scene+' '+blocked);}
});
