// Farmhouse theme: turns the partner's own brand colors into the full brand.css token set.
// Every text and surface pair is adjusted in code until it reaches 4.6:1, so the build.py
// contrast gates pass without asking a model to pick shades.
import {frameworkFor} from './farmhouse-frameworks.js';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function hexToRgb(hex){let h=String(hex).replace('#','');if(h.length===3)h=[...h].map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));}
export function rgbToHex(rgb){return '#'+rgb.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');}
export function luminance(hex){const c=hexToRgb(hex).map(v=>v/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];}
export function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function hexToHsl(hex){
  const [r,g,b]=hexToRgb(hex).map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
  if(!d)return [0,0,l*100];
  const s=d/(1-Math.abs(2*l-1));let h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  return [(h*60+360)%360,s*100,l*100];
}
export function hslToHex(h,s,l){
  s=clamp(s,0,100)/100;l=clamp(l,0,100)/100;const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return rgbToHex([r,g,b].map(v=>(v+m)*255));
}
// Move a color lighter or darker (keeping its hue) until it reaches the target ratio on every background.
export function reach(hex,backgrounds,target=4.6,direction='auto'){
  const bgs=[].concat(backgrounds),ok=c=>bgs.every(b=>contrast(c,b)>=target);
  if(ok(hex))return hex;
  const [h,s,l]=hexToHsl(hex),dark=direction==='auto'?luminance(bgs[0])>.4:direction==='darker';
  for(let step=1;step<=100;step++){const next=dark?l-step:l+step;if(next<0||next>100)break;const c=hslToHex(h,s,next);if(ok(c))return c;}
  return dark?'#111111':'#ffffff';
}
const rgbList=hex=>hexToRgb(hex).join(',');
const isBrand=hex=>{const [,s,l]=hexToHsl(hex);return s>=18&&l>=12&&l<=88;};

// colors: {primary, secondary, accent} as chosen from the partner's live CSS. Any may be missing.
export function buildTheme(colors={},framework='farmhouse'){
  const picks=[colors.primary,colors.secondary,colors.accent].filter(c=>/^#[0-9a-f]{6}$/i.test(c||'')).map(c=>c.toLowerCase());
  const brand=picks.filter(isBrand);
  const primary=brand[0]||picks[0]||'#1f4f8f';
  const [ph,ps]=hexToHsl(primary);
  // The second color must be a visibly different hue to act as the accent. Otherwise the accent is a lighter or darker primary.
  const second=brand.find(c=>{const d=Math.abs(hexToHsl(c)[0]-ph);return c!==primary&&Math.min(d,360-d)>=25;})||primary;
  const sat=Math.min(ps,55);
  const bg=hslToHex(ph,Math.min(sat,28),96.5),surface='#ffffff',line=hslToHex(ph,Math.min(sat,22),78);
  const text=hslToHex(ph,Math.min(sat,30),11),muted=reach(hslToHex(ph,Math.min(sat,14),32),[bg,surface],5.5);
  const altBg=hslToHex(ph,Math.min(sat,42),7),altSurface=hslToHex(ph,Math.min(sat,38),11),altLine=hslToHex(ph,Math.min(sat,30),23);
  const altText=hslToHex(ph,Math.min(sat,18),94),altMuted=reach(hslToHex(ph,Math.min(sat,14),76),[altBg,altSurface],6);
  const link=reach(primary,[bg,surface],5.2,'darker'),btn=reach(primary,['#ffffff'],5,'darker');
  const accent=reach(second,[bg,surface],4.8,'darker');
  const [sh,ss]=hexToHsl(second);
  const altAccent=reach(hslToHex(sh,Math.max(ss,45),66),[altBg,altSurface],7,'lighter');
  const altLink=reach(hslToHex(ph,Math.max(ps,40),70),[altBg,altSurface],7,'lighter');
  const altBtnInk=reach(altBg,[altAccent],6,'darker');
  const cardAccent=reach(btn,['#ffffff'],4.8,'darker');
  const t={
    bg,surface,line,text,muted,accent,link,btn,'btn-ink':'#ffffff',ring:btn,
    'alt-bg':altBg,'alt-surface':altSurface,'alt-line':altLine,'alt-text':altText,'alt-muted':altMuted,'alt-accent':altAccent,'alt-link':altLink,'alt-btn':altAccent,'alt-btn-ink':altBtnInk,'alt-ring':altAccent,
    'card-bg':'#ffffff','card-text':text,'card-muted':reach(muted,['#ffffff'],5.5),'card-accent':cardAccent,'card-link':reach(link,['#ffffff'],5.2,'darker'),'card-line':hslToHex(ph,Math.min(sat,20),87),
    'yes-bg':'#7ddc97','yes-ink':'#0c2414','no-bg':'#ff9b8a','no-ink':'#2a0d07',ok:'#1f7a3e',warn:'#8a5a00',bad:'#9b2c22',
    'map-land':hslToHex(ph,Math.min(sat,34),13),'map-edge':altLine,'map-served':hslToHex(ph,Math.min(sat,40),20),'map-served-edge':hslToHex(ph,Math.min(sat,36),42)
  };
  const fw=frameworkFor(framework),ft=fw.tokens(t,{ph,ps,primary,second});
  return {framework:fw.id,tokens:ft,primary,second,rgb:{altBg:rgbList(ft['alt-bg']),altLink:rgbList(ft['alt-link']),altAccent:rgbList(ft['alt-accent'])},glow:fw.glow?fw.glow(ft):hslToHex(ph,Math.min(sat,40),17),footer:fw.footer?fw.footer(ft):hslToHex(ph,Math.min(sat,42),4.5)};
}

export const FONT_PAIRS=[
  {name:'fraunces-inter',display:'Fraunces,Georgia,serif',body:'Inter,system-ui,sans-serif',weight:800,tracking:'-.01em',faces:[['Fraunces','fraunces.woff2','normal'],['Fraunces','fraunces-italic.woff2','italic'],['Inter','inter.woff2','normal']]}
];

export function brandCss(theme,partnerName,fonts){
  const fw=frameworkFor(theme.framework);fonts||=fw.fonts;
  const t=theme.tokens,v=(...keys)=>keys.map(k=>`--${k}:${t[k]};`).join(' ');
  const faces=fonts.faces.map(([family,file,style])=>`@font-face{font-family:${family};src:url({{P}}fonts/${file}) format("woff2");font-weight:${fonts.static?.[file]||'100 900'};font-style:${style};font-display:swap}`).join('\n');
  const a=theme.rgb.altBg;
  return `/* brand.css: ${String(partnerName).replace(/[*\/]/g,' ')}. Framework: ${fw.label}. Tokens are generated from the partner's own brand colors and checked for 4.5:1 contrast. */
${faces}

:root{
  --f-display:${fonts.display};
  --f-body:${fonts.body};
  --display-weight:${fonts.weight};
  --display-tracking:${fonts.tracking};
  --body-size:16px;

  --r-btn:${fw.shape.btn}; --r-card:${fw.shape.card}; --r-chip:${fw.shape.chip};
  --nav-h:76px; --max:1180px;

  ${v('bg','surface','line')}
  ${v('text','muted','accent','link')}
  ${v('btn','btn-ink','ring')}
  --nav-bg:rgba(${a},.94);

  ${v('alt-bg','alt-surface','alt-line')}
  ${v('alt-text','alt-muted','alt-accent','alt-link')}
  ${v('alt-btn','alt-btn-ink','alt-ring')}

  ${v('card-bg','card-text','card-muted')}
  ${v('card-accent','card-link','card-line')}

  ${v('yes-bg','yes-ink','no-bg','no-ink')}
  ${v('ok','warn','bad')}

  ${v('map-land','map-edge','map-served','map-served-edge')}

  --art-scrim:linear-gradient(180deg,rgba(${a},.25) 0%,rgba(${a},.7) 40%,${t['alt-bg']} 78%);
  --check-icon:url({{P}}img/check.svg);
}

/* HERO */
.hero{background:radial-gradient(1200px 600px at 75% 30%,${theme.glow} 0%,transparent 60%),${t['alt-bg']}}
.hero-bg{object-position:center 60%}
.hero::after{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(${a},.9) 0%,rgba(${a},.74) 50%,rgba(${a},.45) 100%)}
@media (max-width:760px){.hero::after{background:rgba(${a},.8)}}
.hero canvas{z-index:2}
.hero .wrap{pointer-events:none}
.hero .wrap a,.hero .wrap button{pointer-events:auto}
.hero h1 .grow{color:var(--accent);font-style:italic}
.rotator{display:block;min-height:1.08em;color:var(--alt-link)}
.rotator::after{content:"";display:inline-block;width:4px;height:.85em;background:var(--alt-link);margin-left:6px;vertical-align:-.08em;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.pill{display:inline-flex;align-items:center;gap:10px;padding:8px 16px 8px 8px;border-radius:999px;background:rgba(${a},.8);border:1px solid ${t['alt-line']};font-size:14px;font-weight:600;color:var(--text)}
.pill b{background:${t['alt-link']};color:${t['alt-bg']};border-radius:999px;padding:3px 10px;font-size:13px}
.hint{position:absolute;right:24px;bottom:24px;z-index:3;font-size:13px;font-weight:600;color:var(--muted);background:${t['alt-bg']};border:1px solid var(--line);padding:8px 14px;border-radius:999px}
@media (max-width:700px){.hint{display:none}}
.stars{color:var(--accent)}
footer{background:${theme.footer}}
.logo-mark{flex:none;border-radius:10px}
.logo-real{flex:none;height:44px;width:auto;max-width:230px;object-fit:contain;background:#ffffff;border-radius:10px;padding:5px 10px}

/* Service verbs and section photos */
.svc .verb{display:block;font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
.start-img{width:100%;height:auto;aspect-ratio:1344/768;max-height:420px;object-fit:cover;border-radius:28px;margin-top:40px;border:1px solid var(--line)}
.side-img{width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:24px;margin-top:28px;border:1px solid var(--line)}

/* Advantage ring */
.adv{display:grid;grid-template-columns:1fr 1fr;gap:60px;align-items:center}
.wheel{max-width:480px;width:100%;margin-inline:auto}
.wheel svg{width:100%;height:auto}
.adv-list{display:grid;gap:14px;margin-top:30px}
.adv-item{padding:24px;border-radius:var(--r-card);border:1px solid var(--line);background:var(--surface);cursor:pointer;transition:border-color .3s;text-align:left;color:var(--text);font:inherit;width:100%}
.adv-item h3{font-size:24px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.adv-item h3 span{font:700 13px var(--f-body);letter-spacing:.12em;color:var(--accent);text-transform:uppercase}
.adv-item p{color:var(--muted);max-height:0;overflow:hidden;transition:max-height .4s,margin .4s}
.adv-item.on{border-color:var(--accent)}
.adv-item.on p{max-height:260px;margin-top:10px}
@media (max-width:860px){.adv{grid-template-columns:1fr}}
.area-only{max-width:760px}
.also{margin-top:28px;font-size:16px;color:var(--muted)}
.also a{color:var(--link);font-weight:600}
${fw.css(t)}`;
}
