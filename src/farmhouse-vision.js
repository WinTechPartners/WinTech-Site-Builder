// Vision check for a finished Farmhouse build. The text QA cannot see the page, so a model that accepts images
// looks at small screenshots of the home page. It never blocks a site: the builder fixes what it can and records the rest.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {getBrowser} from './checks.js';

export const VISION_SYSTEM=`You check screenshots of a preview website for an IT services company before its owner sees it. The images are small, so judge only what is clearly visible and never report blur or small text you cannot read. A cookie notice covering the bottom of the screen is expected and is not a problem. Report a problem only when you are confident of it:
kind "logo": the logo at the top left of the header is invisible, a blank box, or unreadable against its background.
kind "photo": a photo is broken or missing, or shows something absurd or unrelated to an IT business.
kind "overlap": text overlaps other text or an image, or is cut off at an edge.
kind "contrast": large text cannot be read against its background.
kind "layout": the layout is visibly broken, such as content running off the side of the phone view or a large empty gap.
Return JSON only: {"issues":[{"view":"desktop","kind":"logo","text":"what is wrong, in one plain sentence"}]}. An empty issues array means the page looks right.`;

// The router accepts only small low-detail JPEGs (30,000 characters each), so the viewport is scaled down and the quality lowered until it fits.
export async function captureViews(dir){
  const file=path.join(dir,'out','desktop','index.html');if(!fs.existsSync(file))return [];
  const browser=await getBrowser(),views=[];
  for(const [name,width,height,scale] of [['desktop',1280,800,.5],['phone',390,780,.8]]){
    const page=await browser.newPage();
    try{
      await page.setViewport({width,height,deviceScaleFactor:scale,isMobile:name==='phone'});
      await page.goto(pathToFileURL(file).href,{waitUntil:'networkidle0',timeout:15000});
      await new Promise(resolve=>setTimeout(resolve,800));
      for(const quality of [60,45,30,18]){
        const data='data:image/jpeg;base64,'+Buffer.from(await page.screenshot({type:'jpeg',quality})).toString('base64');
        if(data.length<=30000){views.push({name,data});break;}
      }
    }finally{await page.close();}
  }
  return views;
}
export const visionMessages=views=>[{role:'system',content:VISION_SYSTEM},{role:'user',content:views.flatMap(v=>[{type:'text',text:`${v.name} view of the home page`},{type:'image_url',image_url:{url:v.data,detail:'low'}}])}];
export const visionIssues=value=>(Array.isArray(value?.issues)?value.issues:[]).filter(i=>i&&typeof i.text==='string'&&i.text.trim()).slice(0,8).map(i=>({view:String(i.view||'').slice(0,10),kind:String(i.kind||'other').slice(0,12),text:i.text.trim().slice(0,240)}));
