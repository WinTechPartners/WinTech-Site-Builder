import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {FLOORPLAN_IDS,CONTROL_IDS,dealFloorplan,dealControl,floorplanAssets} from '../src/farmhouse-floorplans.js';
import {renderSite,completeCopy,nextDesign} from '../src/farmhouse-render.js';
import {buildTheme} from '../src/farmhouse-theme.js';
import {plan,copy as raw} from '../farmhouse/preview/fixture.mjs';

const TEMPLATE=path.resolve('farmhouse/template'),copy=completeCopy(plan,raw);
const render=design=>renderSite({plan,copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design});
const python=(()=>{for(const p of [process.env.PYTHON,'python3','python'].filter(Boolean)){try{execFileSync(p,['--version']);return p;}catch{}}return null;})();
function gate(site){
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'fp-')),src=path.join(out,'src');
  for(const s of ['pages','partials','img'])fs.mkdirSync(path.join(src,s),{recursive:true});fs.mkdirSync(path.join(out,'tools'));
  for(const n of ['base.css','site.js','fonts','img/check.svg'])fs.cpSync(path.join(TEMPLATE,'src',n),path.join(src,n),{recursive:true});
  fs.copyFileSync(path.join(TEMPLATE,'tools','build.py'),path.join(out,'tools','build.py'));
  for(const [n,t] of Object.entries(site.files))fs.writeFileSync(path.join(src,n),t);
  try{execFileSync(python,[path.join(out,'tools','build.py'),out,'--slug','t'],{encoding:'utf8'});return '';}
  catch(e){return String(e.stdout||e.message).split('\n').filter(l=>/FAIL/.test(l)).join('\n')||'build failed';}
  finally{fs.rmSync(out,{recursive:true,force:true});}
}

test('neighbouring sites never share a floor plan, and every plan and control gets dealt',()=>{
  for(let n=0;n<20;n++)assert.notEqual(dealFloorplan(n),dealFloorplan(n+1));
  const fps=new Set(),ctls=new Set();for(let n=0;n<20;n++){fps.add(dealFloorplan(n));ctls.add(dealControl(n));}
  assert.equal(fps.size,FLOORPLAN_IDS.length);assert.equal(ctls.size,CONTROL_IDS.length);
});

test('Farmhouse with sliders, and old designs, add nothing',()=>{
  assert.equal(floorplanAssets({}),null);assert.equal(floorplanAssets({floorplan:'farmhouse',control:'slider'}),null);
  const site=render({});assert.equal(site.files['site.js'],undefined);assert.ok(site.files['index.html'].includes('<body>'));
});

test('a floor plan marks every page and brings its own behavior, with no inline script',()=>{
  for(const fp of FLOORPLAN_IDS.filter(f=>f!=='farmhouse')){
    const site=render({floorplan:fp,control:'knob'});
    for(const [k,v] of Object.entries(site.files))if(k.endsWith('.html')&&v.includes('<body'))assert.ok(v.includes(`<body class="fp-${fp}">`),`${fp} ${k}`);
    assert.ok(site.files['site.js'].includes('FLOORPLAN')&&site.files['site.js'].includes('CONTROL knob'));
    assert.ok(site.files['brand.css'].includes('FLOORPLAN'));assert.equal(site.floorplan,fp);
  }
});

test('a redesign moves to the next floor plan and control',()=>{
  const d=nextDesign({floorplan:'beach',control:'chips'});assert.equal(d.floorplan,'city');assert.equal(d.control,'slider');
  assert.equal(nextDesign({}).floorplan,undefined,'old designs stay Farmhouse');
});

test('every floor plan and control passes build.py',{skip:!python&&'no python'},()=>{
  FLOORPLAN_IDS.forEach((fp,i)=>{const f=gate(render({floorplan:fp,control:CONTROL_IDS[i%CONTROL_IDS.length],modules:['orbit','bento']}));assert.equal(f,'',`${fp}:\n${f}`);});
});
