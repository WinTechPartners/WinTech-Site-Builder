// Renders the fictional Cedar Ridge Technology sample in one framework and runs build.py on it, with no model or
// image calls, so a framework change can be looked at before any partner site uses it.
// usage: node farmhouse/preview/render-sample.mjs <framework> [out-dir]   then open <out-dir>/out/desktop/index.html
// MODULES=orbit,bento,...  adds those motion modules. MODULES=all shows every module on one home page, as a gallery.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {renderSite,completeCopy} from '../../src/farmhouse-render.js';import {buildTheme} from '../../src/farmhouse-theme.js';
import {FRAMEWORKS} from '../../src/farmhouse-frameworks.js';import {MODULES,MODULE_IDS} from '../../src/farmhouse-modules.js';import {plan,copy} from './fixture.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),TEMPLATE=path.join(ROOT,'farmhouse','template');
const framework=process.argv[2]||'farmhouse';if(!FRAMEWORKS[framework])throw new Error('Unknown framework. Use one of: '+Object.keys(FRAMEWORKS).join(', '));
const out=path.resolve(process.argv[3]||path.join(ROOT,'.data','framework-samples',framework)),src=path.join(out,'src');
fs.rmSync(out,{recursive:true,force:true});for(const s of ['pages','partials','img','tools'])fs.mkdirSync(path.join(s==='tools'?out:src,s),{recursive:true});
for(const n of ['base.css','site.js','fonts','img/check.svg'])fs.cpSync(path.join(TEMPLATE,'src',n),path.join(src,n),{recursive:true});
fs.copyFileSync(path.join(TEMPLATE,'tools','build.py'),path.join(out,'tools','build.py'));
const mods=process.env.MODULES==='all'?(MODULES.forEach(m=>delete m.replaces),MODULE_IDS):(process.env.MODULES||'').split(',').filter(Boolean);
const site=renderSite({plan,copy:completeCopy(plan,copy),images:{},theme:buildTheme(plan.colors,framework),hasMap:false,design:mods.length?{modules:mods}:{}});
for(const f of site.fontFiles)fs.copyFileSync(path.join(ROOT,'farmhouse','fonts',f),path.join(src,'fonts',f));
for(const [n,t] of Object.entries(site.files))fs.writeFileSync(path.join(src,n),t);
const python=process.env.PYTHON||(process.platform==='win32'?'py':'python3');
try{process.stdout.write(execFileSync(python,[path.join(out,'tools','build.py'),out,'--slug','sample'],{encoding:'utf8'}));}catch(e){process.stdout.write(String(e.stdout||e.message));process.exitCode=1;}
console.log('\nOpen '+path.join(out,'out','desktop','index.html'));
