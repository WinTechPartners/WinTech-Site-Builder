import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../src/store.js';
import {createServers} from '../src/server.js';

// channelevolved.com/100 queues a build and reads its status from its own page; nobody else can.
test('the main Channel Evolved site may request a build and read its status cross-origin, other origins may not',async()=>{
  const store=new Store(':memory:'),queued=[];
  const farmhouse={busy:false,tick(){},enqueue(items){return items.map((item,i)=>{const job={id:`3333333${i}-3333-4333-8333-333333333333`,state:item.waiting?'waiting':'queued',...item};queued.push(job);store.fhCreate({token:'ab'.repeat(24),slug:item.domain.replace(/\./g,'-'),events:[],...job});return job;});}};
  const app=createServers({store,router:{getKey:()=>''},worker:{async tick(){}},farmhouse});
  await new Promise(r=>app.admin.listen(0,'127.0.0.1',r));try{
    const base=`http://127.0.0.1:${app.admin.address().port}`,site='https://channelevolved.com';
    const pre=await fetch(base+'/offer/request',{method:'OPTIONS',headers:{Origin:site,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});
    assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),site);assert.match(pre.headers.get('access-control-allow-headers'),/Content-Type/);
    const ok=await fetch(base+'/offer/request',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify({domain:'partner-test.example.com',email:'owner@partner-test.example.com'})});
    assert.equal(ok.status,202);assert.equal(ok.headers.get('access-control-allow-origin'),site);
    const {status,id}=await ok.json();assert.equal(status,'building');assert.equal(queued.length,1);
    const st=await fetch(`${base}/offer/status?id=${id}`,{headers:{Origin:'https://www.channelevolved.com'}});
    assert.equal(st.headers.get('access-control-allow-origin'),'https://www.channelevolved.com');assert.equal((await st.json()).status,'building');
    const evil=await fetch(base+'/offer/request',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:JSON.stringify({domain:'other.example.com',email:'a@b.co'})});
    assert.equal(evil.status,403);assert.equal(evil.headers.get('access-control-allow-origin'),null);assert.equal(queued.length,1);
    const other=await fetch(base+'/offer/contact',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify({kind:'talk',name:'Pat',email:'pat@b.co'})});
    assert.equal(other.status,403,'other offer endpoints stay same-origin');
  }finally{app.admin.closeAllConnections();await app.close();}
});
