// Swarm: thousands of lights gather into the partner's name, then into a picture of each main service. The cursor parts them; a tap scatters them.
import * as THREE from 'three';
import {run,D,SHAPES,BRAND,SOFT,rnd,tell} from './stage.js';
const S=512;
// Each drawing fills a 512 by 512 square. They are sampled into points, so only the silhouette matters.
const DRAW={
 shield(x){x.beginPath();x.moveTo(256,40);x.bezierCurveTo(320,85,390,100,440,104);x.bezierCurveTo(446,290,390,410,256,476);x.bezierCurveTo(122,410,66,290,72,104);x.bezierCurveTo(122,100,192,85,256,40);x.lineWidth=30;x.stroke();x.lineWidth=40;x.beginPath();x.moveTo(170,262);x.lineTo(234,326);x.lineTo(348,200);x.stroke()},
 cloud(x){x.lineWidth=30;x.beginPath();x.arc(170,300,84,Math.PI*.5,Math.PI*1.45);x.arc(262,212,104,Math.PI*1.08,Math.PI*1.86);x.arc(376,302,82,Math.PI*1.5,Math.PI*.5);x.closePath();x.stroke();x.lineWidth=32;x.beginPath();x.moveTo(256,350);x.lineTo(256,236);x.moveTo(208,280);x.lineTo(256,232);x.lineTo(304,280);x.stroke()},
 wifi(x){x.lineWidth=38;for(const r of [110,200,290]){x.beginPath();x.arc(256,410,r,Math.PI*1.25,Math.PI*1.75);x.stroke()}x.beginPath();x.arc(256,400,36,0,7);x.fill()},
 headset(x){x.lineWidth=32;x.beginPath();x.arc(256,250,166,Math.PI,0);x.stroke();for(const a of [58,376])x.fillRect(a,240,78,140);x.beginPath();x.moveTo(414,380);x.quadraticCurveTo(410,452,300,454);x.stroke();x.beginPath();x.arc(282,454,28,0,7);x.fill()},
 phone(x){x.lineWidth=28;x.strokeRect(150,50,212,412);x.fillRect(222,410,68,18);x.lineWidth=20;for(const r of [46,92]){x.beginPath();x.arc(216,276,r,-Math.PI*.5,0);x.stroke()}x.beginPath();x.arc(216,276,18,0,7);x.fill()},
 server(x){x.lineWidth=24;for(let k=0;k<3;k++){x.strokeRect(76,74+k*126,360,100);x.beginPath();x.arc(130,124+k*126,17,0,7);x.fill();x.fillRect(190,114+k*126,200,20)}},
 laptop(x){x.lineWidth=28;x.strokeRect(106,106,300,204);x.beginPath();x.moveTo(44,384);x.lineTo(468,384);x.lineTo(420,334);x.lineTo(92,334);x.closePath();x.fill();x.lineWidth=24;x.beginPath();x.moveTo(150,214);x.lineTo(210,214);x.lineTo(238,162);x.lineTo(274,256);x.lineTo(300,214);x.lineTo(362,214);x.stroke()},
 chart(x){x.lineWidth=30;x.beginPath();x.moveTo(64,60);x.lineTo(64,448);x.lineTo(456,448);x.stroke();[130,210,170,300].forEach((h,i)=>x.fillRect(112+i*88,420-h,56,h))}};
function cloudOf(N,w,h,paint,width){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle=x.strokeStyle='#fff';x.lineJoin=x.lineCap='round';paint(x);
 const d=x.getImageData(0,0,w,h).data,hits=[];for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2)if(d[(j*w+i)*4+3]>120)hits.push(i,j);
 const out=new Float32Array(N*3),k=width/w,n=hits.length/2||1;for(let i=0;i<N;i++){const q=Math.floor(rnd()*n)*2;out[i*3]=((hits[q]||0)+rnd()*2-w/2)*k;out[i*3+1]=-((hits[q+1]||0)+rnd()*2-h/2)*k;out[i*3+2]=(rnd()-.5)*width*.05}return out}
function nameLines(name){const w=name.split(/\s+/);if(name.length<=9||w.length<2)return [name];let best=[name],m=1e9;for(let i=1;i<w.length;i++){const a=w.slice(0,i).join(' '),b=w.slice(i).join(' '),l=Math.max(a.length,b.length);if(l<m){m=l;best=[a,b]}}return best}

run(({scene,phone,reduce})=>{
 const N=phone?15000:34000,list=[{say:D.name,p:null},...SHAPES.slice(0,4).map(s=>({say:s.n,k:s.k}))];
 const points=i=>{const s=list[i];if(s.p)return s.p;
  if(!s.k){const L=nameLines(D.name);s.p=cloudOf(N,1200,L.length*300,x=>{x.textAlign='center';x.textBaseline='middle';x.font='800 200px system-ui,Arial,sans-serif';const f=Math.min(260,200*1120/Math.max(...L.map(l=>x.measureText(l).width)));x.font=`800 ${f}px system-ui,Arial,sans-serif`;L.forEach((l,k)=>x.fillText(l,600,150*L.length+(k-(L.length-1)/2)*f*1.06))},25)}
  else s.p=cloudOf(N,S,S,DRAW[s.k]||DRAW.laptop,15);return s.p};
 const from=new Float32Array(N*3),r=new Float32Array(N*4);for(let i=0;i<N;i++){const a=rnd()*6.283,b=Math.acos(rnd()*2-1),q=26+rnd()*26;from.set([Math.sin(b)*Math.cos(a)*q,Math.cos(b)*q*.7,Math.sin(b)*Math.sin(a)*q],i*3);r.set([rnd(),rnd(),rnd(),rnd()],i*4)}
 const g=new THREE.BufferGeometry(),A=new THREE.BufferAttribute(from,3),B=new THREE.BufferAttribute(new Float32Array(points(0)),3);g.setAttribute('position',A);g.setAttribute('to',B);g.setAttribute('r',new THREE.BufferAttribute(r,4));
 const U={t:{value:0},m:{value:0},A:{value:BRAND},A2:{value:SOFT},ptr:{value:new THREE.Vector3(99,99,0)},hit:{value:new THREE.Vector4(0,0,0,99)},px:{value:phone?1.5:1.6},spin:{value:0}};
 const pts=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 to;attribute vec4 r;uniform float t,m,px,spin;uniform vec3 ptr;uniform vec4 hit;varying float hot,mixc,al;
  void main(){float k=smoothstep(0.,1.,clamp((m*1.55-r.x*.55),0.,1.));float fly=sin(k*3.14159);vec3 p=mix(position,to,k);
   float a=fly*(1.6+r.y*2.4);p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;p+=fly*vec3(sin(p.y*.35+r.z*6.+t),cos(p.x*.3+r.w*6.+t*.8),sin(p.x*.25+r.y*6.))*(3.+r.z*5.);
   p+=vec3(sin(t*1.1+r.z*40.),cos(t*.9+r.w*40.),sin(t+r.y*40.))*.09;
   if(r.w>.93)p+=normalize(vec3(r.x-.5,r.y-.5,r.z-.5))*(1.5+6.*r.y);
   vec3 d=p-ptr;float l=length(d.xy);float push=exp(-l*l*.16)*2.9;p+=vec3(normalize(d.xy+.001)*push,push*(r.z-.3)*2.4);
   float w=hit.w;float ring=length(p.xy-hit.xy);float wave=exp(-pow(ring-w*16.,2.)*.12)*exp(-w*1.1)*step(0.,w);float blow=exp(-ring*.12)*smoothstep(0.,.25,w)*exp(-w*1.25)*7.;p+=vec3(normalize(p.xy-hit.xy+.001),r.z*2.-1.)*(wave*3.+blow*(.3+r.x));
   float c=cos(spin),s=sin(spin);p.xz=mat2(c,-s,s,c)*p.xz;
   hot=fly*.7+push*.25+wave;mixc=r.y;al=.35+.65*r.z;vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=px*(1.+r.x*1.5+(r.w>.985?3.:0.))*52./-q.z;}`,
  fragmentShader:`uniform vec3 A,A2;varying float hot,mixc,al;void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,.05,d);vec3 c=mix(A,A2,smoothstep(.45,1.,mixc)+hot*.35);gl_FragColor=vec4(c*(.75+hot*.6),s*al);}`}));pts.frustumCulled=false;scene.add(pts);
 // Quiet backdrop: a floor of dots that ripples, so the swarm has a place to be.
 {const n=phone?2600:7000,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([(rnd()-.5)*150,0,(rnd()-.8)*90],i*3);const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.BufferAttribute(p,3));
  const f=new THREE.Points(q,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'uniform float t,px;varying float a;void main(){vec3 p=position;float w=sin(p.x*.16+t*.7)+cos(p.z*.2-t*.5);p.y=-10.5+w*.8;a=(.25+.25*w)*smoothstep(75.,20.,length(p.xz));vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=px*70./-q.z;}',fragmentShader:'uniform vec3 A;varying float a;void main(){gl_FragColor=vec4(A,a*smoothstep(.5,.1,length(gl_PointCoord-.5)));}'}));f.frustumCulled=false;scene.add(f)}
 let i=0,hold=0,tx=0;const plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),at=new THREE.Vector3();
 function next(){i=(i+1)%list.length;const cur=B.array;A.array.set(cur);A.needsUpdate=true;B.array.set(points(i));B.needsUpdate=true;U.m.value=0;hold=0;tell(list[i].say,i?'ok':'')}
 tell(D.name);
 return {warm:130,after:20,step(dt,T){U.t.value=T;U.m.value=Math.min(1,U.m.value+dt/2.3);U.hit.value.w+=dt;U.spin.value=Math.sin(T*.35)*.32+tx*.18;if(U.m.value>=1){hold+=dt;if(hold>(i?2.6:3.4)&&list.length>1&&!reduce)next()}},
  move(ray,pt){tx+=(pt.x-tx)*.1;if(ray.intersectPlane(plane,at))U.ptr.value.lerp(at,.6)},
  tap(ray){if(ray.intersectPlane(plane,at))U.hit.value.set(at.x,at.y,0,0)},
  frame(cam,phone,W,H){cam.fov=phone?44:32;const need=phone?29:27,span=phone?.94:LAYOUTW();cam.position.set(0,1.5,need/(2*Math.tan(cam.fov*Math.PI/360)*(W/H)*span));cam.lookAt(0,phone?-2.5:-.2,0)}};
 function LAYOUTW(){return D.layout==='center'?.5:.47}
},{glow:[.45,.6,.35]});
