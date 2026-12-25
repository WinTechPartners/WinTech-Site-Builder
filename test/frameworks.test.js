import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {FRAMEWORKS,FRAMEWORK_IDS,fontFiles} from '../src/farmhouse-frameworks.js';
import {buildTheme,brandCss,contrast} from '../src/farmhouse-theme.js';
import {frameworkPool,assignFramework,withVariety,FONTS} from '../src/farmhouse.js';

// The same pairs build.py fails on, plus the Almanac ink band that build.py does not know about.
const PAIRS=[['text','bg'],['muted','bg'],['accent','bg'],['link','bg'],['text','surface'],['muted','surface'],['accent','surface'],['link','surface'],['btn-ink','btn'],
  ['alt-text','alt-bg'],['alt-muted','alt-bg'],['alt-accent','alt-bg'],['alt-link','alt-bg'],['alt-text','alt-surface'],['alt-muted','alt-surface'],['alt-accent','alt-surface'],['alt-btn-ink','alt-btn'],
  ['card-text','card-bg'],['card-muted','card-bg'],['card-accent','card-bg'],['card-link','card-bg'],['card-bg','card-accent'],['ink-text','ink-bg'],['ink-muted','ink-bg'],['ink-accent','ink-bg'],['ink-muted','ink-surface'],['ink-btn-ink','ink-accent']];
const COLORS=[{primary:'#2f5d3a',secondary:'#c9822b'},{primary:'#0055a5'},{primary:'#e30613',secondary:'#222222'},{primary:'#f5c400',secondary:'#1d1d1b'},{primary:'#6b2c91',secondary:'#00a3e0'},{primary:'#888888'},{}];

test('every framework reaches 4.5:1 on every text pair for a spread of partner colors',()=>{
  for(const id of FRAMEWORK_IDS)for(const colors of COLORS){
    const t=buildTheme(colors,id).tokens;
    for(const [fg,bg] of PAIRS){if(!t[fg]||!t[bg])continue;const r=contrast(t[fg],t[bg]);assert.ok(r>=4.5,`${id} ${JSON.stringify(colors)}: --${fg} ${t[fg]} on --${bg} ${t[bg]} is ${r.toFixed(2)}`);}
  }
});
test('brand.css carries the framework fonts and shapes, and every font file it names ships with a license',()=>{
  for(const id of FRAMEWORK_IDS){
    const css=brandCss(buildTheme({primary:'#2f5d3a'},id),'Fixture IT');
    assert.ok(css.includes('Framework: '+FRAMEWORKS[id].label));assert.ok(css.includes('--r-card:'+FRAMEWORKS[id].shape.card));
    assert.ok(!/url\(\s*["']?https?:/.test(css),'no external font or image URLs');
    for(const f of fontFiles(id)){assert.ok(css.includes(`fonts/${f}`));assert.ok(fs.existsSync(path.join(FONTS,f)),f);}
    for(const f of fontFiles(id).filter(f=>!/italic/.test(f)))assert.ok(fs.existsSync(path.join(FONTS,f.replace(/\.woff2$/,'-OFL.txt'))),f+' license');
  }
  assert.deepEqual(fontFiles('farmhouse'),[],'Farmhouse keeps using the template fonts');
  assert.equal(buildTheme({primary:'#2f5d3a'}).framework,'farmhouse','no framework named means Farmhouse');
});
test('frameworks rotate from the configured pool and survive a new store reader',()=>{
  const settings=new Map(),store={setting:(k,v)=>v===undefined?settings.get(k):settings.set(k,v)};
  assert.deepEqual(frameworkPool({}),['farmhouse'],'parked: new sites are classic Farmhouse unless switched on');
  assert.deepEqual(frameworkPool({FARMHOUSE_FRAMEWORKS:'nope'}),['farmhouse']);
  assert.deepEqual(frameworkPool({FARMHOUSE_FRAMEWORKS:'all'}),FRAMEWORK_IDS);
  assert.equal(assignFramework(store,{}),'farmhouse');assert.equal(assignFramework(store,{}),'farmhouse');settings.clear();
  assert.deepEqual(frameworkPool({FARMHOUSE_FRAMEWORKS:'ledger, nope, almanac,ledger'}),['ledger','almanac']);
  const env={FARMHOUSE_FRAMEWORKS:'ledger,almanac,nightshift'};
  assert.deepEqual([1,2,3,4].map(()=>assignFramework(store,env)),['ledger','almanac','nightshift','ledger']);
});

test('modules, floor plans and controls are parked: a rotation design is untouched unless FARMHOUSE_VARIETY is on',()=>{
  const d={hero:1,services:2};
  assert.deepEqual(withVariety(d,5,{}),d);assert.deepEqual(withVariety(d,5,{FARMHOUSE_VARIETY:'off'}),d);
  const on=withVariety(d,5,{FARMHOUSE_VARIETY:'on'});
  assert.ok(Array.isArray(on.modules)&&on.floorplan&&on.control&&on.hero===1);
});
