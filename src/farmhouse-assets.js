// Farmhouse assets: Runware photos for each picture slot, and the service-area map from tools/mapgen.py.
// Every image is reserved against the site's budget before it is requested, journaled by task UUID,
// and never requested twice: a retry polls the saved UUID.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {runwareConfig} from './runware.js';
import {safeFetch} from './network.js';

// Several sites build side by side, but the photo service turns away requests that arrive together. They go one at a time, and a 429 waits and tries again.
let line=Promise.resolve();
const inLine=work=>{const turn=line.then(work,work);line=turn.catch(()=>{});return turn;};
const LIMITED=/request failed: 429\b|rate.?limit/i;
export async function generateImage(store,job,slot,imgDir,{transport=fetch,download=safeFetch,signal,config=runwareConfig,wait=2000}={}){
  const cfg=config();if(!cfg.enabled)return null;
  if(!cfg.key||!cfg.model)throw new Error('RUNWARE_SETUP_REQUIRED: Add RUNWARE_API_KEY and RUNWARE_MODEL_ID');
  job.imageTasks||={};
  let record=job.imageTasks[slot.key];
  if(record?.state==='ready'&&fs.existsSync(path.join(imgDir,slot.file)))return {file:slot.file,alt:slot.alt,width:slot.width,height:slot.height};
  if(process.env.MODEL_CALLS_ENABLED==='false')throw new Error('MODEL_CALLS_DISABLED: New image calls are blocked');
  const api=async task=>{
    if(signal?.aborted)throw new Error('CANCELLED: Stopped by user');
    const response=await transport(cfg.endpoint||'https://api.runware.ai/v1',{method:'POST',headers:{Authorization:`Bearer ${cfg.key}`,'Content-Type':'application/json'},body:JSON.stringify([task]),signal:signal?AbortSignal.any([AbortSignal.timeout(90000),signal]):AbortSignal.timeout(90000)});
    const value=await response.json();
    if(!response.ok||value.errors?.length)throw new Error('Runware request failed: '+String(value.errors?.[0]?.message||response.status).replaceAll(cfg.key,'[redacted]'));
    return value.data||[];
  };
  if(record?.state==='uncertain'&&!record.response){
    // An earlier attempt never finished (for example the key was rejected). Look once; if the provider has nothing, submit afresh instead of polling a dead UUID forever.
    let found=null;try{found=(await api({taskType:'getResponse',taskUUID:record.taskUUID})).find(r=>r.taskUUID===record.taskUUID&&r.imageURL)||null;}catch{}
    if(found)record.response=found;else{record.state='failed';if(LIMITED.test(store.callDetail(record.call)))store.release(record.call,'The photo service was busy and made nothing');}
  }
  if(!record||record.state==='failed'){
    const taskUUID=crypto.randomUUID(),call=store.reserve(job.id,'runware/'+cfg.model,'Farmhouse photo: '+slot.key,Math.ceil(cfg.maximum*1e6));
    record=job.imageTasks[slot.key]={taskUUID,call,state:'submitted',prompt:slot.prompt};store.fhSave(job);
    try{
      const submit=()=>api({taskType:'imageInference',taskUUID,model:cfg.model,positivePrompt:slot.prompt,width:slot.width,height:slot.height,...(cfg.params.steps?{steps:cfg.params.steps}:{}),numberResults:1,outputType:'URL',outputFormat:'WEBP',outputQuality:80,includeCost:true,deliveryMethod:'async'});
      const data=await inLine(async()=>{
        for(let attempt=0;;attempt++){
          try{return await submit();}
          catch(e){if(!LIMITED.test(e.message)||attempt>=5||signal?.aborted)throw e;await new Promise(r=>setTimeout(r,wait*2**attempt));}
        }
      });
      record.response=data.find(r=>r.imageURL)||null;store.fhSave(job);
    }catch(e){
      // A request that was turned away made no photo and costs nothing. Any other failure keeps its reservation.
      if(LIMITED.test(e.message)){store.release(call,e.message);record.state='failed';}else{store.uncertain(call,e.message);record.state='uncertain';}
      store.fhSave(job);throw e;
    }
  }
  let result=record.response;
  for(let attempt=0;!result&&attempt<45;attempt++){
    if(attempt)await new Promise(r=>setTimeout(r,2000));
    const data=await api({taskType:'getResponse',taskUUID:record.taskUUID});
    result=data.find(r=>r.taskUUID===record.taskUUID&&r.imageURL)||null;
  }
  if(!result){store.uncertain(record.call,'Runware task still pending; the saved UUID is polled on retry');throw new Error('Runware image is still pending');}
  if(record.state!=='generated'){store.settle(record.call,typeof result.cost==='number'?result.cost:null,{provider:'Runware',taskUUID:record.taskUUID,cost:result.cost});record.response=result;record.cost=result.cost;record.state='generated';store.fhSave(job);}
  const url=new URL(result.imageURL);
  if(url.protocol!=='https:'||!/(^|\.)runware\.ai$/.test(url.hostname))throw new Error('Runware returned an unexpected image origin');
  const image=await download(url.href,{maxBytes:4000000,accept:'image/webp',timeout:30000});
  if(!/webp/i.test(image.type||'')&&image.bytes.subarray(8,12).toString('latin1')!=='WEBP')throw new Error('Runware result is not a WebP image');
  fs.mkdirSync(imgDir,{recursive:true});fs.writeFileSync(path.join(imgDir,slot.file),image.bytes);
  record.state='ready';record.bytes=image.bytes.length;store.fhSave(job);
  return {file:slot.file,alt:slot.alt,width:slot.width,height:slot.height};
}

export const STATES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
let boxes=null;
// Bounding box and FIPS id of every state, read from the us-atlas file mapgen.py draws from.
export function stateBoxes(topoFile){
  if(boxes)return boxes;
  const topo=JSON.parse(fs.readFileSync(topoFile,'utf8')),[sx,sy]=topo.transform.scale,[tx,ty]=topo.transform.translate;
  const arcs=topo.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>{x+=dx;y+=dy;return [x*sx+tx,y*sy+ty];});});
  const byName={};
  for(const g of topo.objects.states.geometries){
    const box=[180,90,-180,-90];
    const walk=v=>{if(Array.isArray(v))v.forEach(walk);else for(const [lon,lat] of arcs[v<0?~v:v]){const l=lon>0?lon-360:lon;box[0]=Math.min(box[0],l);box[1]=Math.min(box[1],lat);box[2]=Math.max(box[2],l);box[3]=Math.max(box[3],lat);}};
    walk(g.arcs);byName[g.properties.name]={id:g.id,box};
  }
  boxes=Object.fromEntries(Object.entries(STATES).filter(([,name])=>byName[name]).map(([code,name])=>[code,{...byName[name],name}]));
  return boxes;
}
// Keeps only cities whose coordinates fall inside the state they claim. A wrong dot is worse than no dot.
export function validCities(cities,topoFile){
  const states=stateBoxes(topoFile),seen=new Set();
  return (Array.isArray(cities)?cities:[]).map(c=>({name:String(c?.name||'').trim().slice(0,40),st:String(c?.st||'').trim().toUpperCase(),lat:Number(c?.lat),lon:Number(c?.lon),hq:Boolean(c?.hq)})).filter(c=>{
    const s=states[c.st];if(!c.name||!s||!Number.isFinite(c.lat)||!Number.isFinite(c.lon))return false;
    const [w,so,e,n]=s.box,key=c.name.toLowerCase()+c.st;
    if(c.lon<w-.15||c.lon>e+.15||c.lat<so-.15||c.lat>n+.15||seen.has(key))return false;
    seen.add(key);return true;
  }).slice(0,12);
}
export function buildMap(templateDir,outDir,plan,python){
  const topo=path.join(templateDir,'geo','states-10m.json'),states=stateBoxes(topo);
  const cities=plan.cities;if(!cities.length)return Promise.resolve(false);
  if(!cities.some(c=>c.hq))cities[0].hq=true;
  const ids=[...new Set(cities.map(c=>states[c.st].id))];
  const cfg={topo,object:'states',keep:Object.fromEntries(ids.map(id=>[id,Object.values(states).find(s=>s.id===id).name])),served:ids,labels:'served',width:700,links:cities.length>1,title:`Map of ${plan.partnerName} service cities`,cities:cities.map(c=>({...c,url:plan.homeUrl}))};
  const cfgFile=path.join(outDir,'..','..','map.json');fs.writeFileSync(cfgFile,JSON.stringify(cfg));
  return new Promise(resolve=>{
    const child=spawn(python,[path.join(templateDir,'tools','mapgen.py'),cfgFile,outDir],{env:{...process.env,PYTHONIOENCODING:'utf-8'}});
    const timer=setTimeout(()=>child.kill(),60000);
    child.on('error',()=>{clearTimeout(timer);resolve(false);});
    child.on('close',code=>{clearTimeout(timer);resolve(code===0&&fs.existsSync(path.join(outDir,'map.html'))&&fs.existsSync(path.join(outDir,'city-list.html')));});
  });
}
