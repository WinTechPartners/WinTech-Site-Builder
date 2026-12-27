// Shared by the swarm, shield and lighthouse openings: renderer, glow, layout offsets, labels, captions, pause and slow-device handling.
// A scene file calls run(build). build gets {scene,cam,phone,reduce,text} and returns {step,tap,move,frame,labels,warm}.
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

export const canvas=document.getElementById('scene'),hero=canvas.closest('.hero'),D=canvas.dataset,LAYOUT=D.layout||'left';
const say=document.getElementById('scene-say'),labelBox=document.getElementById('scene-labels'),pauseBtn=document.getElementById('scene-pause'),bars=[...document.querySelectorAll('#scene-bars i')];
export const PLACES=JSON.parse(D.places||'[]'),SHAPES=JSON.parse(D.shapes||'[]');
export const BRAND=new THREE.Color(D.brand||'#ff5a40'),SOFT=BRAND.clone().lerp(new THREE.Color('#ffe2c4'),.6);
let seed=Number(D.seed)||7;export const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
// Bars show only for a story with steps; pass no step for a plain caption.
export const tell=(text,cls,k)=>{say.className=cls||'';say.textContent=text;bars.forEach((e,i)=>e.className=k===undefined?'none':i<k?'on':i===k?'now':'')};
export const dot=()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.25,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)};

export function run(build,{glow=[.5,.5,.5]}={}){
 let renderer,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){hero.classList.add('scene-off');return}
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info'),test=location.hash==='#scene-test';
 // Without a graphics chip the loop would only stutter, so those visitors get one finished frame.
 if(!test&&/swiftshader|llvmpipe|software|basic render/i.test(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):''))reduce=true;
 const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(32,1,.5,900),v=new THREE.Vector3();
 let W=hero.clientWidth,H=hero.clientHeight,phone=W<800,keep=[],T=0;
 const s=build({scene,cam,phone,reduce,renderer});
 const labels=(s.labels||[]).map(l=>{const e=document.createElement('span');e.textContent=l.text||'';labelBox.append(e);l.el=e;return l});
 if(test)renderer.info.autoReset=false;
 const comp=new EffectComposer(renderer),bloom=new UnrealBloomPass(new THREE.Vector2(256,256),...glow);comp.addPass(new RenderPass(scene,cam));comp.addPass(bloom);comp.addPass(new OutputPass());
 function size(){W=hero.clientWidth;H=hero.clientHeight;phone=W<800;const d=Math.min(devicePixelRatio||1,phone?1.5:1.6);renderer.setPixelRatio(d);renderer.setSize(W,H,false);comp.setPixelRatio(d);comp.setSize(W,H);cam.aspect=W/H;
  if(phone)cam.setViewOffset(W,H,0,-H*.23,W,H);else if(LAYOUT==='center')cam.setViewOffset(W,H,0,-H*.2,W,H);else cam.setViewOffset(W,H,W*(LAYOUT==='right'?.21:-.21),0,W,H);
  s.frame(cam,phone,W,H);cam.updateProjectionMatrix();const h=hero.getBoundingClientRect();
  keep=[...hero.querySelectorAll('.scene-copy>*')].map(e=>{const q=e.getBoundingClientRect();return [q.left-h.left-10,q.right-h.left+10,q.top-h.top-6,q.bottom-h.top+30]})}
 function draw(){s.look?.(cam,phone,T);comp.render();const placed=[];
  // l.now(): '' hides the label, otherwise its class. Important labels go first; one that would touch another, or the text, gives way.
  labels.map(l=>{const c=l.now?l.now():'on';if(l.said!==undefined&&l.el.textContent!==l.said){l.el.textContent=l.said;l.w=0}l.c=c;l.w=l.w||l.el.offsetWidth;v.copy(l.at).project(cam);l.X=(v.x*.5+.5)*W;l.Y=(-v.y*.5+.5)*H;l.front=v.z<1;return l}).sort((a,b)=>(b.c==='off'||b.c==='ok')-(a.c==='off'||a.c==='ok')||(b.hub?1:0)-(a.hub?1:0)).forEach(l=>{
   const show=l.c&&l.front&&l.X>l.w/2+4&&l.X<W-l.w/2-4&&l.Y>70&&!placed.some(o=>Math.abs(o.X-l.X)<(o.w+l.w)/2+6&&Math.abs(o.Y-l.Y)<30)&&!keep.some(q=>l.X+l.w/2>q[0]&&l.X-l.w/2<q[1]&&l.Y>q[2]&&l.Y<q[3]);
   if(show)placed.push(l);l.el.className=l.hub?'hub':l.c;l.el.style.transform=`translate(${l.X}px,${l.Y}px) translate(-50%,-100%)`;l.el.style.opacity=show?1:0})}
 const step=dt=>{T+=dt;s.step(dt,T)};
 size();document.fonts?.ready.then(()=>{size();if(reduce)draw()});addEventListener('resize',()=>{size();if(reduce)draw()});
 const ray=new THREE.Raycaster(),pt=new THREE.Vector2(),aim=e=>{const r=canvas.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,cam);return ray.ray};
 let paused=false,on=true,looping=false,last=0,slow=0,frames=0;
 hero.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')s.move?.(aim(e),pt)});
 canvas.addEventListener('click',e=>{s.tap(aim(e),pt);if(paused)pauseBtn.click();if(reduce){for(let i=0;i<(s.after||300);i++)step(.03);draw()}});
 hero.classList.add('scene-on');
 if(test){window.__scene={step,draw:measure=>{renderer.info.reset();draw();return measure?{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}:undefined},tap:(x,y)=>{pt.set(x,y);ray.setFromCamera(pt,cam);s.tap(ray.ray,pt)}};return}
 if(reduce){for(let i=0;i<(s.warm||300);i++)step(.03);draw();pauseBtn.hidden=true;return}
 const wake=()=>{if(on&&!paused&&!looping){looping=true;last=performance.now();requestAnimationFrame(loop)}};
 new IntersectionObserver(([e])=>{on=e.isIntersecting;wake()}).observe(hero);
 pauseBtn.addEventListener('click',()=>{paused=!paused;pauseBtn.textContent=paused?'Play':'Pause';wake()});
 function loop(now){if(!on||paused){looping=false;return}const raw=now-last,dt=Math.min(.05,raw/1000);last=now;
  if(dt>0){step(dt);draw();if(++frames>40&&raw>34&&++slow===45){bloom.enabled=false;renderer.setPixelRatio(1);comp.setPixelRatio(1)}
   // Still too slow after the glow is off: hold the picture and let the visitor press Play.
   if(slow>45&&raw>70&&++slow===135)pauseBtn.click()}
  requestAnimationFrame(loop)}
}
