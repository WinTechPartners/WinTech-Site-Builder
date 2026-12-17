// Site frameworks. Every framework uses the same Farmhouse pages, modules, content pipeline and build.py
// gates; it changes the look: fonts, which surfaces are dark, corner shapes, type scale and component styling.
// Tokens still come from the partner's own brand color and are pushed to 4.6:1 in code, so the contrast
// gates pass without a model picking shades. Each framework is an original direction informed by a design
// family documented in VoltAgent/awesome-design-md (MIT); none copies a brand's colors, fonts or layout.
import {hexToHsl,hslToHex,reach,hexToRgb} from './farmhouse-theme.js';
const hexRgb=hex=>hexToRgb(hex).join(',');

const face=(family,file,style='normal')=>[family,file,style];
// SVG text in the advantage wheel names a font in its attributes; CSS wins over presentation attributes.
const wheelFont='.wheel text{font-family:var(--f-display)} #wheelBig{font-weight:var(--display-weight);fill:var(--accent)} #wheelCap{fill:var(--muted)} .wheel circle{stroke:var(--line)} #arc{stroke:var(--accent)} #orbit circle{fill:var(--text);stroke:none}';

export const FRAMEWORKS={
  farmhouse:{
    id:'farmhouse',label:'Farmhouse',
    about:'The original. Dark hero and bands, Fraunces display serif, pill buttons, rounded cards.',
    bestFor:'Friendly local MSPs, and any partner when unsure.',
    fonts:{display:'Fraunces,Georgia,serif',body:'Inter,system-ui,sans-serif',weight:800,tracking:'-.01em',faces:[face('Fraunces','fraunces.woff2'),face('Fraunces','fraunces-italic.woff2','italic'),face('Inter','inter.woff2')]},
    shape:{btn:'999px',card:'20px',chip:'999px'},
    tokens:t=>t,css:()=>''
  },
  ledger:{
    id:'ledger',label:'Ledger',
    about:'Light and engineered. White and pale-gray surfaces only, square corners, hairline rules, light-weight IBM Plex Sans display, one accent color.',
    bestFor:'Compliance, government, finance and healthcare focused partners; larger or more corporate MSPs.',
    fonts:{display:'"IBM Plex Sans",system-ui,sans-serif',body:'"IBM Plex Sans",system-ui,sans-serif',weight:300,tracking:'-.015em',faces:[face('IBM Plex Sans','plex-sans.woff2'),face('IBM Plex Mono','plex-mono.woff2')],static:{'plex-mono.woff2':400}},
    shape:{btn:'0px',card:'0px',chip:'0px'},
    // Every "alt" band becomes a cool light gray, so the page reads as one continuous light document.
    tokens:(t,{ph,ps,primary,second})=>{
      const sat=Math.min(ps,12),bg='#ffffff',surface=hslToHex(ph,Math.min(sat,8),97),line=hslToHex(ph,Math.min(sat,8),86);
      const text=hslToHex(ph,Math.min(sat,10),9),muted=reach(hslToHex(ph,Math.min(sat,8),36),[bg,surface],6);
      const altBg=hslToHex(ph,Math.min(sat,10),95.5),altSurface='#ffffff',altLine=hslToHex(ph,Math.min(sat,8),84);
      const btn=reach(primary,['#ffffff'],5.5,'darker'),link=reach(primary,[bg,surface,altBg],5.5,'darker');
      const accent=reach(primary,[bg,surface,altBg,altSurface],5,'darker');
      return {...t,bg,surface,line,text,muted,accent,link,btn,ring:btn,
        'alt-bg':altBg,'alt-surface':altSurface,'alt-line':altLine,'alt-text':text,'alt-muted':reach(muted,[altBg,altSurface],6),'alt-accent':accent,'alt-link':link,'alt-btn':btn,'alt-btn-ink':'#ffffff','alt-ring':btn,
        'card-bg':'#ffffff','card-line':line,
        'map-land':hslToHex(ph,6,88),'map-edge':'#ffffff','map-served':reach(primary,['#ffffff'],3,'darker'),'map-served-edge':'#ffffff'};
    },
    glow:t=>t['alt-bg'],footer:t=>t['alt-bg'],
    css:t=>`
/* LEDGER framework */
${wheelFont}
body{letter-spacing:.01em}
h1,h2{font-weight:300}
h3{font-weight:500;letter-spacing:0}
h2{font-size:clamp(32px,4vw,48px)}
.hero h1{font-size:clamp(42px,5.6vw,72px);font-weight:300;line-height:1.05}
.hero h1 .grow{font-style:normal;font-weight:500;color:var(--accent)}
.hero{background:var(--bg)!important;border-bottom:1px solid var(--line)}
.hero::after{background:linear-gradient(90deg,var(--bg) 0%,rgba(255,255,255,.92) 48%,rgba(255,255,255,.35) 100%)!important}
@media (max-width:760px){.hero::after{background:rgba(255,255,255,.9)!important}}
.hero-split::after,.hero-center::after{display:none}
.eyebrow{font:500 13px/1.4 "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.06em;color:var(--accent)}
.eyebrow::before{content:"";display:inline-block;width:18px;height:1px;background:currentColor;vertical-align:middle;margin-right:10px}
.btn{font-weight:500;padding:16px 22px;border-width:1px;justify-content:space-between;min-width:180px}
.btn-primary:hover{transform:none;filter:brightness(1.12)}
.btn-ghost{border-color:var(--text)}
.pill{background:transparent;border:0;border-left:2px solid var(--accent);border-radius:0;padding:4px 0 4px 12px;font:500 14px "IBM Plex Mono",ui-monospace,monospace}
.pill b{background:transparent;color:var(--accent);padding:0 6px 0 0;border-radius:0}
.rotator,.rotator::after{color:var(--accent)}
.rotator::after{background:var(--accent);width:2px}
.nav.scrolled{background:rgba(255,255,255,.96)}
.logo-real{background:transparent;padding:0;border-radius:0}
.logo-mark{border-radius:0}
.card,.svc,.quote,.qa,.adv-item,.adv-card,.step,.teasers a,.form,.result,.panel,.hq,details{border-radius:0!important;box-shadow:none!important}
.svc,.teasers a,.qa,.quote,.adv-card{border:1px solid var(--line)}
.svc:hover,.teasers a:hover{transform:none;border-color:var(--accent);background:var(--surface)}
.svc .verb,.adv-item h3 span,.adv-card h3 span{font-family:"IBM Plex Mono",ui-monospace,monospace;font-weight:400;letter-spacing:.04em}
.proof-grid strong,.adv-big,.money,.adv-stat strong{font-weight:300;font-family:var(--f-display)}
.step::before{border-radius:0!important;font-family:"IBM Plex Mono",ui-monospace,monospace;font-weight:400}
.svc-img,.teaser-img,.start-img,.side-img,.detail-img,.art-img,.adv-img,.hero-pic,.hero-photo,.hero-wide{border-radius:0!important}
.form input,.form textarea{border-radius:0;border:0;border-bottom:1px solid var(--text);background:var(--surface)}
input[type=range]{border-radius:0}
footer{background:var(--alt-bg)!important}
footer .fh{font-family:"IBM Plex Mono",ui-monospace,monospace;font-weight:400;letter-spacing:.06em}
`
  },
  almanac:{
    id:'almanac',label:'Almanac',
    about:'Warm and editorial. Cream paper throughout, Newsreader serif headlines at book weight, italic accents, quiet rules, one ink-dark band for the advantage section and footer.',
    bestFor:'Established, relationship-driven partners; family-owned and community-rooted firms; nonprofits and professional services.',
    fonts:{display:'Newsreader,Georgia,serif',body:'"DM Sans",system-ui,sans-serif',weight:420,tracking:'-.02em',faces:[face('Newsreader','newsreader.woff2'),face('Newsreader','newsreader-italic.woff2','italic'),face('DM Sans','dm-sans.woff2')]},
    shape:{btn:'8px',card:'12px',chip:'8px'},
    // Cream paper with warm ink. "alt" bands are a deeper paper, not a dark color; the ink-* set is the one dark band.
    tokens:(t,{ph,ps,primary,second})=>{
      const bg='#f8f5ee',surface='#fffdf8',line='#ddd5c3',text=hslToHex(ph,Math.min(ps,18),10);
      const altBg='#efe8d9',altSurface='#fbf8f1',altLine='#d6ccb6';
      const muted=reach('#5f5a50',[bg,surface,altBg,altSurface,'#ffffff'],6);
      const accent=reach(second,[bg,surface,altBg,altSurface],4.8,'darker'),btn=reach(primary,['#ffffff'],5.2,'darker'),link=reach(primary,[bg,surface,altBg,altSurface],5.2,'darker');
      const inkBg=hslToHex(ph,Math.min(ps,26),11),inkSurface=hslToHex(ph,Math.min(ps,24),15),[sh,ss]=hexToHsl(second);
      const inkAccent=reach(hslToHex(sh,Math.max(ss,40),72),[inkBg,inkSurface],7,'lighter');
      return {...t,bg,surface,line,text,muted,accent,link,btn,ring:btn,
        'alt-bg':altBg,'alt-surface':altSurface,'alt-line':altLine,'alt-text':text,'alt-muted':muted,'alt-accent':accent,'alt-link':link,'alt-btn':btn,'alt-btn-ink':'#ffffff','alt-ring':btn,
        'card-bg':'#fffdf8','card-text':text,'card-muted':reach(muted,['#fffdf8'],5.5),'card-line':line,
        'ink-bg':inkBg,'ink-surface':inkSurface,'ink-line':hslToHex(ph,Math.min(ps,18),26),'ink-text':'#f4efe4','ink-muted':reach('#cfc6b4',[inkBg,inkSurface],6.5),'ink-accent':inkAccent,'ink-btn-ink':reach(inkBg,[inkAccent],6,'darker'),
        'map-land':'#e6dfcf','map-edge':'#fffdf8','map-served':reach(primary,['#ffffff'],3,'darker'),'map-served-edge':'#fffdf8'};
    },
    glow:t=>t['alt-bg'],footer:t=>t['ink-bg'],
    css:t=>`
/* ALMANAC framework */
${wheelFont}
#advantage,footer{--bg:${t['ink-bg']};--surface:${t['ink-surface']};--line:${t['ink-line']};--text:${t['ink-text']};--muted:${t['ink-muted']};--accent:${t['ink-accent']};--link:${t['ink-accent']};--btn:${t['ink-accent']};--btn-ink:${t['ink-btn-ink']};--ring:${t['ink-accent']};background:var(--bg)!important;color:var(--text)}
body{font-size:17px}
h1,h2,h3{font-weight:420}
h3{font-weight:500;letter-spacing:-.01em}
.hero{background:var(--alt-bg)!important;border-bottom:1px solid var(--line)}
.hero::after{background:linear-gradient(90deg,var(--alt-bg) 0%,rgba(${hexRgb(t['alt-bg'])},.9) 50%,rgba(${hexRgb(t['alt-bg'])},.3) 100%)!important}
@media (max-width:760px){.hero::after{background:rgba(${hexRgb(t['alt-bg'])},.9)!important}}
.hero-split::after,.hero-center::after{display:none}
.hero h1{font-size:clamp(44px,6vw,80px);line-height:1.02;font-weight:380}
.hero h1 .grow{font-style:italic;color:var(--accent)}
.rotator,.rotator::after{color:var(--accent)}
.rotator::after{background:var(--accent);width:2px}
h2{font-size:clamp(34px,4.4vw,56px)}
h2{max-width:22ch}
.eyebrow{font:600 13px/1.4 var(--f-body);letter-spacing:.12em;color:var(--accent)}
section{border-top:1px solid var(--line)}
.btn{font-weight:600;padding:15px 22px}
.btn-primary:hover{transform:none;filter:brightness(1.1)}
.pill{background:transparent;border:0;padding:0;font:italic 400 20px var(--f-display);color:var(--muted)}
.pill b{background:transparent;color:var(--accent);padding:0 8px 0 0;font:600 13px var(--f-body);letter-spacing:.12em;text-transform:uppercase;font-style:normal}
.nav.scrolled{background:rgba(${hexRgb(t['alt-bg'])},.96)}
.logo-real{background:transparent;padding:0}
.svc,.qa,.quote,.adv-card,.teasers a{box-shadow:none}
.svc:hover,.teasers a:hover{transform:none}
.svc .verb{font-family:var(--f-display);font-style:italic;font-weight:400;letter-spacing:0;text-transform:none;font-size:18px}
.proof-grid strong,.adv-big,.money,.adv-stat strong{font-family:var(--f-display);font-weight:400}
.quote p{font-family:var(--f-display);font-size:21px;line-height:1.45}
.step::before{font-family:var(--f-display);font-weight:400;font-style:italic}
.svc-img,.teaser-img,.start-img,.side-img,.detail-img,.art-img,.adv-img,.hero-pic{border-radius:4px}
.form input,.form textarea{border-radius:6px}
`
  },
  nightshift:{
    id:'nightshift',label:'Nightshift',
    about:'Dark and precise. Near-black canvas throughout with a lifted surface ladder, Space Grotesk headlines, hairline borders, one bright accent on a capsule button.',
    bestFor:'Security, SOC and cyber-focused partners; cloud and engineering-heavy shops; younger brands.',
    fonts:{display:'"Space Grotesk",system-ui,sans-serif',body:'Manrope,system-ui,sans-serif',weight:600,tracking:'-.03em',faces:[face('Space Grotesk','space-grotesk.woff2'),face('Manrope','manrope.woff2')]},
    shape:{btn:'999px',card:'16px',chip:'999px'},
    // Everything is dark: bg is the deepest step, alt sections and cards lift one step each.
    tokens:(t,{ph,ps,primary,second})=>{
      const sat=Math.min(ps,22),bg=hslToHex(ph,sat,5),surface=hslToHex(ph,sat,8.5),line=hslToHex(ph,Math.min(sat,16),17);
      const altBg=hslToHex(ph,sat,7.5),altSurface=hslToHex(ph,sat,11),altLine=hslToHex(ph,Math.min(sat,16),20);
      const text=hslToHex(ph,Math.min(sat,10),95),muted=reach(hslToHex(ph,Math.min(sat,10),68),[bg,surface,altBg,altSurface],6.5,'lighter');
      const accent=reach(hslToHex(ph,Math.max(ps,55),62),[bg,surface,altBg,altSurface],7,'lighter');
      const btnInk=reach(bg,[accent],7,'darker');
      return {...t,bg,surface,line,text,muted,accent,link:accent,btn:accent,'btn-ink':btnInk,ring:accent,
        'alt-bg':altBg,'alt-surface':altSurface,'alt-line':altLine,'alt-text':text,'alt-muted':muted,'alt-accent':accent,'alt-link':accent,'alt-btn':accent,'alt-btn-ink':btnInk,'alt-ring':accent,
        'card-bg':altSurface,'card-text':text,'card-muted':reach(muted,[altSurface],6,'lighter'),'card-accent':accent,'card-link':accent,'card-line':altLine,
        'map-land':surface,'map-edge':line,'map-served':hslToHex(ph,Math.max(ps,40),20),'map-served-edge':accent};
    },
    glow:t=>t['alt-surface'],footer:t=>t.bg,
    css:t=>`
/* NIGHTSHIFT framework */
${wheelFont}
html{color-scheme:dark}
h1,h2{font-weight:600}
h3{font-weight:600;letter-spacing:-.015em}
.hero h1{font-size:clamp(44px,6.2vw,84px);line-height:1;letter-spacing:-.04em}
.hero h1 .grow{font-style:normal;color:var(--accent)}
.hero{border-bottom:1px solid var(--line)}
.eyebrow{font:600 13px/1.4 var(--f-display);letter-spacing:.08em;color:var(--accent)}
.lead{color:var(--muted)}
.btn{font-weight:700;padding:14px 24px}
.btn-primary{box-shadow:0 0 0 1px var(--btn),0 8px 30px -10px var(--btn)}
.btn-ghost{background:rgba(255,255,255,.04)}
.pill{background:var(--surface);border-color:var(--line);color:var(--muted)}
.pill b{background:var(--accent);color:var(--btn-ink)}
.rotator,.rotator::after{color:var(--accent)}
.rotator::after{background:var(--accent)}
.nav.scrolled{border-color:var(--line)}
.card,.svc,.quote,.qa,.adv-card,.teasers a,.form,.result,.hq{border:1px solid var(--line);box-shadow:none}
.svc:hover,.teasers a:hover{border-color:var(--accent)}
.svc .verb,.adv-item h3 span,.adv-card h3 span{font-family:var(--f-display);letter-spacing:.08em}
.proof-grid strong,.adv-big,.money,.adv-stat strong{font-family:var(--f-display);letter-spacing:-.03em}
.svc-img,.teaser-img,.start-img,.side-img,.detail-img,.art-img,.adv-img,.hero-pic{filter:saturate(.85) brightness(.92)}
.form input,.form textarea{background:var(--bg);border-color:var(--line);color:var(--text)}
#cookie-notice{background:var(--surface);color:var(--text);border:1px solid var(--line)}
`
  }
};
export const FRAMEWORK_IDS=Object.keys(FRAMEWORKS);
export const frameworkFor=id=>FRAMEWORKS[id]||FRAMEWORKS.farmhouse;
// Fonts each framework needs copied next to the site, beyond the template's own Fraunces and Inter.
export const fontFiles=id=>frameworkFor(id).fonts.faces.map(f=>f[1]).filter(f=>!/^(fraunces|inter)/.test(f));
