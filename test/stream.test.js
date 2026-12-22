import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderSite,completeCopy,DESIGN_KEYS,streamFits} from '../src/farmhouse-render.js';
import {buildTheme} from '../src/farmhouse-theme.js';

const item=(id,name)=>({id,name,summary:name+' for small offices.',detail:'',points:[],sourceUrl:''});
const base={partnerName:'Fixture IT',homeUrl:'https://fixture.example.com/',oneSentence:'Fixture IT supports small offices.',logoWord:'Fixture IT',logoSubword:'',phoneDisplay:'',phoneTel:'',email:'',
  address:{street:'',city:'',state:'',zip:''},yearFounded:'',hours:'',privacyUrl:'',socialUrl:'',ratingText:'',reviewsUrl:'',primaryCta:'Talk to us',secondaryCta:'See what slow IT costs',navIndustries:'Who we serve',voice:'',
  faqs:[],reviews:[],proof:[],steps:[{title:'Talk',text:'We listen.'},{title:'Plan',text:'We plan.'},{title:'Run',text:'We run it.'}],cities:[],colors:{}};
const services=['Managed IT','Cybersecurity','Cloud','Backup','Networks','Phones','Help desk'].map((n,i)=>item('s'+i,n));
const industries=['Healthcare','Legal','Manufacturing','Nonprofits'].map((n,i)=>item('i'+i,n));
const home=(plan,v=0)=>renderSite({plan,copy:completeCopy(plan,{}),images:{},theme:buildTheme(plan.colors),hasMap:false,design:Object.fromEntries(DESIGN_KEYS.map(k=>[k,v]))}).files['index.html'];

test('the stream module joins the home page only when the facts can carry it, right after services',()=>{
  const plan={...base,services,industries};
  assert.equal(streamFits(plan),true);
  for(const v of [0,1,2]){
    const page=home(plan,v);
    assert.equal((page.match(/id="stream"/g)||[]).length,1,`version ${v}: one stream module`);
    assert.ok(page.indexOf('id="stream"')>page.indexOf('id="services"'),`version ${v}: it follows the services module`);
    for(const s of services.slice(0,6))assert.ok(page.includes(s.name),s.name+' flows in');
    assert.ok(!page.includes('Help desk</li>'),'at most six lines per tab');
    assert.ok(page.includes('>Who we serve</button>'),'the industries tab uses the site\'s own label');
    assert.ok(page.includes('role="tabpanel" id="stream-industries" aria-labelledby="st-industries" hidden'),'the second tab starts hidden');
    assert.ok(page.includes('href="{{U:contact}}">Talk to us</a>'),'the line runs out to the contact page with the site\'s own call to action');
  }
  assert.ok(!home({...base,services,industries:industries.slice(0,2)}).includes('id="stream"'),'two industries: no stream');
  assert.ok(!home({...base,services:services.slice(0,3),industries}).includes('id="stream"'),'three services: no stream');
});

test('template tabs work per tablist, and the stream script only reads brand tokens',()=>{
  const js=fs.readFileSync(new URL('../farmhouse/template/src/site.js',import.meta.url),'utf8');
  assert.match(js,/\$\$\('\[role=tablist\]'\)\.forEach/);
  const block=js.slice(js.indexOf('/* Stream:'),js.indexOf('/* Cost calculator.'));
  assert.ok(block.includes('loopWhenVisible(stage, frame)'),'the stream only animates while on screen and never under reduced motion');
  assert.ok(!/#[0-9a-f]{6}\b/i.test(block),'no hard-coded colors: the card\'s tokens decide');
});
