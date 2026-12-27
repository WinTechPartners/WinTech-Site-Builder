import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseDesigns,validDesigns,designSummary,siteReasons} from '../src/design-choice.js';

const plan={partnerName:'Fixture IT',oneSentence:'Managed IT for clinics in Boise.',voice:'Plain and friendly',ratingText:'',yearFounded:'2009',
  services:[{id:'managed-it',name:'Managed IT'},{id:'backup',name:'Backup and recovery'},{id:'security',name:'Cybersecurity'},{id:'voip',name:'VoIP phones'}],
  industries:[{id:'clinics',name:'Medical clinics'},{id:'law',name:'Law firms'}],reviews:[{text:'Great',name:'Pat'}],proof:[{big:'15',small:'years in Boise'}],faqs:[],
  cities:[{name:'Boise'}],colors:{primary:'#123456'}};
const copy={services:{items:{'managed-it':{},backup:{},security:{},voip:{}}},faq:{items:[]}};
const ctx={checks:4,shown:4,industries:2};

test('three valid, different designs keep their reasons; a reason with an unknown number loses it',()=>{
  const out=validDesigns({designs:[
    {hero:0,tool:0,layout:0,advantage:0,services:0,reason:'You serve clinics, so the page opens with the industries you name.'},
    {hero:1,tool:1,layout:1,advantage:1,services:1,reason:'Your 15 years in Boise lead.'},
    {hero:2,tool:2,layout:2,advantage:2,services:2,reason:'Trusted by 400 clinics.'}]},ctx,['15','2009']);
  assert.equal(out.length,3);assert.match(out[0].reason,/clinics/);assert.match(out[1].reason,/15 years/);assert.equal(out[2].reason,'','an invented figure is dropped');
});
test('picks that repeat a hero, use a tool the content cannot support, or are out of range are rejected',()=>{
  const d=(hero,tool,layout)=>({hero,tool,layout,advantage:0,services:0,reason:''});
  assert.equal(validDesigns({designs:[d(0,0,1),d(0,1,2),d(2,2,1)]},ctx,[]),null,'same hero twice');
  assert.equal(validDesigns({designs:[d(0,1,1),d(1,0,2),d(2,0,1)]},{...ctx,checks:1},[]),null,'self-check without three questions');
  assert.equal(validDesigns({designs:[d(0,0,0),d(1,0,1),d(2,0,2)]},{...ctx,industries:1},[]),null,'industries opening without industries');
  assert.equal(validDesigns({designs:[d(0,0,1),d(1,5,2),d(2,2,1)]},ctx,[]),null);assert.equal(validDesigns({designs:[]},ctx,[]),null);
});
test('the model picks three designs for this partner, and a failed answer falls back to the rotation with no reasons',async()=>{
  let sent;const ask=async(system,user)=>{sent=user;return {designs:[
    {hero:0,tool:2,layout:1,advantage:0,services:2,reason:'You list many services, so visitors can shortlist what they need.'},
    {hero:1,tool:1,layout:2,advantage:1,services:0,reason:'A self-check fits buyers who are not sure what they need yet.'},
    {hero:2,tool:0,layout:0,advantage:2,services:1,reason:'You name the industries you serve, so the page opens with them.'}]};};
  const got=await chooseDesigns(ask,{request:{answers:{why:'We started in 2009'}}},plan,copy,7);
  assert.equal(got.chosen,true);assert.deepEqual(sent.ALLOWED,{tool:[0,1,2],layout:[0,1,2]});assert.deepEqual(sent.FACTS.ownerAnswers,['We started in 2009']);
  assert.equal(got.designs[0].design.tool,2);assert.equal(got.designs[0].design.hero,0);assert.ok('steps' in got.designs[0].design,'minor modules come from the rotation');
  assert.match(got.designs[0].summary,/shortlist the services/);assert.match(got.designs[2].reason,/industries/);
  const fallback=await chooseDesigns(async()=>({nope:true}),{},plan,copy,7);
  assert.equal(fallback.chosen,false);assert.equal(fallback.designs.length,3);assert.ok(fallback.designs.every(d=>d.reason===''&&d.summary));
  await assert.rejects(chooseDesigns(async()=>{throw new Error('BUDGET_CAP: out');},{},plan,copy,7),/BUDGET_CAP/,'a budget stop is not swallowed');
});
test('the summary describes what is actually rendered, including tool fallbacks',()=>{
  assert.match(designSummary({hero:1,tool:1,layout:1},{checks:0,shown:4,industries:2}),/^The moving 3D town at blue hour with your headline on the right, a tool to shortlist the services/,'no self-check without its questions');
  assert.match(designSummary({hero:0,tool:0,layout:0},{checks:4,shown:4,industries:0}),/opens with your services/,'no industries opening without industries');
});
test('site reasons only say what the plan shows',()=>{
  const why=siteReasons(plan,copy,{colors:['#123456'],answers:{why:'x'},photos:3});
  assert.ok(why.some(w=>/own answers/.test(w)));assert.ok(why.some(w=>/Managed IT, Backup and recovery and Cybersecurity/.test(w)));assert.ok(why.some(w=>/Medical clinics and Law firms/.test(w)));
  assert.ok(why.some(w=>/colors come from your current website/.test(w)));assert.ok(why.length<=7);
  const bare=siteReasons({...plan,voice:'',industries:[],reviews:[],proof:[],cities:[],colors:{}},copy,{});
  assert.ok(!bare.some(w=>/industries|reviews|colors|map|answers|Photos/.test(w)),bare.join(' / '));
});
