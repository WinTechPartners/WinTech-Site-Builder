// Lighthouse: the partner is the light on the rock; the boats are the kinds of customers it serves. Lightning puts one in the dark, the beam finds it and brings it back.
import * as THREE from 'three';
import {run,D,LAYOUT,PLACES,BRAND,SOFT,rnd,tell,dot} from './stage.js';
const WAVES=[[.8,.6,.085,.78,1.0],[-.4,.9,.14,.42,1.4],[.96,-.28,.23,.22,1.9],[.2,-.98,.41,.10,2.6]]; // direction x, z, frequency, height, speed
const height=(x,z,t)=>WAVES.reduce((s,[a,b,f,h,v])=>s+Math.sin((x*a+z*b)*f+t*v)*h,0);
const SEA=`float sea(vec2 p,float t){return ${WAVES.map(([a,b,f,h,v])=>`sin(dot(p,vec2(${a.toFixed(3)},${b.toFixed(3)}))*${f.toFixed(3)}+t*${v.toFixed(3)})*${h.toFixed(3)}`).join('+')};}`;

run(({scene,phone,reduce})=>{
 const U={t:{value:0},A:{value:BRAND},A2:{value:SOFT},dir:{value:new THREE.Vector2(1,0)},flash:{value:0},spot:{value:new THREE.Vector4(0,0,0,0)}},glowDot=dot(),TOP=11.6;
 const noise='float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.7)*.08;}';
 scene.add(new THREE.Mesh(new THREE.SphereGeometry(500,40,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:U,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform float t,flash;uniform vec3 A;${noise}void main(){vec3 q=normalize(d);vec2 u=q.xz/(abs(q.y)+.16);float c=fb(u*1.3+t*.03),e=fb(u*2.6-t*.02+c);float cl=smoothstep(.3,.75,c*.6+e*.5);vec3 base=mix(vec3(.040,.055,.085),vec3(.006,.009,.018),smoothstep(0.,.45,q.y));base=mix(base,base*.35+vec3(.004),cl);base+=A*.035*exp(-abs(q.y)*9.);base+=flash*vec3(.35,.42,.62)*(1.-cl*.6)*(.35+e)*exp(-abs(q.y)*1.4);gl_FragColor=vec4(base,1.);}`})));
 // Sea
 const g=new THREE.PlaneGeometry(420,420,phone?150:230,phone?150:230).rotateX(-Math.PI/2);{const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i)/210,z=p.getZ(i)/210;p.setX(i,Math.sign(x)*Math.pow(Math.abs(x),1.7)*210);p.setZ(i,Math.sign(z)*Math.pow(Math.abs(z),1.7)*210)}}
 const sea=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,vertexShader:`uniform float t;varying vec3 w;${SEA}void main(){w=position;w.y=sea(w.xz,t)*smoothstep(200.,90.,length(w.xz));gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);}`,
  fragmentShader:`uniform float t,flash;uniform vec2 dir;uniform vec3 A,A2;uniform vec4 spot;varying vec3 w;${SEA}${noise}
  void main(){vec2 e=vec2(.12,0.);float r=length(w.xz),fine=smoothstep(130.,20.,length(cameraPosition-w));vec2 p=w.xz;
   #define HH(q) (sea(q,t)+(fb(q*1.1+t*.5)*.75+fb(q*3.1-t*.7)*.22)*fine)
   float a=HH(p);vec3 N=normalize(vec3(a-HH(p+e.xy),e.x*1.25,a-HH(p+e.yx)));vec3 V=normalize(cameraPosition-w);float F=pow(1.-max(0.,dot(N,V)),4.);
   vec3 c=vec3(.0025,.0055,.0095)+F*vec3(.030,.043,.068)+max(0.,a)*vec3(.002,.006,.008);
   c+=smoothstep(1.15,1.9,a+fb(p*2.6)*.5)*vec3(.05,.06,.07);
   float along=dot(p,dir),off=abs(p.x*dir.y-p.y*dir.x);float beam=step(0.,along)*exp(-pow(off/(1.6+along*.085),2.))*smoothstep(150.,8.,r)*smoothstep(2.,9.,r);
   vec3 L=normalize(vec3(0.,${TOP.toFixed(1)},0.)-w),Hf=normalize(L+V);float sp=pow(max(0.,dot(N,Hf)),26.);c+=beam*(vec3(1.,.86,.62)*(sp*1.7+.055+.10*max(0.,dot(N,L))));
   c+=A*exp(-r*.13)*(.10+sp*.9);
   float s=length(p-spot.xy);c+=mix(A,A2,.4)*spot.z*(exp(-pow((s-spot.w)*.9,2.))*.55+exp(-s*s*.035)*.20)*(.4+max(0.,N.y));
   c+=flash*vec3(.20,.25,.36)*(.15+F+pow(max(0.,dot(N,normalize(V+vec3(.3,.8,-.5)))),20.));
   c=mix(c,vec3(.010,.014,.022)+flash*vec3(.06,.07,.10),smoothstep(70.,190.,length(cameraPosition-w)));gl_FragColor=vec4(c,1.);}`}));sea.frustumCulled=false;scene.add(sea);
 // Solid things share one simple lit material: glow is the color it gives off itself.
 const solid=(geo,color,glow,own)=>{const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms:{...U,C:{value:new THREE.Color(color)},G:{value:new THREE.Color(glow||'#000')},on:{value:1},lit:{value:0},...own},side:THREE.DoubleSide,vertexShader:'varying vec3 w,p;void main(){p=position;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader:'uniform vec3 C,G,A;uniform float on,flash,lit;varying vec3 w,p;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));float l=.05+.10*max(0.,n.y)+.07*max(0.,dot(n,normalize(vec3(.7,.3,.6))));l+=lit*(.35+.35*max(0.,dot(n,normalize(vec3(0.,11.,0.)-w))));vec3 c=C*(l+flash*(.35+.5*max(0.,n.y)))+G*on;gl_FragColor=vec4(c,1.);}'}));return m};
 const add=(o,x,y,z,to=scene)=>{o.position.set(x,y,z);to.add(o);return o};
 {const r=new THREE.IcosahedronGeometry(6,3),p=r.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.17*Math.sin(x*1.7+z*.9)+.12*Math.sin(y*2.3+z*2.1+x);p.setXYZ(i,x*k*1.12,Math.min(y*k*.5,2.1+.2*Math.sin(x*2+z)),z*k)}add(solid(r,'#4a4a52'),0,.2,0)}
 for(let k=0;k<6;k++){const a=1.45-k*.13;add(solid(new THREE.CylinderGeometry(a-.13,a,1.35,28,1,true),k%2?'#e9e2d8':'#'+BRAND.getHexString(),k%2?'#0b0a09':'#'+BRAND.clone().multiplyScalar(.05).getHexString()),0,2.6+k*1.35,0)}
 add(solid(new THREE.CylinderGeometry(1.15,1.15,.22,28),'#2a2a30'),0,10.7,0);add(solid(new THREE.CylinderGeometry(.62,.62,1.5,20),'#fff','#fff2d6'),0,TOP,0);add(solid(new THREE.ConeGeometry(1,.95,24),'#'+BRAND.getHexString()),0,12.8,0);
 add(solid(new THREE.BoxGeometry(2.6,1.5,2),'#cfc8bd'),3,2.8,.6);add(solid(new THREE.ConeGeometry(2,1.1,4).rotateY(Math.PI/4),'#'+BRAND.getHexString()),3,4.1,.6);for(const x of [2.4,3.4])add(solid(new THREE.PlaneGeometry(.42,.5),'#000','#ffb764'),x,2.9,1.62);
 const lamp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowDot,color:'#ffe9c4',blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));lamp.scale.setScalar(9);add(lamp,0,TOP,0);
 // Beam: two crossed sheets of light that fade with distance
 const beam=new THREE.Group();add(beam,0,TOP,0);for(let k=0;k<2;k++){const L=105,q=new THREE.BufferGeometry(),w=8.6;q.setAttribute('position',new THREE.Float32BufferAttribute([0,-.35,0,0,.35,0,L,-w,0,L,w,0],3));q.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,0,1,1,0,1,1],2));q.setIndex([0,2,1,1,2,3]);
  const m=new THREE.Mesh(new THREE.ConeGeometry(w,L,40,30,true).rotateZ(Math.PI/2).translate(L/2,0,0),new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:'varying vec3 p,N,E;void main(){p=position;vec4 q=modelViewMatrix*vec4(position,1.);N=normalize(normalMatrix*normal);E=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',fragmentShader:`varying vec3 p,N,E;uniform float t;${noise}void main(){float d=p.x/105.;float soft=pow(abs(dot(normalize(N),E)),1.6);float mist=.6+.6*fb(vec2(p.x*.12-t*.6,p.y*.3+t*.2));gl_FragColor=vec4(vec3(1.,.87,.64)*soft*mist*(exp(-d*4.2)*.34+.012)*smoothstep(1.,.6,d),1.);}`}));if(k)m.scale.set(1,.45,.45);m.frustumCulled=false;m.renderOrder=3;beam.add(m)}
 // Boats
 const spots=phone?[[11,8],[-6,13],[5,-13],[-10,-3],[7,21]]:[[17,15],[-15,17],[24,-7],[3,27],[-23,-6]],boats=PLACES.slice(0,5).map((p,i)=>{const b=new THREE.Group(),wins=[];
  const hull=new THREE.BoxGeometry(4.4,1.1,1.6,4,1,1),q=hull.attributes.position;for(let k=0;k<q.count;k++){const x=q.getX(k),y=q.getY(k);if(x>2.1){q.setZ(k,0);q.setX(k,x+.9+(y>0?.5:0));if(y>0)q.setY(k,y+.35)}if(y<0)q.setZ(k,q.getZ(k)*.55)}
  const parts=[add(solid(hull,i%2?'#d7d0c6':'#8d2f28'),0,.4,0,b),add(solid(new THREE.BoxGeometry(1.7,1.1,1.1),'#e6e0d6'),-.5,1.45,0,b),add(solid(new THREE.BoxGeometry(2,.14,1.3),'#33333a'),-.5,2.05,0,b),add(solid(new THREE.CylinderGeometry(.05,.05,2.2,6),'#77777e'),.2,3,0,b)];
  for(const z of [.57,-.57])for(const x of [-1,-.45,.1]){const w=solid(new THREE.PlaneGeometry(.36,.42),'#000','#ffb45c');add(w,x,1.5,z,b);wins.push(w)}
  const m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowDot,color:'#ffd092',blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));m.scale.setScalar(2.3);add(m,.2,4.1,0,b);const c=new THREE.Sprite(m.material.clone());c.scale.setScalar(3.6);c.material.opacity=.35;add(c,-.4,1.5,0,b);
  scene.add(b);const o={b,p,wins,m,c,parts,x:spots[i][0],z:spots[i][1],a:rnd()*6,face:rnd()*.8-.4+(i%2?2.7:0),lit:1,state:'on',at:new THREE.Vector3()};o.label={at:o.at,text:p.n,now:()=>o.state==='on'?'on':o.state};return o});
 // Rain
 const RN=phone?900:2200,rp=new Float32Array(RN*6),rv=[];for(let i=0;i<RN;i++)rv.push([(rnd()-.5)*90,rnd()*40,(rnd()-.5)*90]);const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));const rain=new THREE.LineSegments(rg,new THREE.LineBasicMaterial({color:'#8fa6c8',transparent:true,opacity:.13,depthWrite:false}));rain.frustumCulled=false;scene.add(rain);
 let bolt=null,ang=.4,job=null,wait=3.4,turn=0,flash=0,mx=0;const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),v=new THREE.Vector3();
 function strike(x,z){if(bolt){scene.remove(bolt);bolt.geometry.dispose();bolt.material.dispose()}const pos=[];const seg=(a,b,w)=>{const d=b.clone().sub(a),s=new THREE.Vector3(-d.z,0,d.x).normalize();if(s.lengthSq()<.1)s.set(1,0,0);const c=Math.cos(cang),q=Math.sin(cang);s.set(c*w,0,-q*w);pos.push(a.x-s.x,a.y,a.z-s.z,a.x+s.x,a.y,a.z+s.z,b.x-s.x,b.y,b.z-s.z,b.x-s.x,b.y,b.z-s.z,a.x+s.x,a.y,a.z+s.z,b.x+s.x,b.y,b.z+s.z)};
  const run_=(p,n,w,j,fork)=>{for(let i=0;i<n;i++){const k=(i+1)/n,q=new THREE.Vector3(p.x+(Math.random()-.5)*j,p.y-(fork?2.2:46/n),p.z+(Math.random()-.5)*j);if(!fork){q.x+=(x-q.x)*k*k*.9;q.z+=(z-q.z)*k*k*.9;if(i===n-1)q.set(x,.5,z)}seg(p,q,w*(fork?1-k*.8:1));if(!fork&&Math.random()<.28)run_(q.clone(),5,w*.45,3.4,true);p=q}};
  run_(new THREE.Vector3(x+(Math.random()-.5)*12,46,z+(Math.random()-.5)*8),17,.11,4,false);const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));bolt=new THREE.Mesh(q,new THREE.MeshBasicMaterial({color:new THREE.Color(3,3.4,4.6),transparent:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));bolt.frustumCulled=false;bolt.age=0;scene.add(bolt);flash=1.25}
 function hit(o){if(job||o.state!=='on')return;job={o,s:0,t:0};o.state='off';strike(o.x,o.z);tell(o.p.s+' is in the dark.','bad',0)}
 let cang=.35;tell('');
 return {warm:110,after:300,labels:[{at:new THREE.Vector3(0,14,0),text:D.name,hub:true},...boats.map(o=>o.label)],
  step(dt,T){U.t.value=T;flash=Math.max(0,flash-dt*2.4);U.flash.value=flash*(.55+.45*Math.sin(T*70));wait-=dt;if(wait<0&&!job&&!reduce){const b=boats[turn++*2%boats.length];if(b)hit(b);wait=4}
   if(bolt){bolt.age+=dt;bolt.material.opacity=bolt.age<.42?(Math.sin(bolt.age*80)>-.4?1:.25):Math.max(0,1-(bolt.age-.42)*5);if(bolt.age>.7){scene.remove(bolt);bolt.geometry.dispose();bolt.material.dispose();bolt=null}}
   if(job){const o=job.o;job.t+=dt;const want=Math.atan2(o.z,o.x),d=Math.atan2(Math.sin(want-ang),Math.cos(want-ang));
    if(job.s===0){o.lit=job.t<.6&&Math.sin(job.t*50)>.2?.5:0;if(job.t>1.2){job.s=1;job.t=0;tell(D.name+' is already looking.','go',1)}}
    else if(job.s===1){ang+=Math.sign(d)*Math.min(Math.abs(d),dt*(.5+Math.abs(d)*1.7));if(Math.abs(d)<.02&&job.t>.9){job.s=2;job.t=0;tell('Found it.','go',2)}}
    else if(job.s===2){ang+=d*.2;U.spot.value.set(o.x,o.z,Math.min(1,job.t*2),2+(job.t*5)%7);if(job.t>1.3){job.s=3;job.t=0;tell('Bringing the power back.','go',3)}}
    else if(job.s===3){ang+=d*.2;o.lit=Math.min(1,job.t/1.1);U.spot.value.set(o.x,o.z,1,2+(job.t*5)%7);if(job.t>1.2){job.s=4;job.t=0;o.state='ok';o.pop=1;tell(o.p.s+' is lit and moving again.','ok',4)}}
    else{ang+=d*.1;U.spot.value.set(o.x,o.z,Math.max(0,1-job.t),3+job.t*14);if(job.t>2.2){o.state='on';job=null;wait=2.8}}}
   else ang+=dt*.42;
   U.dir.value.set(Math.cos(ang),Math.sin(ang));beam.rotation.set(0,-ang,-.105,'YXZ');
   boats.forEach(o=>{const y=height(o.x,o.z,T),dx=height(o.x+1.5,o.z,T)-height(o.x-1.5,o.z,T),dz=height(o.x,o.z+1,T)-height(o.x,o.z-1,T);o.b.position.set(o.x,y-.1,o.z);o.b.rotation.set(-dz*.3,o.face+Math.sin(T*.2+o.a)*.15,dx*.22);o.pop=Math.max(0,(o.pop||0)-dt*.8);const l=o.lit+o.pop;o.wins.forEach(w=>w.material.uniforms.on.value=l);o.m.material.opacity=Math.min(1,l);o.c.material.opacity=.35*l;
    const c=Math.cos(ang)*o.x+Math.sin(ang)*o.z,s=Math.abs(Math.cos(ang)*o.z-Math.sin(ang)*o.x),b=c>0?Math.exp(-s*s*.08):0;o.parts.forEach(p=>p.material.uniforms.lit.value=b);o.at.set(o.x,y+5,o.z)});
   for(let i=0;i<RN;i++){const r=rv[i];r[1]-=dt*34;if(r[1]<0)r[1]+=40;rp.set([r[0],r[1],r[2],r[0]+.10,r[1]+.8,r[2]],i*6)}rg.attributes.position.needsUpdate=true},
  move(ray,pt){mx+=(pt.x-mx)*.1},
  tap(ray){if(!ray.intersectPlane(plane,v)||v.length()>90)return;const o=boats.map(b=>[Math.hypot(b.x-v.x,b.z-v.z),b]).sort((a,b)=>a[0]-b[0])[0];if(o&&o[0]<6)hit(o[1]);else strike(v.x,v.z)},
  frame(cam,phone,W,H){cam.fov=phone?46:32;this.d=phone?72:Math.max(60,60*1.7/(W/H))},
  look(cam,phone,T){cang=.35+(reduce?0:Math.sin(T*.09)*.22)+mx*.1;const e=reduce?1:1-Math.exp(-T*.8),d=this.d*(1.35-.35*e);cam.position.set(Math.sin(cang)*d,(phone?17:9.5)+(1-e)*14,Math.cos(cang)*d);cam.lookAt(0,phone?5:LAYOUT==='center'?10.5:6.4,0)}}
},{glow:[.4,.55,.62]});
