// Hero choice: each site gets the hero tool that fits its business.
//   photo   = the partner's own large photo, when their site has a good one
//   blender = a headless Blender studio render in the brand colors, for products, devices, objects and brand-led businesses
//   flux    = the Runware photo brief (people-free scenes of places and workplaces), the default
// A manual style on the job (or its queue entry) always wins. Any failure falls back to the Runware hero.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {ROOT} from './config.js';

export const HERO_STYLES=['auto','blender','flux','photo'];
export const BLENDER_SCENES=['devices','objects','abstract'];
const SCRIPT=path.join(ROOT,'farmhouse','blender','hero.py');

const DEVICE=/\b(hardware|devices?|laptops?|desktops?|computers? sales|printers?|copiers?|phones? systems?|voip phones?|handsets?|point of sale|pos systems?|cameras?|surveillance|cctv|access control|audio ?visual|a\/v|displays?|projectors?|servers? sales|networking equipment|routers?|firewall appliances?)\b/i;
const OBJECT=/\b(products?|manufactur\w*|retail|store|shop|e-?commerce|merchandise|packaging|goods|supplies|equipment sales|distribut\w*|wholesale)\b/i;
const BRAND=/\b(brand\w*|logo|creative agency|design agency|graphic design|marketing agency|advertising)\b/i;

const words=list=>(list||[]).map(x=>typeof x==='string'?x:[x?.name,x?.summary].filter(Boolean).join(' ')).filter(Boolean);
const hits=(re,items)=>items.filter(t=>re.test(t)).length;

// Picks the hero kind from what the business actually sells. Products, devices and brand-led businesses get Blender;
// service businesses about people and places keep the photo brief. Returns {kind, scene?, reason}.
export function heroChoice({plan={},profile={},style,scene:wanted,photo=null,blender=true}={}){
  const manual=HERO_STYLES.includes(style)&&style!=='auto'?style:null;
  if(manual==='photo'&&photo)return {kind:'photo',reason:'Set by hand: use the partner\'s own photo'};
  if(manual==='flux')return {kind:'flux',reason:'Set by hand: Runware photo'};
  // Industries are who they serve, not what they sell, so they never count: an IT firm for retailers is not a retailer.
  const services=words(plan.services);
  const all=[...services,String(profile.summary||profile.description||''),String(plan.partnerName||'')];
  const device=hits(DEVICE,services),object=hits(OBJECT,all),brand=hits(BRAND,services);
  const share=services.length?device/services.length:0;
  const scene=BLENDER_SCENES.includes(wanted)?wanted:brand>=2?'abstract':object>=2&&object>device?'objects':'devices';
  if(manual==='blender')return blender?{kind:'blender',scene,reason:'Set by hand: Blender render'}:{kind:'flux',reason:'Blender was asked for but is not installed here, so the Runware photo is used'};
  if(photo)return {kind:'photo',reason:'The partner has a good photo of their own on their site'};
  if(blender&&(share>=.34&&device>=2))return {kind:'blender',scene:'devices',reason:`Hardware and devices lead their services (${device} of ${services.length}), so a 3D studio render fits`};
  if(blender&&object>=2)return {kind:'blender',scene:'objects',reason:'They sell products or goods, so a 3D product-style render fits'};
  if(blender&&brand>=2)return {kind:'blender',scene:'abstract',reason:'Brand and creative work leads their services, so an abstract 3D brand scene fits'};
  return {kind:'flux',reason:'A service business about people and places, so a realistic Runware scene fits best'};
}

let found;
export function blenderBinary(env=process.env){
  if(found!==undefined)return found;
  if(env.BLENDER_ENABLED==='false')return (found=null);
  const bin=env.BLENDER_PATH||'blender';
  try{const r=spawnSync(bin,['--version'],{timeout:20000,encoding:'utf8'});found=r.status===0&&/Blender \d/.test(r.stdout||'')?bin:null;}catch{found=null;}
  return found;
}
export function resetBlenderCheck(){found=undefined;}

const run=(cmd,args,timeout)=>new Promise((resolve,reject)=>{
  const child=spawn(cmd,args,{stdio:['ignore','pipe','pipe']});let out='';
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error(`${path.basename(cmd)} timed out after ${Math.round(timeout/1000)}s`));},timeout);
  child.stdout.on('data',d=>{out=(out+d).slice(-4000);});child.stderr.on('data',d=>{out=(out+d).slice(-4000);});
  child.on('error',e=>{clearTimeout(timer);reject(e);});
  child.on('close',code=>{clearTimeout(timer);code===0?resolve(out):reject(new Error(`${path.basename(cmd)} exited ${code}: ${out.split('\n').filter(l=>/error|traceback/i.test(l)).slice(-2).join(' ').slice(0,300)}`));});
});

// Renders the Blender hero to <outDir>/<slot.file> as WebP. Blender writes a PNG; cwebp makes the WebP the build gates expect.
export async function renderBlenderHero({slot,theme,scene='devices',seedKey='',outDir,bin=blenderBinary(),timeoutMs=Number(process.env.BLENDER_TIMEOUT_MS||300000),samples=Number(process.env.BLENDER_SAMPLES||128),runner=run}){
  if(!bin)throw new Error('BLENDER_UNAVAILABLE: Blender is not installed on this server');
  fs.mkdirSync(outDir,{recursive:true});
  const png=path.join(outDir,'hero-blender.png'),cfgFile=path.join(outDir,'hero-blender.json');
  const seed=parseInt(crypto.createHash('sha256').update(String(seedKey)).digest('hex').slice(0,6),16);
  fs.writeFileSync(cfgFile,JSON.stringify({scene:BLENDER_SCENES.includes(scene)?scene:'devices',primary:theme.primary,second:theme.second,dark:theme.tokens['alt-bg'],width:slot.width,height:slot.height,samples:Math.min(256,Math.max(16,samples||128)),seed,out:png}));
  await runner(bin,['-b','--factory-startup','--python',SCRIPT,'--',cfgFile],timeoutMs);
  if(!fs.existsSync(png))throw new Error('Blender finished without writing the hero');
  await runner(process.env.CWEBP_PATH||'cwebp',['-quiet','-q','82','-m','6',png,'-o',path.join(outDir,slot.file)],60000);
  fs.rmSync(png,{force:true});
  const label={devices:'technology devices',objects:'product objects on studio plinths',abstract:'an abstract brand sculpture'}[scene]||'a studio scene';
  return {file:slot.file,alt:`Illustrative 3D render: ${label} in the brand colors`,width:slot.width,height:slot.height};
}

// The partner's own best landscape photo from their site, at least 1200 pixels wide. Logos and vendor boards are skipped.
export async function findPartnerPhoto(research,fetcher,imageSize){
  const candidates=(research?.images||[]).filter(i=>!i.role&&/\.(jpe?g|png|webp)(\?|$)/i.test(i.url)&&!/logo|icon|badge|partner|vendor|award|sprite/i.test(i.url+' '+(i.alt||''))).slice(0,6);
  for(const c of candidates){
    try{
      const r=await fetcher(c.url,{accept:'image/jpeg,image/png,image/webp',maxBytes:4000000});
      const ext=/png/i.test(r.type)?'png':/jpe?g/i.test(r.type)?'jpg':/webp/i.test(r.type)?'webp':null;if(!ext)continue;
      const size=ext==='webp'?webpSize(r.bytes):imageSize(r.bytes,ext);
      if(size&&size.width>=1200&&size.width/size.height>=1.3&&size.width/size.height<=2.6&&r.bytes.length>=60000)return {url:c.url,alt:c.alt||'',bytes:r.bytes,ext,...size};
    }catch{}
  }
  return null;
}
export function webpSize(b){
  try{
    if(b.subarray(0,4).toString('latin1')!=='RIFF'||b.subarray(8,12).toString('latin1')!=='WEBP')return null;
    const kind=b.subarray(12,16).toString('latin1');
    if(kind==='VP8X')return {width:1+b.readUIntLE(24,3),height:1+b.readUIntLE(27,3)};
    if(kind==='VP8 ')return {width:b.readUInt16LE(26)&0x3fff,height:b.readUInt16LE(28)&0x3fff};
    if(kind==='VP8L'){const v=b.readUInt32LE(21);return {width:(v&0x3fff)+1,height:((v>>14)&0x3fff)+1};}
  }catch{}
  return null;
}
export async function savePartnerPhoto(photo,slot,outDir,runner=run){
  fs.mkdirSync(outDir,{recursive:true});
  const src=path.join(outDir,'hero-partner.'+photo.ext);fs.writeFileSync(src,photo.bytes);
  await runner(process.env.CWEBP_PATH||'cwebp',['-quiet','-q','82','-m','6','-resize',String(slot.width),'0',src,'-o',path.join(outDir,slot.file)],60000);
  fs.rmSync(src,{force:true});
  const height=Math.round(photo.height*slot.width/photo.width);
  return {file:slot.file,alt:String(photo.alt||'').trim().slice(0,110)||'Photo from the partner\'s own website',width:slot.width,height};
}
