// The base every freshly written hero runs on. It is bundled once as template/scenes/engine.js, and src/farmhouse-hero.js puts the
// partner's own scene code after it. The scene gets this kit and nothing else: no page, no network, no renderer.
import * as THREE from 'three';
import {run,LAYOUT,PLACES,SHAPES,BRAND,SOFT,D,rnd,tell,dot} from './stage.js';
const canvasTexture=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
globalThis.HeroKit={THREE:{...THREE},NAME:D.name,LAYOUT,PLACES,SERVICES:SHAPES.map(s=>s.n),BRAND,SOFT,rnd,tell,dot,canvasTexture,
 run:(build,options)=>run(({scene,cam,phone,reduce})=>build({scene,cam,phone,reduce}),options)};
