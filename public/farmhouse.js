let token=window.LOCAL_TOKEN||sessionStorage.getItem('studio-token')||'';
const $=s=>document.querySelector(s);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
async function api(path,options={}){
  const res=await fetch(path,{...options,headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json'}});
  if(res.status===401){$('#auth').hidden=false;throw new Error('Sign in with the admin token.');}
  const body=await res.json();if(!res.ok)throw new Error(body.error||('HTTP '+res.status));return body;
}
function button(label,onClick,secondary){const b=el('button',label,secondary?'secondary':'');b.type='button';b.onclick=async()=>{try{await onClick();await refresh();}catch(e){$('#msg').textContent=e.message;}};return b;}
async function pickHero(job){
  const heroes=await api('/api/farmhouse/heroes'),box=$('#heroes'),list=$('#hero-list');list.replaceChildren();$('#heroes-title').textContent='Pick a hero for '+job.name;
  for(const h of heroes){
    const card=el('article'),img=el('img');img.src=`/hero-thumb/${h.id}.jpg`;img.alt='';img.loading='lazy';
    card.append(img,el('strong',h.title),el('span',h.idea),el('span',h.madeFor?'First made for '+h.madeFor:'Built in','detail'),button(h.id===job.hero?'In use now':'Use this hero',async()=>{await api(`/api/farmhouse/${job.id}/hero`,{method:'POST',body:JSON.stringify({hero:h.id})});box.close();}));
    list.append(card);
  }
  box.showModal();
}
async function refresh(){
  let data;try{data=await api('/api/farmhouse');$('#auth').hidden=true;$('#msg').textContent='';}catch(e){$('#msg').textContent=e.message;return;}
  const slots=$('#builders');slots.replaceChildren();
  if(data.builders.error)slots.append(el('li','Model list unavailable: '+data.builders.error));
  else if(!data.builders.length)slots.append(el('li','No builder IDs set. Add OPENROUTER_BUILDER_ID_1 to OPENROUTER_BUILDER_ID_5 in the service variables.'));
  for(const b of data.builders.length?data.builders:[])slots.append(el('li',`Slot ${b.slot}: ${b.id} ${b.usable?`(up to $${b.input} in, $${b.output} out per million tokens)`:'NOT USABLE: '+b.reason}`));
  const rows=$('#jobs');rows.replaceChildren();
  for(const j of data.jobs.slice().reverse()){
    const tr=el('tr');
    const who=el('td');who.append(el('strong',j.name),el('span',j.domain,'detail'));
    const state=el('td');state.append(el('span',j.state,'state '+j.state),el('span',j.error||j.phase||'','detail'));
    for(const i of j.vision?.issues||[])state.append(el('span',`Visual (${i.view}): ${i.text}`,'detail'));
    if(j.state==='held')for(const i of(j.qa?.issues||[]).filter(i=>i.severity==='block'))state.append(el('span',`QA (${i.page}): ${i.text}`,'detail'));
    const gate=el('td');if(j.gate){gate.append(el('span',j.gate.passed?'PASS':`FAIL (${j.gate.fails.length})`,'state '+(j.gate.passed?'ready':'failed')));for(const f of j.gate.fails.slice(0,3))gate.append(el('span',f,'detail'));if(j.gate.summary?.[1])gate.append(el('span',j.gate.summary[1],'detail'));}
    const actions=el('td');const box=el('div',null,'actions');
    if(j.preview){const a=el('a','Open preview');a.href=j.preview;a.target='_blank';a.rel='noopener';box.append(a);}
    if(['queued','researching','planning','writing','building','repairing'].includes(j.state))box.append(button('Stop',()=>api(`/api/farmhouse/${j.id}/stop`,{method:'POST'}),true));
    if(j.state==='waiting')box.append(button('Start now',()=>api(`/api/farmhouse/${j.id}/retry`,{method:'POST'})));
    if(['failed','cancelled','held'].includes(j.state))box.append(button(j.state==='held'?'Rebuild':'Retry',()=>api(`/api/farmhouse/${j.id}/retry`,{method:'POST'}),true));
    if(j.state==='held')box.append(button('Approve and email',()=>confirm(`Approve the ${j.name} site and email the preview link to ${j.request?.email||'the prospect'}?`)&&api(`/api/farmhouse/${j.id}/approve`,{method:'POST',body:JSON.stringify({confirm:'approve-farmhouse-site'})})));
    if(j.state==='ready')box.append(button('Change hero',()=>pickHero(j),true));
    if(j.state==='ready')box.append(button('Approve',()=>confirm(`Approve the ${j.name} site for deployment?`)&&api(`/api/farmhouse/${j.id}/approve`,{method:'POST',body:JSON.stringify({confirm:'approve-farmhouse-site'})})));
    actions.append(box);
    tr.append(who,state,el('td',j.builder||'not yet'),gate,el('td',`$${j.budget.accounted.toFixed(3)} of $${j.budget.cap.toFixed(2)}`),actions);
    rows.append(tr);
  }
  const leadRows=$('#leads');leadRows.replaceChildren();
  for(const l of data.leads||[]){const tr=el('tr');const who=el('td');who.append(el('strong',l.name||l.email||'Prospect'),el('span',[l.email,l.phone].filter(Boolean).join('  '),'detail'));const what=el('td');what.append(el('strong',l.kind+(l.item?': '+l.item:'')),el('span',l.message||'','detail'));tr.append(el('td',new Date(l.at).toLocaleString()),who,what,el('td',l.domain||''),el('td',l.sent?'emailed to you':'not emailed'));leadRows.append(tr);}
  if(!(data.leads||[]).length){const tr=el('tr');tr.append(Object.assign(el('td','No leads yet.'),{colSpan:5}));leadRows.append(tr);}
  if(!data.jobs.length){const tr=el('tr');tr.append(Object.assign(el('td','Nothing queued yet.'),{colSpan:6}));rows.append(tr);}
}
$('#auth').onsubmit=async e=>{e.preventDefault();token=$('#token').value;sessionStorage.setItem('studio-token',token);$('#token').value='';await refresh();};
$('#refresh').onclick=refresh;$('#heroes-close').onclick=()=>$('#heroes').close();
$('#enqueue-all').onclick=async()=>{if(!confirm('Queue every partner in farmhouse/queue.json that is not built yet? Each site spends model credit up to its budget cap.'))return;try{const r=await api('/api/farmhouse/enqueue',{method:'POST',body:JSON.stringify({all:true})});$('#msg').textContent=`${r.created} site(s) queued.`;}catch(e){$('#msg').textContent=e.message;}await refresh();};
refresh();setInterval(refresh,10000);
