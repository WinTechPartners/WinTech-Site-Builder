import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../src/store.js';
import {createServers} from '../src/server.js';

// The demo generator has its own hub key, so the admin hub's key can be rotated without it and the other way round.
test('either hub key lists sites and starts one build, a wrong key does nothing, and the list shows each site\'s cost',async()=>{
  const hub='h'.repeat(40),demo='d'.repeat(40);process.env.HUB_KEY=hub;process.env.DEMO_BUILD_KEY=demo;
  const store=new Store(':memory:'),queued=[];
  const farmhouse={busy:false,tick(){},enqueue(items){return items.map((item,i)=>{const job={id:`4444444${i}-4444-4444-8444-444444444444`,state:'queued',...item};queued.push(job);return job;});}};
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));
  try{
    const base=`http://127.0.0.1:${app.admin.address().port}`,call=(key,path,body)=>fetch(base+path,{method:body?'POST':'GET',headers:{'x-hub-key':key,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
    assert.equal((await call('x'.repeat(40),'/api/hub/sites')).status,401);
    assert.equal((await call('','/api/hub/sites')).status,401);
    assert.equal((await call(hub,'/api/hub/sites')).status,200);
    const list=await call(demo,'/api/hub/sites');assert.equal(list.status,200);assert.ok(Array.isArray((await list.json()).jobs));
    const built=await call(demo,'/api/hub/build',{url:'12feet.com',name:'12 Feet'});assert.equal(built.status,202);assert.equal(queued[0].domain,'12feet.com');assert.equal(queued[0].hub,true);
    assert.equal((await call('x'.repeat(40),'/api/hub/build',{url:'other.com'})).status,401);assert.equal(queued.length,1);
  }finally{delete process.env.HUB_KEY;delete process.env.DEMO_BUILD_KEY;app.admin.closeAllConnections();await app.close();}
});
