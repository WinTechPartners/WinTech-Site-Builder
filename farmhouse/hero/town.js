import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

// The moving opening of a Farmhouse site: a small town the partner keeps online. Light runs from the partner's
// building to the kinds of places it serves; one goes dark now and then and is brought back step by step.
// Everything partner-specific comes from data attributes on the canvas (see sceneHero in src/farmhouse-scene.js).
// After a change here: cd farmhouse/hero && npm install && npm run build, then commit the rebuilt template/scenes.
const canvas=document.getElementById('scene'),hero=canvas.closest('.hero'),say=document.getElementById('scene-say'),labels=document.getElementById('scene-labels'),pauseBtn=document.getElementById('scene-pause');
const D=canvas.dataset,PLACES=JSON.parse(D.places||'[]'),LAYOUT=D.layout||'left';
// Three evenings: ember dusk, blue hour, violet night. [horizon, middle, top, fog, far to near hills, last sun]
const SKIES={ember:[[.62,.20,.075],[.20,.065,.06],[.028,.030,.045],'#2a1613',['#2c110d','#190b0a','#0d0707'],[.075,.020,.010]],
 blue:[[.16,.30,.50],[.055,.10,.21],[.014,.022,.050],'#101d2e',['#12233a','#0b1626','#070d17'],[.018,.032,.060]],
 violet:[[.46,.17,.38],[.15,.065,.20],[.022,.020,.052],'#221428',['#28142f','#170c1e','#0c0712'],[.050,.018,.048]]},SKY=SKIES[D.sky]||SKIES.ember;
let reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let seed=Number(D.seed)||7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const P=12,N=7; // block pitch, blocks each way
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){hero.classList.add('scene-off')}
if(renderer){
 // Without a graphics chip the loop would only stutter, so those visitors get one finished frame.
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
 if(/swiftshader|llvmpipe|software|basic render/i.test(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):''))reduce=true;
 if(location.hash==='#scene-test')reduce=false;
 start();hero.classList.add('scene-on');
}

function start(){
const scene=new THREE.Scene(),FOG=new THREE.Color(SKY[3]),BRAND=new THREE.Color(D.brand||'#ff5a40'),SOFT=BRAND.clone().lerp(new THREE.Color('#ffe2c4'),.6);
const brand='#'+BRAND.getHexString(),soft='#'+SOFT.getHexString(),v3=a=>`vec3(${a.map(n=>n.toFixed(4)).join(',')})`;
const cam=new THREE.PerspectiveCamera(30,1,1,900);
const U={t:{value:0},fog:{value:FOG},hover:{value:-1},reach:{value:0},A:{value:BRAND},A2:{value:SOFT}};

// Sky, with hills in layers.
scene.add(new THREE.Mesh(new THREE.SphereGeometry(600,32,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:U,
 vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 d;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
 void main(){float y=normalize(d).y;vec3 c=mix(${v3(SKY[0])},${v3(SKY[1])},smoothstep(-.02,.10,y));c=mix(c,${v3(SKY[2])},smoothstep(.06,.34,y));
 vec2 g=vec2(atan(d.z,d.x)*90.,y*110.);vec2 i=floor(g);float s=step(.985,h(i))*smoothstep(.12,.4,y);float tw=.6+.4*sin(t*1.5+h(i+3.)*30.);c+=s*tw*smoothstep(.35,0.,length(fract(g)-.5))*.9;gl_FragColor=vec4(c*.55,1.);}`})));
for(let k=0;k<3;k++){const pts=[];const R=330-k*45;for(let i=0;i<=160;i++){const a=i/160*Math.PI*2;const y=(13-k*3)+Math.sin(a*7+k*2)*5+Math.sin(a*17+k)*2.4+Math.sin(a*3+k*4)*4;pts.push([Math.cos(a)*R,y,Math.sin(a)*R])}
 const pos=[];for(let i=0;i<160;i++){const a=pts[i],b=pts[i+1];pos.push(a[0],-20,a[2],b[0],-20,b[2],b[0],b[1],b[2],a[0],-20,a[2],b[0],b[1],b[2],a[0],a[1],a[2])}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 scene.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:SKY[4][k],side:THREE.DoubleSide})))}

// Ground with streets, lane marks and pools of lamp light.
const ground=new THREE.Mesh(new THREE.PlaneGeometry(700,700).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:U,
 vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 w;uniform vec3 fog;uniform float reach;void main(){vec2 p=w.xz;float town=smoothstep(96.,82.,max(abs(p.x),abs(p.y)));
 vec2 s=abs(mod(p,${P.toFixed(1)})-${(P/2).toFixed(1)});float road=max(smoothstep(1.6,1.5,s.x),smoothstep(1.6,1.5,s.y))*town;
 vec3 c=mix(vec3(.0035,.004,.004),vec3(.010,.0095,.012),road);
 float dash=(smoothstep(.07,.03,s.x)*step(.5,fract(p.y*.5))*step(1.7,s.y)+smoothstep(.07,.03,s.y)*step(.5,fract(p.x*.5))*step(1.7,s.x))*town;c+=dash*vec3(.045,.036,.024);
 float on=smoothstep(0.,8.,reach-length(p));float l=length(s);c+=vec3(.95,.42,.13)*exp(-l*l*.30)*.16*town*on;
 float f=smoothstep(70.,260.,length(w));gl_FragColor=vec4(mix(c,fog*.16,f),1.);}`}));scene.add(ground);

// Buildings. One instanced mesh; every box belongs to a building id so a whole place goes dark or lights up together.
const boxes=[],B=[]; // B: {x,z,h,name,lit,target,state}
const add=(x,z,name)=>{B.push({x,z,h:0,name:name||'',lit:0,target:0,state:'dark',r:Math.hypot(x,z)});return B.length-1};
const box=(id,x,y,z,sx,sy,sz,kind=0)=>{boxes.push({id,x,y:y+sy/2,z,sx,sy,sz,kind});B[id].h=Math.max(B[id].h,y+sy)};
const SLOTS=['1,0','-1,0','1,-2','-1,-2','0,2'],marks={'0,0':{k:'hub'}};
PLACES.slice(0,SLOTS.length).forEach((p,i)=>{marks[SLOTS[i]]=p});
// Each kind of place has its own outline. cube(x,y,z,width,height,depth,kind): kind 0 has windows, 1 is plain, 2 and 3 are the partner's walls and roof.
const KINDS={
 school(c,x,z,id){c(-1,0,-2.3,6.6,2.5,2.6);c(-3,0,1,2.6,2.5,4.2);c(2.9,0,-2,2.2,3.6,3.2);for(const [a,b] of [[-.8,.2],[4,.2],[-.8,4.2],[4,4.2]]){c(a,0,b,.12,3.4,.12,1);lamps.push([x+a,3.5,z+b,id])}},
 columns(c){c(0,0,-.6,7,3,5);c(0,3,-.6,7.5,.4,5.6,1);for(let k=0;k<6;k++)c(-2.9+k*1.16,0,2.6,.34,2.9,.34,1);c(0,2.9,2.5,7.2,.5,1,1)},
 hall(c){c(0,0,0,7.4,3.6,4.6);c(0,3.6,0,2.4,2.6,2.4);c(0,6.2,0,1.5,2.4,1.5);c(0,8.6,0,.9,.9,.9,1);c(0,9.5,0,.14,1.8,.14,1)},
 tower(c){c(0,0,0,4.4,8.4,4.4);c(3,0,1,2.6,3.4,3.6);c(0,8.4,0,2,.8,2,1)},
 low(c){c(0,0,0,5.6,2.4,4);c(-1.6,2.4,0,2.2,1.5,3.2)},
 clinic(c){c(-1,0,-.6,5,4.4,4.2);c(2.6,0,.6,3,2.4,4.6);c(-1,4.4,-.6,.5,1.7,.5,1);c(-1,5,-.6,1.7,.5,.5,1)},
 plant(c){c(-.6,0,.6,7,2.6,5);for(let k=0;k<3;k++)c(-3+k*2.4,2.6,.6,1.1,.8,5,1);c(3.4,0,-2.6,.9,6.6,.9,1);c(1.9,0,-3,.8,5.2,.8,1)},
 shop(c){c(0,0,-.4,7,2.5,4);c(0,2.5,-.4,7.4,.35,4.4,1);c(0,1.9,2,6.6,.14,1.1,1)},
 church(c){c(0,0,0,3.4,3,6.4);c(0,3,0,2,1,6.4,1);c(0,0,3.6,1.8,5.6,1.8);c(0,5.6,3.6,1,1.6,1,1);c(0,7.2,3.6,.3,1.6,.3,1)}};
const lamps=[];
for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++){const x=i*P,z=j*P,m=marks[i+','+j];
 if(m){const id=add(x,z,m.k==='hub'?D.name:m.n),c=(a,y,b,w,h,q,kind)=>box(id,x+a,y,z+b,w,h,q,kind);
  if(m.k==='hub'){B[id].hub=true;c(0,0,0,5.4,5.2,5.4,2);c(0,5.2,0,5.8,.35,5.8,3);c(1,5.55,0,.18,3.6,.18,3)}
  else{B[id].says=m.s;(KINDS[m.k]||KINDS.tower)(c,x,z,id)}continue}
 const d=Math.hypot(i,j);if(rnd()<d*.05)continue;
 for(const [a,b] of [[-2.3,-2.3],[2.3,-2.3],[-2.3,2.3],[2.3,2.3]]){if(rnd()<.14+d*.06)continue;const id=add(x+a,z+b);const w=2.1+rnd()*1.4,q=2.1+rnd()*1.4,h=(1.2+rnd()*1.9)*(d<2.3?1.35:1)*(rnd()<.08?1.8:1);box(id,x+a,0,z+b,w,h,q);if(rnd()<.4)box(id,x+a+(rnd()-.5),h,z+b,w*.35,.4,q*.35,1)}
}
const bg=new THREE.BoxGeometry(1,1,1),n=boxes.length,mesh=new THREE.InstancedMesh(bg,null,n);
const size=new Float32Array(n*3),info=new Float32Array(n*3),lit=new Float32Array(n),M=new THREE.Matrix4();
boxes.forEach((b,i)=>{M.makeScale(b.sx,b.sy,b.sz).setPosition(b.x,b.y,b.z);mesh.setMatrixAt(i,M);size.set([b.sx,b.sy,b.sz],i*3);info.set([b.id,b.kind,rnd()*50],i*3)});
bg.setAttribute('size',new THREE.InstancedBufferAttribute(size,3));bg.setAttribute('info',new THREE.InstancedBufferAttribute(info,3));const litA=new THREE.InstancedBufferAttribute(lit,1);litA.setUsage(THREE.DynamicDrawUsage);bg.setAttribute('lit',litA);const fx=new Float32Array(n*3).fill(-99),fxA=new THREE.InstancedBufferAttribute(fx,3);fxA.setUsage(THREE.DynamicDrawUsage);bg.setAttribute('fx',fxA);
mesh.material=new THREE.ShaderMaterial({uniforms:U,vertexShader:`attribute vec3 size,info,fx;attribute float lit;flat varying vec3 F;varying vec3 p,w,sz;flat varying vec3 inf,nn;flat varying float L;
 void main(){p=(position+.5)*size;sz=size;nn=normal;inf=info;L=lit;F=fx;vec4 q=instanceMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*modelViewMatrix*q;}`,
 fragmentShader:`varying vec3 p,w,sz;flat varying vec3 inf,nn;flat varying float L;flat varying vec3 F;uniform vec3 fog;uniform float t,hover;uniform vec3 A;float h(vec2 a){return fract(sin(dot(a,vec2(12.98,78.23)))*43758.5);}
 void main(){float side=1.-abs(nn.y);float sun=max(0.,dot(nn,normalize(vec3(-.5,.35,-.8))));
 vec3 base=mix(vec3(.0055,.006,.009),vec3(.011,.0095,.011),h(inf.xx+1.));vec3 c=base*(.7+abs(nn.x)*.35)+sun*${v3(SKY[5])}+max(nn.y,0.)*vec3(.004,.005,.009);
 if(inf.y<.5||(inf.y>1.5&&inf.y<2.5)){float u=abs(nn.x)>.5?p.z:p.x,len=abs(nn.x)>.5?sz.z:sz.x;float nx=max(1.,floor(len/.62)),ny=max(1.,floor(sz.y/.86));vec2 g=vec2(u/len*nx,p.y/sz.y*ny),i=floor(g),f=fract(g);
  float win=smoothstep(.18,.24,f.x)*smoothstep(.82,.76,f.x)*smoothstep(.24,.30,f.y)*smoothstep(.84,.78,f.y)*side;float r=h(i+inf.z+nn.x*3.+nn.z*7.);
  float hub=step(1.5,inf.y);float fy=w.y-p.y+(i.y+.5)/ny*sz.y;float back=smoothstep(0.,.5,F.y-fy);float LL=max(L,back);float on=smoothstep(r,r+.05,LL*mix(.74,1.1,hub));on=max(on,back*exp(-max(F.y-fy,0.)*.9));vec3 warm=mix(vec3(1.,.50,.17),vec3(1.,.80,.52),h(i.yx+inf.z));
  c+=win*(on*warm*mix(.80,.95,hub)*(.35+.65*h(i+9.))+vec3(.003,.004,.007));c+=side*L*vec3(.055,.022,.008)*exp(-p.y*.9);}
 if(inf.y>2.5)c=mix(c,A*.95*max(1.,L*L),min(L,1.));
 if(F.z>0.)c+=vec3(.30,.012,.006)*F.z*(.35+.65*side);
 if(F.x>-50.){float ab=F.x-w.y;float seen=step(0.,ab);vec3 e3=min(p,sz-p);vec2 e2=abs(nn.x)>.5?e3.yz:abs(nn.y)>.5?e3.xz:e3.xy;float edge=smoothstep(.10,.03,min(e2.x,e2.y));vec2 gp=abs(nn.x)>.5?p.yz:abs(nn.y)>.5?p.xz:p.xy;vec2 q=abs(fract(gp/.6)-.5);float net=smoothstep(.44,.49,max(q.x,q.y));
  c+=mix(A,vec3(1.,.5,.25),.18)*(seen*(edge*1.1+net*.16)+exp(-min(ab*ab*18.,60.))*2.6);}
 if(abs(inf.x-hover)<.5)c+=A*.07;
 float fo=smoothstep(80.,260.,length(w.xz));gl_FragColor=vec4(mix(c,fog*.16,fo),1.);}`});
mesh.frustumCulled=false;scene.add(mesh);

// Trees
{const T=520,g=new THREE.ConeGeometry(.55,1.7,6),m=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:'#0b0f0c'}),T);for(let i=0;i<T;i++){const e=i<200;const a=rnd()*6.283,R=e?0:92+rnd()*110;let x=Math.cos(a)*R,z=Math.sin(a)*R;if(e){x=Math.round((rnd()-.5)*13)*P+(rnd()<.5?-1:1)*4.3;z=Math.round((rnd()-.5)*13)*P+(rnd()-.5)*8.4;if(marks[Math.round(x/P)+','+Math.round(z/P)]){x+=400}}const s=.7+rnd()*1.1;M.makeScale(s,s*(e?1:1.5),s).setPosition(x,.8*s,z);m.setMatrixAt(i,M)}scene.add(m)}

// Glows: stadium lights, street traffic
const dot=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.25,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const lampS=lamps.map(([x,y,z,id])=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dot,color:'#ffe9c8',blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));s.position.set(x,y,z);s.scale.setScalar(2.2);s.id_=id;scene.add(s);return s});
const CN=innerWidth<700?70:150,cars=[],cp=new Float32Array(CN*3),cc=new Float32Array(CN*3),cg=new THREE.BufferGeometry();
for(let i=0;i<CN;i++){const ax=rnd()<.5,lane=(Math.floor(rnd()*13)-6.5)*P,dir=rnd()<.5?1:-1;cars.push({ax,lane:lane+dir*.55,dir,p:(rnd()-.5)*170,v:3+rnd()*4});const w=rnd()<.5;cc.set(w?[1,.86,.66]:[1,.12,.06],i*3)}
cg.setAttribute('position',new THREE.BufferAttribute(cp,3));cg.setAttribute('color',new THREE.BufferAttribute(cc,3));
const traffic=new THREE.Points(cg,new THREE.PointsMaterial({map:dot,size:1.5,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));traffic.frustumCulled=false;scene.add(traffic);

// The network: light that runs from the partner along the streets.
const routes=[];
function route(b,keep){const s=b.x>=0?-1:1,bx=Math.round(b.x/P)*P,bz=Math.round(b.z/P)*P,sx=bx+s*P/2,sz=bz+P/2;
 const pts=[[0,2.7],[0,P/2],[sx,P/2],[sx,sz],[b.x,sz],[b.x,b.z]].filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>.01);
 const pos=[],q=[],idx=[];let L=0;const W=.46;
 for(let i=0;i<pts.length-1;i++){const [x0,z0]=pts[i],[x1,z1]=pts[i+1],l=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/l,dz=(z1-z0)/l,k=pos.length/3;
  for(const [e,sd] of [[0,-1],[0,1],[1,-1],[1,1]]){const ex=e?x1+dx*W:x0-dx*W,ez=e?z1+dz*W:z0-dz*W;pos.push(ex-dz*W*sd,.12,ez+dx*W*sd);q.push(L+(e?l:0),sd)}idx.push(k,k+1,k+2,k+1,k+3,k+2);L+=l}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('q',new THREE.Float32BufferAttribute(q,2));g.setIndex(idx);
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{head:{value:0},fade:{value:1},keep:{value:keep?1:0},t:U.t,A:U.A,A2:U.A2,len:{value:L}},
  vertexShader:'attribute vec2 q;varying vec2 v;void main(){v=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 v;uniform float head,fade,keep,t,len;uniform vec3 A,A2;void main(){float b=head-v.x;float on=step(0.,b);float core=exp(-v.y*v.y*7.);float hot=exp(-b*.16)*on;float idle=keep*on*(.10+.9*pow(max(0.,sin((v.x-t*9.)*.17)),24.)*.55);
  vec3 c=A*(hot*3.4+.6*on+idle*2.)+A2*exp(-b*b*.25)*2.2;gl_FragColor=vec4(c*core*fade,1.);}`}));
 m.renderOrder=2;scene.add(m);const r={m,L,b,keep,head:0,done:false,age:0};routes.push(r);return r}

const rings=[];
function ring(b,color){const m=new THREE.Mesh(new THREE.RingGeometry(.93,1,64).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.position.set(b.x,.2,b.z);scene.add(m);rings.push({m,a:0})}

// Labels for the partner and the places it serves
B.filter(b=>b.name).forEach(b=>{const e=document.createElement('span');e.textContent=b.name;if(b.hub)e.className='hub';labels.append(e);b.el=e});
const named=B.filter(b=>b.el);
const bars=[...document.querySelectorAll('#scene-bars i')];
const tell=(txt,cls,k)=>{say.className=cls||'';say.textContent=txt;bars.forEach((e,i)=>e.className=i<k?'on':i===k?'now':'')};
const nm=b=>b.says||'That building';

// Rescue effects: links through the air, an alarm beam, a protective dome and sparks.
const temp=[];const drop=o=>{scene.remove(o.m);o.m.geometry.dispose();o.m.material.dispose()};
const glow=(fs,vs,u,side)=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:side||THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{t:U.t,A:U.A,A2:U.A2,...u},vertexShader:vs||'varying vec2 v;varying vec3 n3,e3;void main(){v=uv;vec4 q=modelViewMatrix*vec4(position,1.);n3=normalize(normalMatrix*normal);e3=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',fragmentShader:'varying vec2 v;varying vec3 n3,e3;uniform float t;uniform vec3 A,A2;'+fs});
function links(b){const A=new THREE.Vector3(1,9.3,0),d=Math.hypot(b.x,b.z);for(let k=0;k<3;k++){const E=new THREE.Vector3(b.x+(k-1)*1.1,b.h+.1,b.z+(k-1)*.5),mid=A.clone().lerp(E,.5);const px=-b.z/(d||1),pz=b.x/(d||1);mid.y+=5+d*.22+k*1.6;mid.x+=px*(k-1)*(3+d*.12);mid.z+=pz*(k-1)*(3+d*.12);
 const g=new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A,mid,E),60,.085,5),m=new THREE.Mesh(g,glow('uniform float head,fade;void main(){float b=head-v.x;float on=step(0.,b);float bead=pow(.5+.5*sin((v.x*9.-t*5.)*6.283),10.);gl_FragColor=vec4((A*(on*(.35+1.7*bead))+A2*exp(-b*b*900.)*3.)*fade,1.);}',null,{head:{value:0},fade:{value:1}}));m.renderOrder=3;scene.add(m);temp.push({m,k:'link',b,a:-k*.16})}}
function beam(b){const m=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,26,20,1,true).translate(0,13,0),glow('uniform float fade,ok;void main(){float rim=pow(abs(dot(n3,e3)),1.6);float dash=.55+.45*sin(v.y*60.-t*9.);vec3 c=mix(vec3(1.,.07,.03),vec3(1.,.62,.28),ok);gl_FragColor=vec4(c*rim*pow(1.-v.y,1.7)*mix(dash,1.,ok)*fade*.95,1.);}',null,{fade:{value:0},ok:{value:0}}));m.position.set(b.x,b.h,b.z);scene.add(m);temp.push({m,k:'beam',b,a:0})}
function dome(b){const rad=(b.name?6.2:3.4),m=new THREE.Mesh(new THREE.SphereGeometry(rad,48,24,0,6.2832,0,1.5708),glow('uniform float a;void main(){float f=pow(1.-abs(dot(n3,e3)),2.2);vec2 g=vec2(v.x*30.,v.y*12.);g.x+=.5*mod(floor(g.y),2.);vec2 q=abs(fract(g)-.5);float net=smoothstep(.42,.49,max(q.x,q.y));float y=v.y;float grow=smoothstep(0.,.12,a*1.5-y);float lip=exp(-pow((a*1.5-y)*9.,2.));float out_=1.-smoothstep(.62,1.,a);gl_FragColor=vec4((mix(A,A2,.35)*(f*.75+net*.20)*grow+A2*lip*.8)*out_,1.);}',null,{a:{value:0}}));m.position.set(b.x,.1,b.z);m.scale.y=Math.max(.75,(b.h+2)/rad);m.renderOrder=4;scene.add(m);temp.push({m,k:'dome',b,a:0})}
function sparks(b,N,up){const p=new Float32Array(N*3),vel=[];for(let i=0;i<N;i++){const a=Math.random()*6.283,q=Math.random()*(b.name?2.6:1.3);p.set([b.x+Math.cos(a)*q,b.h+.2,b.z+Math.sin(a)*q],i*3);const w=1+Math.random()*(up?4.5:3);vel.push([Math.cos(a)*w,(up?7:2.5)+Math.random()*(up?9:3),Math.sin(a)*w])}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const m=new THREE.Points(g,new THREE.PointsMaterial({map:dot,size:up?.95:.7,color:up?'#ffc27a':'#ff4a2a',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));m.frustumCulled=false;scene.add(m);temp.push({m,k:'spark',b,a:0,vel,life:up?1.9:.9})}

const FLOOR=.86,jobs=[];let lead=null; // lead: the rescue the camera and caption follow
function fail(b,user){if(b.hub||b.state!=='on')return false;b.state='off';const j={b,t:0,s:0};jobs.push(j);lead=j;ring(b,'#ff4a2a');sparks(b,26);beam(b);if(b.el)b.el.className='off';tell(nm(b)+' just lost its network.','bad',0);busy=14;return true}
function advance(j,dt){const b=j.b,L=j===lead;j.t+=dt;const t=j.t,D=b.h/FLOOR*.13+.7,S=.55+b.h*.13;
 b.alarm=j.s<3?(.45+.55*Math.sin(t*9))*Math.min(1,t*3):0;
 if(j.s===0){b.flick=t<.75?(Math.sin(t*47)+Math.sin(t*31)>.1-t*.6?1:.08)*(1-t*.5):0;if(t>.8){b.lit=b.target=0;b.flick=1}
  if(t>1.15){j.s=1;j.t=0;B[hubId].bump=1.1;ring(B[hubId],brand);ring(B[hubId],soft);links(b);j.r=route(b,false);if(L)tell(D.name+' gets the alert.','go',1)}}
 else if(j.s===1){if(j.r.done&&t>1.25){j.s=2;j.t=0;if(L)tell('Finding the problem.','go',2)}}
 else if(j.s===2){const k=t/S;b.scan=k<1?k*(b.h+.6):k<2?(2-k)*(b.h+.6)+.0:-.5;if(k>2){b.scan=-99;j.s=3;j.t=0;b.rise=0;dome(b);if(L)tell('Bringing it back, floor by floor.','go',3)}}
 else if(j.s===3){b.rise=t/D*(b.h+.8);if(t>D){j.s=4;j.t=0;b.lit=b.target=1;b.bump=.75;b.state='on';if(b.el)b.el.className='ok';ring(b,'#ffb27a');ring(b,'#ffe0b8');sparks(b,b.name?80:46,true);
   B.forEach(o=>{const d=Math.hypot(o.x-b.x,o.z-b.z);if(o!==b&&o.state==='on'&&d<26)o.wave=.06+d/22});if(L)tell(nm(b)+' is back online.','ok',4)}}
 else{b.rise=(b.h+.8)+t*14;if(t>2.6){b.rise=-99;if(b.el&&b.state==='on')b.el.className='';jobs.splice(jobs.indexOf(j),1);if(lead===j){lead=null;busy=3.2}}}}
let busy=6,turn=0,T=0,started=false;
function step(dt){T+=dt;U.t.value=T;
 if(!started&&T>.25){started=true;B[hubId].target=1;B[hubId].state='on';B.forEach(b=>{if(b.name&&!b.hub)route(b,true)});ring(B[hubId],brand)}
 if(started)U.reach.value=(T-.45)*34;
 B.forEach(b=>{if(b.state==='dark'&&!b.name&&U.reach.value>b.r){b.state='on';b.target=1}
  if(b.wave>0&&(b.wave-=dt)<=0){b.bump=.6}
  if(b.bump>0)b.bump=Math.max(0,b.bump-dt*.55);
  b.lit+=(b.target-b.lit)*Math.min(1,dt*(b.target?2.6:9))});
 for(let i=routes.length-1;i>=0;i--){const r=routes[i];r.head+=dt*(r.keep?30:46+r.L*.25);r.m.material.uniforms.head.value=r.head;
  if(!r.done&&r.head>=r.L){r.done=true;ring(r.b,soft);if(r.b.state==='dark'){r.b.target=1;r.b.state='on'}}
  if(r.done&&!r.keep){if(jobs.some(j=>j.r===r&&j.s<4))continue;r.age+=dt;r.m.material.uniforms.fade.value=Math.max(0,1-r.age/1.6);if(r.age>1.6){scene.remove(r.m);r.m.geometry.dispose();r.m.material.dispose();routes.splice(i,1)}}}
 for(let i=rings.length-1;i>=0;i--){const r=rings[i];r.a+=dt/1.3;const e=1-Math.pow(1-Math.min(1,r.a),3);r.m.scale.setScalar(2+e*9);r.m.material.opacity=(1-e)*.9;if(r.a>=1){scene.remove(r.m);r.m.geometry.dispose();r.m.material.dispose();rings.splice(i,1)}}
 for(const j of [...jobs])advance(j,dt);
 for(let i=temp.length-1;i>=0;i--){const o=temp[i],u=o.m.material.uniforms,st=jobs.find(j=>j.b===o.b),live=st&&st.s<4;o.a+=dt;let end=false;
  if(o.k==='link'){u.head.value=Math.max(0,o.a/.95);if(!live){o.f=(o.f??1)-dt*1.4;u.fade.value=Math.max(0,o.f);end=o.f<=0}}
  else if(o.k==='beam'){if(live)u.fade.value=Math.min(1,o.a*2);else{u.ok.value=1;o.f=(o.f??1.5)-dt*.8;u.fade.value=Math.max(0,o.f);end=o.f<=0}}
  else if(o.k==='dome'){u.a.value=o.a/3.6;end=o.a>3.6}
  else{const p=o.m.geometry.attributes.position;for(let k=0;k<o.vel.length;k++){const w=o.vel[k];w[1]-=9*dt;p.array[k*3]+=w[0]*dt;p.array[k*3+1]=Math.max(.1,p.array[k*3+1]+w[1]*dt);p.array[k*3+2]+=w[2]*dt}p.needsUpdate=true;o.m.material.opacity=Math.max(0,1-o.a/o.life);end=o.a>o.life}
  if(end){drop(o);temp.splice(i,1)}}
 busy-=dt;if(busy<0&&!jobs.length&&!reduce){const L=B.filter(b=>b.name&&!b.hub);fail(L[(turn++*2)%L.length])}
 boxes.forEach((b,i)=>{const o=B[b.id];lit[i]=o.lit*(o.flick??1)+(o.bump||0);fx[i*3]=o.scan??-99;fx[i*3+1]=o.rise??-99;fx[i*3+2]=o.alarm||0});litA.needsUpdate=fxA.needsUpdate=true;
 lampS.forEach(s=>{s.material.opacity=B[s.id_].lit*.95});
 traffic.material.opacity=Math.min(.85,Math.max(0,(T-1.6)*.5));
 cars.forEach((c,i)=>{c.p+=c.dir*c.v*dt;if(Math.abs(c.p)>85)c.p=-85*c.dir;cp[i*3]=c.ax?c.p:c.lane;cp[i*3+1]=.35;cp[i*3+2]=c.ax?c.lane:c.p});cg.attributes.position.needsUpdate=true}
const hubId=B.findIndex(b=>b.hub);

// Camera
let keep=[],W,H,phone,mx=0,my=0,cx=0,cy=0,zoom=0;const foc=new THREE.Vector3(),look=new THREE.Vector3();const comp=new EffectComposer(renderer);comp.addPass(new RenderPass(scene,cam));const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.42,.45,.6);comp.addPass(bloom);comp.addPass(new OutputPass());
function size_(){W=hero.clientWidth;H=hero.clientHeight;phone=W<800;const d=Math.min(devicePixelRatio||1,phone?1.5:1.6);renderer.setPixelRatio(d);renderer.setSize(W,H,false);comp.setPixelRatio(d);comp.setSize(W,H);cam.aspect=W/H;cam.fov=phone?46:30;
 if(phone)cam.setViewOffset(W,H,0,-H*.25,W,H);else if(LAYOUT==='center')cam.setViewOffset(W,H,0,-H*.24,W,H);else cam.setViewOffset(W,H,W*(LAYOUT==='right'?.17:-.17),-H*.05,W,H);cam.updateProjectionMatrix();const h=hero.getBoundingClientRect();keep=[...hero.querySelectorAll('.scene-copy>*')].map(e=>{const q=e.getBoundingClientRect();return [q.left-h.left-10,q.right-h.left+10,q.top-h.top-6,q.bottom-h.top+30]})}
size_();document.fonts?.ready.then(size_);addEventListener('resize',()=>{size_();if(reduce)draw()});
const v=new THREE.Vector3(),ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),4);
function draw(){const F=lead&&!reduce?lead.b:null;zoom+=((F?1:0)-zoom)*.022;if(F)foc.lerp(v.set(F.x,0,F.z),.03);const k=reduce?1:ease(T/5.2);cx+=(mx-cx)*.05;cy+=(my-cy)*.05;const a=(LAYOUT==='right'?-.62:LAYOUT==='center'?.36:.62)+(1-k)*.75+(reduce?0:Math.sin(T*.07)*.10)+cx*.12,R=((phone?96:84)-(1-k)*44)*(1-zoom*(phone?.16:.24)),y=6+k*(phone?30:16)-cy*4;
 look.copy(foc).multiplyScalar(zoom*.5);cam.position.set(Math.sin(a)*R+look.x,y,Math.cos(a)*R+look.z);cam.lookAt(look.x,(phone?2:6.5)-zoom*1.5,look.z);
 comp.render();
 // The building being rescued keeps its label. The partner's label moves up when the two would touch, and any other label gives way.
 const main=lead&&lead.b,placed=[];
 named.forEach(b=>{v.set(b.x,b.h+(b.hub?.6:.8),b.z).project(cam);b.X=(v.x*.5+.5)*W;b.Y=(-v.y*.5+.5)*H;b.w=b.w||b.el.offsetWidth});
 [...named].sort((a,b)=>(b===main)-(a===main)||(b.hub?1:0)-(a.hub?1:0)).forEach(b=>{const hit=()=>placed.find(o=>Math.abs(o.X-b.X)<(o.w+b.w)/2+6&&Math.abs(o.Y-b.Y)<30);
  let o=hit();if(o&&b.hub){b.Y=o.Y-31;o=null}
  const show=b.state!=='dark'&&k>.7&&!o&&b.X>b.w/2+4&&b.X<W-b.w/2-4&&!keep.some(q=>b.X+b.w/2>q[0]&&b.X-b.w/2<q[1]&&b.Y>q[2]&&b.Y<q[3]);
  if(show)placed.push(b);b.el.style.transform=`translate(${b.X}px,${b.Y}px) translate(-50%,-100%)`;b.el.style.opacity=show?1:0})}

// Tap any building to knock it offline
const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
const pick=e=>{const r=canvas.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,cam);const h=ray.intersectObject(mesh)[0];return h?boxes[h.instanceId].id:-1};
let lastPick=0,paused=false;
hero.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mx=e.clientX/W*2-1;my=e.clientY/H*2-1;const now=performance.now();if(now-lastPick<50)return;lastPick=now;const id=e.target===canvas?pick(e):-1;U.hover.value=id>=0&&!B[id].hub?id:-1;canvas.style.cursor=U.hover.value>=0?'pointer':''});
canvas.addEventListener('click',e=>{const id=pick(e);if(id<0)return;if(B[id].hub){B.filter(b=>b.name&&!b.hub).forEach(b=>ring(b,brand));ring(B[id],brand)}else fail(B[id],true);if(paused)pauseBtn.click();if(reduce){for(let i=0;i<420;i++)step(.03);draw()}});

if(location.hash==='#scene-test'){window.__scene={step,draw,tap:()=>fail(B.find(b=>b.name&&!b.hub),true),fail,B,lean:n=>{for(let i=0;i<n;i++){const F=lead?lead.b:null;zoom+=((F?1:0)-zoom)*.022;if(F)foc.lerp(v.set(F.x,0,F.z),.03)}}};return}
if(reduce){for(let i=0;i<300;i++)step(.03);draw();document.fonts?.ready.then(draw);if(pauseBtn)pauseBtn.hidden=true;return}
let on=true,last=performance.now(),slow=0,frames=0;
new IntersectionObserver(([e])=>{on=e.isIntersecting;wake()}).observe(hero);
if(pauseBtn)pauseBtn.addEventListener('click',()=>{paused=!paused;pauseBtn.textContent=paused?'Play':'Pause';wake()});
let looping=false;function wake(){if(on&&!paused&&!looping){looping=true;last=performance.now();requestAnimationFrame(loop)}}
function loop(now){if(!on||paused){looping=false;return}const dt=Math.min(.05,(now-last)/1000);const raw=now-last;last=now;if(dt>0){step(dt);draw();if(++frames>40&&raw>34&&++slow===45){bloom.enabled=false;renderer.setPixelRatio(1);comp.setPixelRatio(1)}
  // Still too slow after the glow is off: hold the picture and let the visitor press Play.
  if(slow>45&&raw>70&&++slow===135&&pauseBtn)pauseBtn.click()}requestAnimationFrame(loop)}
}
