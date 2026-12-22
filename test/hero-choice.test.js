import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {heroChoice,renderBlenderHero,webpSize} from '../src/hero-choice.js';
import {buildTheme} from '../src/farmhouse-theme.js';

const plan=(...names)=>({partnerName:'Fixture',services:names.map(name=>({name}))});

test('service businesses keep the Runware photo; industries served never count as what they sell',()=>{
  const c=heroChoice({plan:{...plan('Managed IT','Help Desk','Cybersecurity'),industries:[{name:'Retail'},{name:'Manufacturing'}]}});
  assert.equal(c.kind,'flux');
});
test('hardware-led partners get a Blender devices render',()=>{
  const c=heroChoice({plan:plan('Hardware Procurement','VoIP Phone Systems','Security Cameras','Managed IT')});
  assert.equal(c.kind,'blender');assert.equal(c.scene,'devices');
});
test('product sellers get objects, brand-led firms get an abstract scene',()=>{
  assert.deepEqual([heroChoice({plan:plan('Custom Products','Retail Store','Delivery')}).scene],['objects']);
  assert.equal(heroChoice({plan:plan('Branding','Logo Design','Web Design')}).scene,'abstract');
});
test('a good partner photo wins, a manual style wins over everything, and no Blender means Runware',()=>{
  const photo={url:'https://example.org/team.jpg',width:1600,height:900};
  assert.equal(heroChoice({plan:plan('Hardware','Printers','Cameras'),photo}).kind,'photo');
  assert.equal(heroChoice({plan:plan('Managed IT'),style:'blender',scene:'abstract'}).scene,'abstract');
  assert.equal(heroChoice({plan:plan('Hardware','Printers','Cameras'),style:'flux'}).kind,'flux');
  assert.equal(heroChoice({plan:plan('Hardware','Printers','Cameras'),blender:false}).kind,'flux');
  assert.equal(heroChoice({plan:plan('Managed IT'),style:'blender',blender:false}).kind,'flux');
});
test('the Blender render passes brand colors and size to the scene script and converts to WebP',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hero-')),calls=[];
  const runner=async(cmd,args)=>{calls.push([cmd,args]);if(cmd==='blender'){const cfg=JSON.parse(fs.readFileSync(args.at(-1),'utf8'));fs.writeFileSync(cfg.out,'png');}else fs.writeFileSync(args.at(-1),'webp');return '';};
  const made=await renderBlenderHero({slot:{file:'hero.webp',width:1344,height:768},theme:buildTheme({primary:'#1d4e89',accent:'#f2a541'}),scene:'objects',seedKey:'x',outDir:dir,bin:'blender',runner});
  const cfg=JSON.parse(fs.readFileSync(path.join(dir,'hero-blender.json'),'utf8'));
  assert.equal(cfg.scene,'objects');assert.equal(cfg.width,1344);assert.equal(cfg.primary,'#1d4e89');
  assert.equal(made.file,'hero.webp');assert.match(made.alt,/^Illustrative 3D render/);
  assert.ok(fs.existsSync(path.join(dir,'hero.webp')));assert.ok(!fs.existsSync(path.join(dir,'hero-blender.png')),'the PNG is cleaned up');
  await assert.rejects(renderBlenderHero({slot:{file:'hero.webp',width:16,height:16},theme:buildTheme({}),outDir:dir,bin:null,runner}),/BLENDER_UNAVAILABLE/);
});
test('WebP dimensions are read for partner photos',()=>{
  const b=Buffer.alloc(30);b.write('RIFF',0,'latin1');b.write('WEBP',8,'latin1');b.write('VP8X',12,'latin1');b.writeUIntLE(1599,24,3);b.writeUIntLE(899,27,3);
  assert.deepEqual(webpSize(b),{width:1600,height:900});
});
