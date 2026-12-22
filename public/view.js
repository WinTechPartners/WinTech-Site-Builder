// Preview landing page: the Channel Evolved panel beside the prospect's preview site.
(function(){
  var $=function(id){return document.getElementById(id);},token=location.pathname.split('/')[2]||'',info={domain:'your site',buyUrl:'',priceFrom:'$199'},december=new Date().getMonth()===11;
  $('waive').hidden=!december;
  fetch('/offer/view?token='+encodeURIComponent(token)).then(function(r){if(!r.ok)throw new Error('gone');return r.json();}).then(function(v){
    info=v;$('domain').textContent=v.domain;$('price').textContent=v.priceFrom;
    if(v.founding){$('deal').hidden=false;$('dealTotal').textContent=v.founding.total;$('lead').textContent='';$('price').textContent=v.founding.price;$('regular').hidden=false;$('lock').hidden=false;$('regularPrice').textContent=v.priceFrom;$('waive').textContent='Waived for our first '+v.founding.total+' customers.';$('waive').hidden=false;}document.title='Preview for '+v.domain+' | Channel Evolved';
    $('site').src=v.preview;$('open').href=v.preview;
    // Three designs of the same site: one button each, and the frame and full-screen link follow the choice.
    var opts=v.options||[v.preview];
    var designs=v.designs||[],why=v.why||[];
    function showPick(i){var d=designs[i]||{};$('pickName').textContent=opts.length>1?'Design '+(i+1):'This design';$('pickSummary').textContent=d.summary||'';$('pickReason').textContent=d.reason||'';$('pick').hidden=!(d.summary||d.reason);}
    why.forEach(function(w){var li=document.createElement('li');li.textContent=w;$('why').appendChild(li);});
    showPick(0);$('whyBox').hidden=!(why.length||designs.some(function(d){return d.summary||d.reason;}));
    if(opts.length>1){
      var group=$('opts'),buttons=[];
      opts.forEach(function(url,i){
        var b=document.createElement('button');b.type='button';b.textContent=String(i+1);b.setAttribute('aria-label','Design '+(i+1));b.setAttribute('aria-pressed',String(i===0));
        b.addEventListener('click',function(){$('site').src=url;$('open').href=url;showPick(i);buttons.forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});});
        buttons.push(b);group.appendChild(b);
      });
      group.hidden=false;
      $('note').textContent=(opts.length===3?'Three':'Two')+' designs to choose from. Forms on it do not send anything.';
    }
    $('redo').hidden=!v.canRedesign;
    if(v.special){$('specialText').textContent=v.special;$('special').hidden=false;}
  }).catch(function(){
    var p=document.createElement('p');p.className='gone';p.textContent='This preview link is not available. Reply to the email we sent you and we will sort it out.';$('frame').replaceChildren(p);
  });
  function lead(o){o.token=token;window.openLead(o);}
  document.querySelectorAll('[data-buy]').forEach(function(b){b.addEventListener('click',function(){
    lead({kind:'buy',title:'Start my site',intro:(info.founding?info.founding.price+' a month as one of our first '+info.founding.total+' customers, locked in while you stay subscribed (regular price '+info.priceFrom+')':info.priceFrom+' a month, less when paid quarterly or annually')+', on a 12-month contract, plus a $199 setup fee'+(info.founding?', waived for our first '+info.founding.total+' customers':december?', waived in December':'')+'. Nothing is charged here, and you still get to customize and tweak everything before it goes live.',button:'Yes, start my site',messageLabel:'Anything you want changed first?',
      done:info.buyUrl?'Thank you. Taking you to payment now.':'Thank you. We will email you to confirm the details and get started.',after:function(){if(info.buyUrl)setTimeout(function(){location.href=info.buyUrl;},1500);}});
  });});
  document.querySelectorAll('[data-ask]').forEach(function(b){b.addEventListener('click',function(){
    lead({kind:'questions',title:'Ask us anything',intro:'No pressure. Send your questions and we will answer by email.',button:'Send my questions',messageLabel:'Your questions'});
  });});
  document.querySelectorAll('[data-item]').forEach(function(b){b.addEventListener('click',function(){
    var item=b.getAttribute('data-item');lead({kind:'upsell',item:item,title:item,intro:'Tell us where to reach you and we will send the details and pricing for '+item+'.',button:'Send me the details'});
  });});
  $('changes').addEventListener('click',function(){lead({kind:'changes',title:'Tell us what to change',intro:'Say what is wrong or missing in the preview and we will take it from there.',button:'Send my changes',messageLabel:'What should change?'});});
  function size(phone){$('frame').classList.toggle('phone',phone);$('phone').setAttribute('aria-pressed',String(phone));$('desk').setAttribute('aria-pressed',String(!phone));}
  $('desk').addEventListener('click',function(){size(false);});$('phone').addEventListener('click',function(){size(true);});
  $('more').addEventListener('click',function(){var open=$('side').classList.toggle('open');$('more').setAttribute('aria-expanded',String(open));$('more').textContent=open?'Close':'Details';});
  $('lensOpen').addEventListener('click',function(){window.openLens(token);});
  $('redoGo').addEventListener('click',function(){
    var b=$('redoGo');b.disabled=true;b.textContent='Starting your redesign';
    fetch('/offer/redesign',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:token})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'That did not go through. Please try again.');});}).then(function(){b.hidden=true;$('redoNote').textContent='Your new design is being built now. We will email you the link in a few minutes.';}).catch(function(e){b.disabled=false;b.textContent='Show me a different design';$('redoNote').textContent=e.message;});
  });
  // Links in the preview email open the matching form straight away.
  if(location.hash==='#buy')document.querySelector('[data-buy]').click();
  if(location.hash==='#meet')lead({kind:'questions',item:'Meeting request',title:'Set up a meeting',intro:'Tell us how to reach you and a couple of times that suit you. We will confirm by email.',button:'Request a meeting',messageLabel:'Times that suit you'});
})();
