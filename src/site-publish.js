// Go-live for Farmhouse sites. When a customer says yes, the finished site (out/desktop) is pushed to its own
// private GitHub repo and a Railway service serves that repo on the customer's domain.
//
// Fixes survive a regenerate without any writer needing to know about it. `job.site.manifest` records the hash of
// every file this generator last wrote. A later regenerate only overwrites files nobody has touched since; a file
// changed by the scanner's publisher, the change desk or a person is kept and reported. Plan and copy stay in the
// Site Builder volume (WORK/<slug>), the repo holds only the finished site, so other tools can edit it directly.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {WORK} from './farmhouse.js';

export const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const SLUG=/^[a-z0-9][a-z0-9-]{0,60}$/;
const DOMAIN=/^(?=.{4,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/;

export function readTree(dir,root=dir,out={}){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(entry.name==='.git')continue;
    const full=path.join(dir,entry.name);
    if(entry.isDirectory())readTree(full,root,out);else out[path.relative(root,full).split(path.sep).join('/')]=fs.readFileSync(full);
  }
  return out;
}

// Decide, file by file, what a regenerate may write. Pure with respect to git: it only touches repoDir.
export function reconcile({repoDir,generated,manifest={}}){
  const written=[],preserved=[],removed=[],next={};
  const live=rel=>path.join(repoDir,...rel.split('/'));
  for(const [rel,buf] of Object.entries(generated)){
    const hash=sha(buf);next[rel]=hash;
    const file=live(rel);
    if(!fs.existsSync(file)){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,buf);written.push(rel);continue;}
    const current=sha(fs.readFileSync(file));
    if(current===hash)continue;
    // Untouched since the generator last wrote it: safe to update. Otherwise someone else edited it, or put it there first.
    if(manifest[rel]&&current===manifest[rel]){fs.writeFileSync(file,buf);written.push(rel);}
    else preserved.push(rel);
  }
  for(const [rel,old] of Object.entries(manifest)){
    if(generated[rel])continue;
    const file=live(rel);
    if(!fs.existsSync(file))continue;
    if(sha(fs.readFileSync(file))===old){fs.rmSync(file);removed.push(rel);}else preserved.push(rel);
  }
  return {written,preserved,removed,manifest:next};
}

// ---- GitHub and Railway. Each is small and injectable so tests never touch the network. ----
export function githubForge({token=process.env.SITE_GITHUB_TOKEN||process.env.GITHUB_TOKEN,org=process.env.SITE_GITHUB_ORG||'WinTechPartners',fetcher=fetch}={}){
  const api=async(method,url,body)=>{
    const r=await fetcher('https://api.github.com'+url,{method,headers:{authorization:`Bearer ${token}`,accept:'application/vnd.github+json','content-type':'application/json','user-agent':'wintech-site-builder'},body:body?JSON.stringify(body):undefined});
    const data=await r.json().catch(()=>({}));return {status:r.status,ok:r.ok,data};
  };
  return {
    org,
    async ensureRepo(name){
      if(!token)throw new Error('SITE_GITHUB_TOKEN is not set');
      const found=await api('GET',`/repos/${org}/${name}`);
      if(found.ok)return {fullName:`${org}/${name}`,remote:`https://x-access-token:${token}@github.com/${org}/${name}.git`,created:false};
      if(found.status!==404)throw new Error(`GitHub repo lookup failed: ${found.status}`);
      const made=await api('POST',`/orgs/${org}/repos`,{name,private:true,auto_init:false,description:'Customer website built by WinTech Site Builder'});
      if(!made.ok)throw new Error(`GitHub repo create failed: ${made.status} ${made.data?.message||''}`);
      return {fullName:`${org}/${name}`,remote:`https://x-access-token:${token}@github.com/${org}/${name}.git`,created:true};
    }
  };
}

export function railwayHost({token=process.env.RAILWAY_API_TOKEN,projectId=process.env.RAILWAY_SITES_PROJECT_ID,environmentId=process.env.RAILWAY_SITES_ENVIRONMENT_ID,fetcher=fetch}={}){
  const gql=async(query,variables)=>{
    if(!token||!projectId||!environmentId)throw new Error('Set RAILWAY_API_TOKEN, RAILWAY_SITES_PROJECT_ID and RAILWAY_SITES_ENVIRONMENT_ID');
    const r=await fetcher('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({query,variables})});
    const data=await r.json().catch(()=>({}));
    if(!r.ok||data.errors?.length)throw new Error('Railway: '+(data.errors?.[0]?.message||r.status));
    return data.data;
  };
  return {
    // Creates one service per site (a service holds at most 20 custom domains) and attaches the customer's domain.
    async ensureSite({slug,repo,domain,serviceId}){
      if(!serviceId){
        const made=await gql('mutation($input: ServiceCreateInput!){serviceCreate(input:$input){id}}',{input:{projectId,environmentId,name:`site-${slug}`,source:{repo},branch:'main'}});
        serviceId=made.serviceCreate.id;
      }
      let dns=[];
      for(const host of [domain,'www.'+domain]){
        try{
          const made=await gql('mutation($input: CustomDomainCreateInput!){customDomainCreate(input:$input){id domain status{dnsRecords{hostlabel recordType requiredValue}}}}',{input:{projectId,environmentId,serviceId,domain:host}});
          dns.push(...(made.customDomainCreate.status?.dnsRecords||[]).map(r=>({host:host,type:r.recordType,name:r.hostlabel,value:r.requiredValue})));
        }catch(e){if(!/already|exists/i.test(e.message))throw e;}
      }
      return {serviceId,dns};
    }
  };
}

// ---- The go-live and regenerate-safe republish ----
export function siteSource(job){
  if(!SLUG.test(String(job.slug||'')))throw new Error('Invalid site name');
  const dir=path.join(WORK,job.slug,'out','desktop');
  if(!fs.existsSync(path.join(dir,'index.html')))throw new Error('This site has no finished build to publish');
  return dir;
}
const siteDomain=job=>String(job.domain||'').toLowerCase().replace(/^www\./,'');

// Publishes or republishes. `deps` = {forge, host, source}; tests pass fakes and a local bare repo as the remote.
export async function publishSite(store,job,deps={}){
  if(!['ready','approved'].includes(job.state))throw new Error('Only a site that passed the build gates can go live');
  const domain=siteDomain(job);if(!DOMAIN.test(domain))throw new Error('This site has no valid customer domain');
  const forge=deps.forge||githubForge(),host=deps.host===undefined?railwayHost():deps.host;
  const generated=readTree(deps.source||siteSource(job));
  if(!generated['index.html'])throw new Error('The build has no home page');
  const site=job.site||{};
  const repo=await forge.ensureRepo(`site-${job.slug}`);
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'site-'));
  try{
    git(work,'init','--quiet');git(work,'config','user.email','sites@wintechpartners.com');git(work,'config','user.name','WinTech Site Builder');
    git(work,'remote','add','origin',repo.remote);
    let hasMain=true;
    try{git(work,'fetch','--quiet','origin','main');git(work,'checkout','--quiet','-B','main','origin/main');}
    catch{hasMain=false;git(work,'checkout','--quiet','-B','main');}
    const result=reconcile({repoDir:work,generated,manifest:site.manifest||{}});
    git(work,'add','-A');
    const changed=git(work,'status','--porcelain')!=='';
    if(changed){git(work,'commit','--quiet','-m',site.liveAt?'Regenerate site (customer and fix edits kept)':'Publish site from WinTech Site Builder');git(work,'push','--quiet','origin','main');}
    else if(!hasMain){throw new Error('Nothing to publish');}
    const hosting=host?await host.ensureSite({slug:job.slug,repo:repo.fullName,domain,serviceId:site.serviceId}):{serviceId:site.serviceId||null,dns:site.dns||[]};
    job.site={repo:repo.fullName,branch:'main',dir:'',domain,serviceId:hosting.serviceId,dns:hosting.dns,manifest:result.manifest,contact:job.request?.email||site.contact||null,liveAt:site.liveAt||new Date().toISOString(),updatedAt:new Date().toISOString(),preserved:result.preserved};
    store.fhEvent(job,site.liveAt?'Site republished':'Site is live on its own repo',`${repo.fullName}: ${result.written.length} written, ${result.preserved.length} edited file(s) kept, ${result.removed.length} removed`);
    return {repo:repo.fullName,...result,dns:hosting.dns,changed};
  }finally{fs.rmSync(work,{recursive:true,force:true});}
}

// What the scanner's publisher and the change desk read to find every live site automatically.
export function registry(store){
  return store.fhList().filter(j=>j.site?.repo&&j.site.domain).map(j=>({domain:j.site.domain,repo:j.site.repo,branch:j.site.branch||'main',dir:j.site.dir||'',route:'github',contact:j.site.contact||null,liveAt:j.site.liveAt}));
}
