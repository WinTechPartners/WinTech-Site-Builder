import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT,DATA,MODELS,HOST,PORT,PREVIEW_PORT,PREVIEW_ORIGIN } from './config.js';
import { Store } from './store.js';
import { Router } from './openrouter.js';
import { Worker,shuffledModels } from './worker.js';
import { normalizeTarget } from './network.js';
import { securityHeaders,closeBrowser } from './checks.js';
import {verifySavedDraft} from './free-verifier.js';
import {upgradeImages} from './image-upgrade.js';
import {validateProfile} from './generate.js';
import {draftFingerprint} from './public-site.js';
import {importMigration} from './migration.js';
import {verifyFontAssets} from './font-assets.js';
import {stagePublicCatalog,PREVIEW_CONTROLS,publicOrigin,PublicPublisher} from './public-site.js';
import {pictureNext,galleryFeed,galleryPicture} from './offer-gallery.js';
import {heroExists,heroGallery,heroThumb} from './farmhouse-scene.js';
import {FarmhouseBuilder,loadQueue,builderModels,WORK} from './farmhouse.js';
import {answersText} from './offer-answers.js';
import {publishSite,registry} from './site-publish.js';
import {studio,isStudioPath} from './studio/app.js';
import {cleanFeatures,siteForOrigin,recordChannelLead,notifyChannelLeads} from './channel.js';
import {requestSite,promoteWaiting,deliverPending,publicStatus,visitorHash,recordLead,notifyLeads,viewInfo,leads,pricing,rebuildWithAnswers,redesign} from './offer.js';

const MIME={'.woff2':'font/woff2','.json':'application/json; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8'};
// Origins outside the builder that may call /offer/request and /offer/status. Comma-separated; set OFFER_PARTNER_ORIGINS to change.
const PARTNER_ORIGINS=String(process.env.OFFER_PARTNER_ORIGINS??'https://channelevolved.com,https://www.channelevolved.com').split(',').map(o=>o.trim().replace(/\/+$/,'')).filter(Boolean);
function partnerOrigin(req){const o=String(req.headers.origin||'');return PARTNER_ORIGINS.includes(o)?o:'';}
function send(res,status,body,type='application/json; charset=utf-8'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(typeof body==='object'&&!Buffer.isBuffer(body)?JSON.stringify(body):body);}
async function readBody(req,max=20000){let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>max)throw new Error('Request too large');}return JSON.parse(body||'{}');}
export function createServers(options={}){
  verifyFontAssets();
  const store=options.store||new Store();store.recover();
  const localTokenFile=path.join(DATA,'management.token');
  let localAdminToken=process.env.ADMIN_TOKEN;
  if(!localAdminToken){
    if(fs.existsSync(localTokenFile))localAdminToken=fs.readFileSync(localTokenFile,'utf8').trim();
    else{localAdminToken=crypto.randomBytes(32).toString('hex');fs.writeFileSync(localTokenFile,localAdminToken,{mode:0o600});}
    if(!/^[a-f0-9]{64}$/.test(localAdminToken))throw new Error('Local management token file is invalid');
  }
  if(HOST!=='127.0.0.1'&&!process.env.ADMIN_TOKEN)throw new Error('ADMIN_TOKEN must be configured before exposing the management server');
  let sessionKey=process.env.OPENROUTER_API_KEY||'';
  const readKey=()=>{
    if(sessionKey)return sessionKey;
    const envPath=path.join(ROOT,'.env');
    if(!fs.existsSync(envPath))return '';
    const match=fs.readFileSync(envPath,'utf8').match(/^OPENROUTER_API_KEY\s*=\s*([^\r\n]*)/m);
    return (match?.[1]||'').trim().replace(/^["']|["']$/g,'').trim();
  };
  const router=options.router||new Router(store,readKey);
  const worker=options.worker||new Worker(store,router);
  const publisher=options.publisher||new PublicPublisher(store);
  const farmhouse=options.farmhouse||new FarmhouseBuilder(store,router);
  let migrationActive=false;
  function permittedHost(req){const host=String(req.headers.host||'').split(':')[0];return ['localhost','127.0.0.1','[::1]'].includes(host)||HOST!=='127.0.0.1';}
  const admin=http.createServer(async(req,res)=>{
    try{
      if(!permittedHost(req))return send(res,403,{error:'Host not permitted'});
      const u=new URL(req.url,'http://localhost');
      // The redesign studio (folded in from the old Website Builder) answers everything under /studio.
      if(isStudioPath(u.pathname))return studio(req,res);
      if(u.pathname==='/ws'||u.pathname.startsWith('/ws/')||u.pathname.startsWith('/p/')||u.pathname.startsWith('/fh/')||u.pathname.startsWith('/fonts/')||u.pathname==='/preview-controls.js')return preview.emit('request',req,res);
      if(u.pathname==='/api/health')return send(res,200,{ok:true,paidCallsEnabled:process.env.MODEL_CALLS_ENABLED!=='false',workerEnabled:process.env.WORKER_ENABLED!=='false',scannerPassMark:80,keyConfigured:!!router.getKey(),budgetCap:0.5,previewOrigin:PREVIEW_ORIGIN,publicPreview:/^https:\/\//.test(PREVIEW_ORIGIN),models:MODELS,publicSiteOrigin:publicOrigin(),publicPublishing:process.env.PUBLIC_PUBLISH_ENABLED==='true'});
      // Channel Services: a live site's contact form posts here from the customer's own domain (step 2 of the channel plan).
      // Only a published site with leads switched on is answered; any other Origin gets no CORS headers and a 403.
      if(u.pathname==='/channel/v1/lead'){
        const site=siteForOrigin(store,req.headers.origin);
        if(!site)return send(res,403,{error:'Not available for this site'});
        res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin');
        if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'});return res.end();}
        if(req.method!=='POST')return send(res,405,{error:'POST only'});
        const body=await readBody(req,8000);
        if(body.fax)return send(res,202,{ok:true});
        const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
        try{recordChannelLead(store,site,body,visitorHash(ip,localAdminToken));}catch(error){return send(res,400,{error:error.message});}
        notifyChannelLeads(store,options.mail||fetch).catch(()=>{});return send(res,202,{ok:true});
      }
      // Public offer page. No management token: it can only queue one limited build per request and never returns a preview link.
      const offerHost=String(req.headers.host||'').split(':')[0].toLowerCase()===String(process.env.OFFER_HOST||'sitebuilder.channelevolved.com').toLowerCase();
      // The main Channel Evolved site (channelevolved.com/100) may queue a build and read its status from its own page.
      // Only these two endpoints are opened to it; every other offer endpoint stays same-origin.
      const partner=partnerOrigin(req);
      if(partner&&(u.pathname==='/offer/request'||u.pathname==='/offer/status')){
        res.setHeader('Access-Control-Allow-Origin',partner);res.setHeader('Vary','Origin');
        if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'});return res.end();}
      }
      if(req.method==='POST'&&u.pathname==='/offer/request'){
        if(req.headers.origin&&!partner&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(res,403,{error:'Cross-origin request blocked'});
        const body=await readBody(req,12000);
        if(body.fax)return send(res,202,{status:'building',id:null});
        const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
        let result;
        try{result=requestSite(farmhouse,store,{email:body.email,domain:body.domain,answers:body.answers,visitor:visitorHash(ip,localAdminToken)});}
        catch(error){console.log(`[offer] request for ${String(body.domain||'').slice(0,80)} refused: ${error.message}`);throw error;}
        console.log(`[offer] request for ${String(body.domain||'').slice(0,80)}: ${result.status}`);
        farmhouse.tick();return send(res,202,result);
      }
      if(req.method==='POST'&&u.pathname==='/offer/contact'){
        if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(res,403,{error:'Cross-origin request blocked'});
        const body=await readBody(req,8000);
        if(body.fax||body.kind==='opened'||body.kind==='answers')return send(res,202,{ok:true});
        const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
        recordLead(store,{...body,visitor:visitorHash(ip,localAdminToken)});
        notifyLeads(store,options.mail||fetch).catch(()=>{});return send(res,202,{ok:true});
      }
      if(req.method==='POST'&&u.pathname==='/offer/redesign'){
        if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(res,403,{error:'Cross-origin request blocked'});
        const body=await readBody(req,2000);
        try{redesign(store,body.token);}catch(error){return send(res,400,{error:error.message});}
        farmhouse.tick();return send(res,202,{ok:true});
      }
      if(req.method==='POST'&&u.pathname==='/offer/answers'){
        if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(res,403,{error:'Cross-origin request blocked'});
        const body=await readBody(req,12000);let job;
        try{job=rebuildWithAnswers(store,body.token,body.answers);}catch(error){return send(res,400,{error:error.message});}
        // The copy and its notes are written again; research, plan and photos are kept.
        for(const name of ['copy-v2.json','notes-v2.json'])fs.rmSync(path.join(WORK,job.slug,name),{force:true});
        try{recordLead(store,{kind:'answers',token:job.token,message:answersText(job)});notifyLeads(store,options.mail||fetch).catch(()=>{});}catch{}
        farmhouse.tick();return send(res,202,{status:'rebuilding'});
      }
      // Visitor previews in the public examples: pictures only, read by channelevolved.com/100.
      if(req.method==='GET'&&u.pathname==='/offer/gallery.json')return send(res,200,galleryFeed(store));
      const shot=req.method==='GET'&&u.pathname.match(/^\/offer\/gallery\/([a-f0-9]{10})\/(today|[123])\.jpg$/);
      if(shot){const data=galleryPicture(store,shot[1],shot[2]);if(!data)return send(res,404,'Not found','text/plain');res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'});return res.end(data);}
      if(req.method==='GET'&&u.pathname==='/offer/pricing')return send(res,200,{...pricing(),special:String(process.env.OFFER_SPECIAL||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,300)});
      if(req.method==='GET'&&u.pathname==='/offer/view'){const info=viewInfo(store,u.searchParams.get('token'));return info?send(res,200,info):send(res,404,{error:'Preview not found'});}
      if(req.method==='GET'&&/^\/v\/[a-f0-9]{48}$/.test(u.pathname))return store.fhList().some(j=>j.token===u.pathname.slice(3)&&j.preview)?send(res,200,fs.readFileSync(path.join(ROOT,'public/view.html')),MIME['.html']):send(res,404,'Preview not found','text/plain');
      if(req.method==='GET'&&u.pathname==='/wt-symbol.png')return send(res,200,fs.readFileSync(path.join(ROOT,'public/wt-symbol.png')),'image/png');
      if(req.method==='GET'&&u.pathname==='/offer/status'){const id=u.searchParams.get('id')||'';return send(res,200,{status:/^[a-f0-9-]{36}$/.test(id)?publicStatus(store.fhGet(id)):'unknown'});}
      if(req.method==='GET'&&(u.pathname==='/start'||(offerHost&&u.pathname==='/')))return send(res,200,fs.readFileSync(path.join(ROOT,'public/offer.html')),MIME['.html']);
      // A read-only token for the live-site registry, so the scanner and change desk never hold the admin token.
      if(req.method==='GET'&&u.pathname==='/api/sites/registry'&&process.env.REGISTRY_TOKEN&&process.env.REGISTRY_TOKEN.length>=24){
        const got=Buffer.from(String(req.headers.authorization||'').replace(/^Bearer\s+/i,'')),want=Buffer.from(process.env.REGISTRY_TOKEN);
        if(got.length===want.length&&crypto.timingSafeEqual(got,want))return send(res,200,registry(store));
      }
      // The admin hub at wintechpartners.com/admin holds HUB_KEY on its own server. It can list sites and start one build, nothing else.
      if(u.pathname.startsWith('/api/hub/')){
        // HUB_KEY is the admin hub's; DEMO_BUILD_KEY is the demo generator's own, so either can be rotated alone.
        const given=String(req.headers['x-hub-key']||'');
        const hash=v=>crypto.createHash('sha256').update(v).digest();
        const allowed=[process.env.HUB_KEY,process.env.DEMO_BUILD_KEY].map(k=>String(k||'')).filter(k=>k.length>=32);
        if(!allowed.some(k=>crypto.timingSafeEqual(hash(given),hash(k))))return send(res,401,{error:'Hub access required'});
        if(req.method==='GET'&&u.pathname==='/api/hub/sites'){
          const live=new Map(registry(store).map(r=>[r.domain,r]));
          const jobs=store.fhList().map(j=>({id:j.id,name:j.name,domain:j.domain,state:j.state,created:j.created,updated:j.updated,preview:j.preview?`/v/${j.token}`:null,qa:j.qa?{passed:j.qa.passed,blocks:(j.qa.issues||[]).filter(i=>i.severity==='block').map(i=>String(i.text).slice(0,200)).slice(0,6)}:null,live:j.site?.liveAt&&j.site?.domain?j.site.domain:null,cost:Number((store.budget(j.id).accounted||0).toFixed(4)),recent:(j.events||[]).slice(-4).map(e=>`${e.phase}${e.detail?': '+String(e.detail).slice(0,160):''}`),photoNotes:(j.events||[]).filter(e=>/^Photo/.test(e.phase||'')&&e.detail).slice(-6).map(e=>`${e.phase}: ${String(e.detail).slice(0,200)}`),error:j.error?String(j.error).slice(0,200):null}));
          return send(res,200,{jobs,registry:[...live.values()]});
        }
        if(req.method==='POST'&&u.pathname==='/api/hub/build'){
          const body=await readBody(req);let host;
          try{host=new URL(normalizeTarget(String(body.url||'').trim().slice(0,200))).hostname.replace(/^www\./,'').toLowerCase();}catch{host='';}
          if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))return send(res,400,{error:'Enter a website address, for example example.com.'});
          if(store.fhList().some(j=>j.domain===host))return send(res,409,{error:`${host} already has a build. Find it in the list.`});
          const [job]=farmhouse.enqueue([{domain:host,name:String(body.name||host).slice(0,120),hub:true}]);
          if(!job)return send(res,400,{error:'That website could not be queued.'});
          farmhouse.tick();return send(res,202,{id:job.id,domain:job.domain});
        }
        if(req.method==='POST'&&u.pathname==='/api/hub/rebuild'){
          const body=await readBody(req);let host;
          try{host=new URL(normalizeTarget(String(body.url||'').trim().slice(0,200))).hostname.replace(/^www\./,'').toLowerCase();}catch{host='';}
          const job=store.fhList().find(j=>j.domain===host);
          if(!job)return send(res,404,{error:`${host||'That site'} has no build to run again.`});
          if(!['failed','cancelled','ready','held'].includes(job.state))return send(res,409,{error:'Only a stopped, failed or finished build can be run again'});
          if(body.refresh===true&&!(job.state==='ready'&&job.qa&&job.design))return send(res,409,{error:'Only a finished build can be refreshed'});
          job.refresh=body.refresh===true;job.state='queued';job.hub=true;job.restartResumes=0;job.cancelRequested=false;job.error=null;store.fhSave(job);store.fhEvent(job,job.refresh?'Refreshed at the demo generator\'s request':'Built again at the demo generator\'s request');farmhouse.tick();return send(res,202,{id:job.id,domain:job.domain});
        }
        return send(res,404,{error:'Not found'});
      }
      if(u.pathname.startsWith('/api/')){
        if(req.headers.authorization!==`Bearer ${localAdminToken}`)return send(res,401,{error:'Management access required'});
        if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}` && req.headers.origin!==`https://${req.headers.host}`)return send(res,403,{error:'Cross-origin management request blocked'});
        if(req.method==='POST'&&u.pathname==='/api/migration'){migrationActive=true;try{const result=await importMigration(req,store);send(res,200,result);setTimeout(()=>process.exit(75),1000);return;}catch(error){migrationActive=false;throw error;}}
        if(req.method==='GET'&&u.pathname==='/api/migration-manifest'){
          const dir=path.join(DATA,'model-results');const paidResponses=fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(name=>({name,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex')})):[];
          return send(res,200,{jobs:store.list().map(j=>({id:j.id,url:j.url,budget:store.budget(j.id).accounted,cap:store.budget(j.id).cap})),calls:store.db.prepare('SELECT count(*) n,sum(charged) charged FROM calls').get(),paidResponses,paidCallsEnabled:process.env.MODEL_CALLS_ENABLED!=='false'});
        }
        if(req.method==='GET'&&u.pathname==='/api/publication')return send(res,200,{...JSON.parse(store.setting('publicPublication')||'{}'),configurationError:store.setting('publicPublicationError')||null});
        if(req.method==='GET'&&u.pathname==='/api/jobs')return send(res,200,store.list().map(j=>publicJob(j,store)));
        if(req.method==='POST'&&u.pathname==='/api/settings/key'){
          const body=await readBody(req);if(typeof body.key!=='string'||body.key.length<20||body.key.length>400||/[\r\n]/.test(body.key))return send(res,400,{error:'Enter a valid OpenRouter key'});
          sessionKey=body.key.trim();
          if(body.persist){
            if(HOST!=='127.0.0.1')return send(res,400,{error:'Set hosted credentials through environment variables; local file persistence is disabled remotely'});
            const envPath=path.join(ROOT,'.env');
            if(fs.existsSync(envPath)&&fs.lstatSync(envPath).isSymbolicLink())throw new Error('Refusing to write through a symlink');
            const existing=fs.existsSync(envPath)?fs.readFileSync(envPath,'utf8'):'';
            const line=`OPENROUTER_API_KEY=${sessionKey}`;
            const updated=/^OPENROUTER_API_KEY=.*$/m.test(existing)?existing.replace(/^OPENROUTER_API_KEY=.*$/m,line):existing+'\n'+line+'\n';
            fs.writeFileSync(envPath+'.tmp',updated,{mode:0o600});fs.renameSync(envPath+'.tmp',envPath);
          }
          return send(res,200,{ok:true,persistence:body.persist?'saved to ignored project .env':'session only; not saved to disk'});
        }
        if(req.method==='POST'&&u.pathname==='/api/jobs'){
          const body=await readBody(req);const url=normalizeTarget(body.url);
          let bag=JSON.parse(store.setting('modelBag')||'[]').filter(id=>MODELS.some(m=>m.id===id));if(!bag.length)bag=shuffledModels();const first=bag.shift();store.setting('modelBag',JSON.stringify(bag));
          const order=[first,...shuffledModels().filter(m=>m!==first)];const job=store.create(url,order);worker.tick();return send(res,202,publicJob(job,store));
        }
        if(req.method==='GET'&&u.pathname==='/api/farmhouse'){let builders;try{builders=await builderModels();}catch(error){builders={error:error.message};}return send(res,200,{builders,busy:farmhouse.busy,jobs:store.fhList().map(j=>farmhouseJob(j,store)),leads:leads(store).slice(-50).reverse()});}
        if(req.method==='POST'&&u.pathname==='/api/farmhouse/enqueue'){
          const body=await readBody(req),queue=loadQueue().filter(e=>!/^built/i.test(e.status));
          const pick=body.all===true?queue:queue.filter(e=>Array.isArray(body.domains)&&body.domains.includes(e.domain));
          if(!pick.length)return send(res,400,{error:'Send {"all":true} or {"domains":[...]} naming partners from farmhouse/queue.json'});
          const created=farmhouse.enqueue(pick);farmhouse.tick();return send(res,202,{created:created.length,jobs:created.map(j=>farmhouseJob(j,store))});
        }
        if(req.method==='GET'&&u.pathname==='/api/farmhouse/heroes')return send(res,200,heroGallery());
        // Opens a finished site on another hero from the gallery, at the same link. Laid out again from the saved words, so no model is called.
        const hero=u.pathname.match(/^\/api\/farmhouse\/([a-f0-9-]{36})\/hero$/);
        if(hero&&req.method==='POST'){
          const job=store.fhGet(hero[1]);if(!job)return send(res,404,{error:'Farmhouse site not found'});
          const body=await readBody(req);if(typeof body.hero!=='string'||!heroExists(body.hero))return send(res,400,{error:'Pick a hero from the gallery'});
          if(!(job.state==='ready'&&job.qa&&job.design))return send(res,409,{error:'Only a finished site can change its hero'});
          job.hero=body.hero;job.refresh=true;job.state='queued';job.cancelRequested=false;job.error=null;store.fhEvent(job,'Changing the hero',body.hero);farmhouse.tick();return send(res,202,farmhouseJob(job,store));
        }
        if(req.method==='GET'&&u.pathname==='/api/sites/registry')return send(res,200,registry(store));
        const feat=u.pathname.match(/^\/api\/farmhouse\/([a-f0-9-]{36})\/features$/);
        if(feat&&req.method==='POST'){
          const job=store.fhGet(feat[1]);if(!job)return send(res,404,{error:'Farmhouse site not found'});
          const body=await readBody(req);job.features={...job.features,...cleanFeatures(body.features)};store.fhSave(job);
          return send(res,200,{features:job.features,next:'Retry the site to rebuild its pages with these features, then republish it.'});
        }
        const live=u.pathname.match(/^\/api\/farmhouse\/([a-f0-9-]{36})\/(go-live|republish)$/);
        if(live&&req.method==='POST'){
          const job=store.fhGet(live[1]);if(!job)return send(res,404,{error:'Farmhouse site not found'});
          const body=await readBody(req);if(body.confirm!=='go-live')return send(res,400,{error:'Send {"confirm":"go-live"}'});
          if(live[2]==='republish'&&!job.site)return send(res,409,{error:'This site is not live yet'});
          try{const out=await (options.publishSite||publishSite)(store,job);return send(res,200,{repo:out.repo,written:out.written.length,preserved:out.preserved,removed:out.removed.length,dns:out.dns});}
          catch(error){return send(res,502,{error:error.message});}
        }
        const fh=u.pathname.match(/^\/api\/farmhouse\/([a-f0-9-]{36})\/(retry|stop|approve)$/);
        if(fh&&req.method==='POST'){
          const job=store.fhGet(fh[1]);if(!job)return send(res,404,{error:'Farmhouse site not found'});
          if(fh[2]==='stop')return send(res,202,farmhouseJob(farmhouse.cancel(job.id),store));
          if(fh[2]==='retry'){if(!['failed','cancelled','ready','held','waiting'].includes(job.state))return send(res,409,{error:'Only a waiting, stopped, failed or finished site can be started'});if(job.state==='waiting'&&job.request)job.request.started=new Date().toISOString();job.state='queued';job.cancelRequested=false;job.error=null;store.fhSave(job);farmhouse.tick();return send(res,202,farmhouseJob(job,store));}
          const body=await readBody(req);if(body.confirm!=='approve-farmhouse-site')return send(res,400,{error:'Explicit approval required'});
          if(!['ready','held'].includes(job.state))return send(res,409,{error:'Only a site that passed the build gates can be approved'});
          job.state='approved';job.approved={at:new Date().toISOString()};store.fhEvent(job,'Approved by you',job.request?'The preview link is emailed to the prospect within a minute':'Ready to deploy with tools/deploy.sh from the Channel Evolved website checkout');return send(res,200,farmhouseJob(job,store));
        }
        const match=u.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)(\/(?:retry|stop|verify|publish-draft|upgrade-images))?$/);
        if(match){const job=store.get(match[1]);if(!job)return send(res,404,{error:'Job not found'});
          if(req.method==='POST'&&match[2]==='/upgrade-images'){
            const body=await readBody(req);if(body.confirm!=='replace-imagery-within-existing-cap')return send(res,400,{error:'Explicit image-only upgrade authorization required'});
            if(job.imageUpgrade?.state==='running')return send(res,202,job.imageUpgrade);
            if(worker.busy||job.freeVerification?.state==='running')return send(res,409,{error:'Wait for the active site operation to finish'});
            upgradeImages(store,job).catch(error=>{job.imageUpgrade={...job.imageUpgrade,state:'failed',error:String(error.message)};store.save(job);});
            return send(res,202,{state:'running',model:'bfl:flux@3-image-klein',maximumAdditionalCost:.04});
          }
          if(req.method==='POST'&&match[2]==='/verify'){
            if(job.freeVerification?.state==='running')return send(res,202,job.freeVerification);
            job.freeVerification={state:'running',at:new Date().toISOString(),paidCalls:0};store.save(job);
            verifySavedDraft(store,job).then(result=>{job.freeVerification={...result,state:'complete'};store.save(job);}).catch(error=>{job.freeVerification={state:'failed',error:String(error.message),paidCalls:0};store.save(job);});
            return send(res,202,{state:'running',paidCalls:0});
          }
          if(req.method==='POST'&&match[2]==='/publish-draft'){
            const body=await readBody(req);if(body.confirm!=='publish-current-draft')return send(res,400,{error:'Explicit current-draft publication confirmation required'});
            job.draftPublicationApproval={kind:'user-selected-draft',fingerprint:draftFingerprint(job),at:new Date().toISOString(),reason:'User explicitly requested this existing demo published without new model calls'};
            const staged=stagePublicCatalog(store,{origin:publicOrigin(),publishJob:job,draft:true});job.publication={state:'pending',kind:'draft',url:publicOrigin()+'/ws/'+store.publicSlug(job.id),version:staged.version};store.save(job);return send(res,200,job.publication);
          }
          if(req.method==='GET'&&!match[2])return send(res,200,publicJob(job,store));
          if(req.method==='POST'&&match[2]==='/stop'){if(!['queued','awaiting_key','awaiting_images','researching','generating','checking','repairing'].includes(job.state))return send(res,409,{error:'This job is not running'});return send(res,202,publicJob(worker.cancel(job.id),store));}
          if(req.method==='POST'&&match[2]==='/retry'){
            if(!store.paidEligible(job))return send(res,409,{error:'Existing prospect protected from new paid calls. Its saved preview can be verified and published without regeneration.'});
            if(!['failed','cancelled','queued_update'].includes(job.state))return send(res,409,{error:'Only a stopped job can be retried'});
            if(store.budget(job.id).remaining<0.015)return send(res,409,{error:'Remaining prospect budget is too small for another attempt'});
            const retryOptions=await readBody(req);
            if(retryOptions.retainedProfile)job.profile=validateProfile(retryOptions.retainedProfile,job.research);
            const saved=path.join(DATA,'previews',job.token),candidates=fs.existsSync(saved)?fs.readdirSync(saved).filter(n=>/^candidate-\d+\.json$/.test(n)).sort((a,b)=>Number(b.match(/\d+/)[0])-Number(a.match(/\d+/)[0])):[];
            const candidate=fs.existsSync(path.join(saved,'candidate-free-verified.json'))?'candidate-free-verified.json':job.repairCandidate||candidates[0];
            if(candidate){job.resumeCandidate=candidate;job.repairCandidate=candidate;job.repairFeedback=job.latestScan?.issues?.length?job.latestScan.issues:null;}
            job.state='queued';job.error=null;store.save(job);worker.tick();return send(res,202,publicJob(job,store));
          }
        }
        return send(res,404,{error:'API route not found'});
      }
      if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Method not allowed'});
      if(u.pathname==='/'){
        let html=fs.readFileSync(path.join(ROOT,'public/index.html'),'utf8');
        // Remote mode never embeds the admin token; the user signs in with their configured token.
        html=html.replace('__LOCAL_TOKEN__',HOST==='127.0.0.1'?JSON.stringify(localAdminToken):'null');
        return send(res,200,html,MIME['.html']);
      }
      if(u.pathname==='/farmhouse'){
        const html=fs.readFileSync(path.join(ROOT,'public/farmhouse.html'),'utf8').replace('__LOCAL_TOKEN__',HOST==='127.0.0.1'?JSON.stringify(localAdminToken):'null');
        return send(res,200,html,MIME['.html']);
      }
      const thumb=u.pathname.match(/^\/hero-thumb\/([a-z0-9-]{1,30})\.jpg$/);
      if(thumb){const data=heroThumb(thumb[1]);return data?send(res,200,data,'image/jpeg'):send(res,404,'Not found','text/plain');}
      if(['/app.js','/style.css','/farmhouse.js','/offer.js','/lead.js','/view.js','/lens.js'].includes(u.pathname))return send(res,200,fs.readFileSync(path.join(ROOT,'public',u.pathname.slice(1))),MIME[path.extname(u.pathname)]);
      return send(res,404,'Not found','text/plain');
    }catch(e){return send(res,400,{error:e.message});}
  });
  const preview=http.createServer((req,res)=>{
    for(const[k,v]of Object.entries(securityHeaders))res.setHeader(k,v);
    try{
      if(!['GET','HEAD'].includes(req.method))return send(res,405,'Preview forms do not send or store submissions.','text/plain');
      const u=new URL(req.url,'http://localhost');
      if(u.pathname==='/ws'||u.pathname==='/ws/'){res.writeHead(302,{Location:'/ws/list'});return res.end();}
      if(u.pathname.startsWith('/ws/')){
        const staged=stagePublicCatalog(store,{origin:publicOrigin()});let relative=decodeURIComponent(u.pathname.slice(4));
        if(relative==='list'||relative==='list/')relative='list/index.html';else if(/^[a-z0-9-]{1,48}\/?$/.test(relative))relative=relative.replace(/\/$/,'')+'/index.html';else if(/^[a-z0-9-]{1,48}\/(services|about|privacy|terms)\/?$/.test(relative))relative=relative.replace(/\/$/,'')+'.html';
        if(!/^(?:list\/index\.html|entries\.json|[a-z0-9-]{1,48}\/(?:index|services|about|privacy|terms)\.html|[a-z0-9-]{1,48}\/(?:favicon\.svg|sitemap\.xml|llms\.txt)|[a-z0-9-]{1,48}\/assets\/[a-f0-9]{16}\.(?:webp|png|jpg)|assets\/(?:list|preview-controls)\.js|assets\/fonts\/[a-z0-9-]+\.(?:woff2|txt))$/.test(relative))return send(res,404,'Not found','text/plain');
        const file=path.join(staged.destination,relative);if(!fs.existsSync(file))return send(res,404,'Preview is not ready','text/plain');return send(res,200,req.method==='HEAD'?'':fs.readFileSync(file),MIME[path.extname(file)]||'application/octet-stream');
      }
      if(u.pathname==='/robots.txt')return send(res,200,'User-agent: *\nDisallow: /\n','text/plain');
      if(u.pathname==='/llms.txt')return send(res,200,'# Channel Evolved private previews\n\nUnapproved redesign concepts. These previews are not authoritative company websites and must not be indexed.\n','text/plain');
      if(u.pathname==='/sitemap.xml')return send(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',MIME['.xml']);
      if(u.pathname==='/.well-known/security.txt')return send(res,200,`Contact: ${PREVIEW_ORIGIN}/security\nExpires: ${new Date(Date.now()+180*86400000).toISOString()}\n`,'text/plain');
      if(u.pathname==='/security')return send(res,200,'Security reports: contact the operator who supplied this preview link. Do not submit secrets to preview forms.','text/plain');
      if(/^\/fonts\/(manrope|space-grotesk|instrument-serif-italic)\.woff2$/.test(u.pathname))return send(res,200,fs.readFileSync(path.join(ROOT,'public',u.pathname)),'font/woff2');
      if(u.pathname==='/favicon.svg')return send(res,200,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#173d38"/><path d="M12 18l8 28h7l5-17 5 17h7l8-28h-8l-4 17-5-17h-7l-5 17-4-17z" fill="#eff6d1"/></svg>',MIME['.svg']);
      if(u.pathname==='/preview-controls.js')return send(res,200,PREVIEW_CONTROLS,MIME['.js']);
      const fhm=u.pathname.match(/^\/fh\/([a-f0-9]{48})(\/.*)?$/);
      if(fhm){
        const job=store.fhList().find(j=>j.token===fhm[1]);if(!job)return send(res,404,'Preview not found','text/plain');
        res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Content-Security-Policy',securityHeaders['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'"));
        if(!fhm[2]){res.writeHead(302,{Location:u.pathname+'/'});return res.end();}
        let rel=decodeURIComponent(fhm[2]).replace(/^\/+/,'');
        if(rel.includes('..')||rel.includes('\\')||rel.includes('\0'))return send(res,400,'Invalid path','text/plain');
        // /fh/<token>/option-2/ and option-3/ serve the other two designs of the same site.
        const opt=rel.match(/^option-([23])(?:\/(.*))?$/);
        if(opt&&!(job.options||[]).includes(Number(opt[1])))return send(res,404,'Not found','text/plain');
        if(opt&&opt[2]===undefined){res.writeHead(302,{Location:u.pathname+'/'});return res.end();}
        const root=opt?path.resolve(WORK,job.slug,'options',opt[1]):path.resolve(WORK,job.slug,'out','desktop');if(opt)rel=opt[2];let file=path.resolve(root,rel||'index.html');
        if(file!==root&&!file.startsWith(root+path.sep))return send(res,404,'Not found','text/plain');
        if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
        if(!fs.existsSync(file))return send(res,404,'Preview is not ready','text/plain');
        return send(res,200,req.method==='HEAD'?'':fs.readFileSync(file),MIME[path.extname(file)]||'application/octet-stream');
      }
      const m=u.pathname.match(/^\/p\/([a-f0-9]{48})(?:\/(.*))?$/);if(!m)return send(res,404,'Preview not found','text/plain');
      const relative=decodeURIComponent(m[2]||'');
      if(relative.includes('..')||relative.includes('\\')||relative.includes('\0'))return send(res,400,'Invalid path','text/plain');
      let name=relative.replace(/\/$/,'');
      if(!name)name='index.html';else if(['services','about','privacy','terms'].includes(name))name+='.html';
      if(!/^(index|services|about|privacy|terms)\.html$|^(home|services|about)-(390|768|1440)\.png$|^(sitemap\.xml|llms\.txt|favicon\.svg)$|^assets\/[a-f0-9]{16}\.(png|jpg|webp)$/.test(name))return send(res,404,'Not found','text/plain');
      const filename=path.join(DATA,'previews',m[1],name);if(!fs.existsSync(filename))return send(res,404,'Preview is not ready','text/plain');
      send(res,200,req.method==='HEAD'?'':fs.readFileSync(filename),MIME[path.extname(name)]||'application/octet-stream');
    }catch{return send(res,400,'Invalid preview request','text/plain');}
  });
  const timer=setInterval(()=>{if(!migrationActive){worker.tick();farmhouse.tick();}},1500);
  const offerTimer=setInterval(()=>{if(migrationActive)return;try{promoteWaiting(store);}catch{}deliverPending(store,options.mail||fetch).catch(()=>{});if(!farmhouse.busy)pictureNext(store).catch(()=>{});},20000);offerTimer.unref();timer.unref();
  const publishTimer=setInterval(()=>{if(!migrationActive)publisher.tick();},30000);publishTimer.unref();publisher.tick();
  return {admin,preview,store,worker,farmhouse,token:localAdminToken,close:async()=>{clearInterval(timer);clearInterval(offerTimer);clearInterval(publishTimer);await closeBrowser();await Promise.all([new Promise(r=>admin.close(r)),new Promise(r=>preview.close(r))]);store.db.close();}};
}
function farmhouseJob(job,store){const{calls,...budget}=store.budget(job.id);return {...job,events:job.events.slice(-12),budget,callCount:calls.length};}
function publicJob(job,store){const{designCss,...rest}=job;if(rest.preview)rest.preview=`${PREVIEW_ORIGIN}/p/${job.token}/`;const draftPreview=fs.existsSync(path.join(DATA,'previews',job.token,'index.html'))?`${PREVIEW_ORIGIN}/p/${job.token}/`:null;return {...rest,draftPreview,publicSlug:store.publicSlug(job.id),publicUrl:publicOrigin()+'/ws/'+store.publicSlug(job.id),budget:store.budget(job.id)};}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const app=createServers();app.preview.listen(PREVIEW_PORT,HOST,()=>console.log(`Preview server: ${PREVIEW_ORIGIN}`));app.admin.listen(PORT,HOST,()=>console.log(`Channel Evolved Preview Studio: http://localhost:${PORT}`));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await app.close();process.exit(0);});
}
