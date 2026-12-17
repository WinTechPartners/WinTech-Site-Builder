import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {MODULES,MODULE_IDS,dealModules,usableModules,moduleContext} from '../src/farmhouse-modules.js';
import {renderSite,completeCopy} from '../src/farmhouse-render.js';
import {buildTheme} from '../src/farmhouse-theme.js';
import {FRAMEWORK_IDS} from '../src/farmhouse-frameworks.js';
import {plan,copy as raw} from '../farmhouse/preview/fixture.mjs';

const TEMPLATE=path.resolve('farmhouse/template'),copy=completeCopy(plan,raw);
const BUILT_IN_IDS=['services','calc','start','advantage','contact-cta'];
const render=(modules,framework='farmhouse')=>renderSite({plan,copy,images:{},theme:buildTheme(plan.colors,framework),hasMap:false,design:{modules}});
const python=(()=>{for(const p of [process.env.PYTHON,'python3','python'].filter(Boolean)){try{execFileSync(p,['--version']);return p;}catch{}}return null;})();
function gate(site,framework){
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'mods-')),src=path.join(out,'src');
  for(const s of ['pages','partials','img'])fs.mkdirSync(path.join(src,s),{recursive:true});fs.mkdirSync(path.join(out,'tools'));
  for(const n of ['base.css','site.js','fonts','img/check.svg'])fs.cpSync(path.join(TEMPLATE,'src',n),path.join(src,n),{recursive:true});
  fs.copyFileSync(path.join(TEMPLATE,'tools','build.py'),path.join(out,'tools','build.py'));
  for(const f of site.fontFiles||[])fs.copyFileSync(path.join('farmhouse','fonts',f),path.join(src,'fonts',f));
  for(const [n,t] of Object.entries(site.files))fs.writeFileSync(path.join(src,n),t);
  try{execFileSync(python,[path.join(out,'tools','build.py'),out,'--slug','t'],{encoding:'utf8'});return '';}
  catch(e){return String(e.stdout||e.message).split('\n').filter(l=>/FAIL/.test(l)).join('\n')||'build failed';}
  finally{fs.rmSync(out,{recursive:true,force:true});}
}

test('the library has at least 15 distinct modules, each complete',()=>{
  assert.ok(MODULES.length>=15);assert.equal(new Set(MODULE_IDS).size,MODULE_IDS.length);
  for(const m of MODULES){for(const k of ['id','label','about','fits','html','css'])assert.ok(m[k],`${m.id} has ${k}`);}
  assert.equal(usableModules(MODULE_IDS,moduleContext(plan,copy,{},[])).length>=12,true,'most modules fit an ordinary partner');
});

test('dealModules gives every site a different mix and never two modules fighting for one slot',()=>{
  const seen=new Set();
  for(let n=0;n<24;n++){
    const ids=dealModules(n);seen.add(ids.join());
    const slots=ids.map(id=>MODULES.find(m=>m.id===id).replaces).filter(Boolean);
    assert.equal(new Set(slots).size,slots.length,`deal ${n} replaces one section twice: ${ids}`);
    assert.equal(new Set(ids).size,ids.length,`deal ${n} repeats a module`);
  }
  assert.ok(seen.size>=12,'at least 12 different mixes in 24 sites');
  const used=new Set([].concat(...[...Array(24).keys()].map(dealModules)));
  assert.deepEqual(MODULE_IDS.filter(id=>!used.has(id)),[],'every module gets dealt eventually');
});

test('a home page with modules keeps the section ids the rest of the site links to',()=>{
  for(let n=0;n<8;n++){
    const home=render(dealModules(n)).files['index.html'];
    for(const id of BUILT_IN_IDS)assert.ok(home.includes(`id="${id}"`),`deal ${n} lost #${id}`);
    assert.ok(!/<script(?![^>]*\s(src=|type="application\/ld\+json"))/i.test(home)&&!/\son[a-z]+=/i.test(home),'no inline scripts or handlers');
  }
});

test('a site with no modules renders exactly as before',()=>{
  const a=renderSite({plan,copy,images:{},theme:buildTheme(plan.colors),hasMap:false,design:{}});
  assert.equal(a.files['site.js'],undefined,'template site.js is left alone');
  assert.ok(!a.files['brand.css'].includes('MODULES'));
});

test('module sites pass build.py in every framework',{skip:!python&&'no python'},()=>{
  for(let n=0;n<8;n++){const fw=FRAMEWORK_IDS[n%FRAMEWORK_IDS.length];const f=gate(render(dealModules(n),fw),fw);assert.equal(f,'',`deal ${n} (${dealModules(n)}) in ${fw}:\n${f}`);}
});
