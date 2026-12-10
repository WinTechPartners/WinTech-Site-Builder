// Shared contact dialog for the offer page and the preview landing page.
// window.openLead({kind,title,intro,button,done,item,token,messageLabel,after}) opens it; every submit goes to /offer/contact.
(function(){
  var css='dialog.lead{width:min(520px,calc(100vw - 24px));border:1px solid #D9D2EF;border-radius:14px;padding:0;color:#131623;background:#ffffff;font:17px/1.6 "Segoe UI",Calibri,Arial,sans-serif}'+
    'dialog.lead::backdrop{background:rgba(11,10,51,.72)}'+
    'dialog.lead form{padding:26px;margin:0}'+
    'dialog.lead h2{font-size:26px;line-height:1.2;font-weight:300;color:#0B0A33;margin:0 0 8px;letter-spacing:0;text-transform:none}'+
    'dialog.lead p{margin:0 0 16px;font-size:16px;color:#131623}'+
    'dialog.lead label{display:block;font-size:15px;font-weight:600;color:#131623;margin:0 0 6px}'+
    'dialog.lead label small{font-size:14px;font-weight:400;color:#5B6478}'+
    'dialog.lead input,dialog.lead textarea{width:100%;font:inherit;padding:11px 13px;border:1px solid #5B6478;border-radius:8px;margin:0 0 16px;background:#ffffff;color:#131623}'+
    'dialog.lead textarea{min-height:110px;resize:vertical}'+
    'dialog.lead .row{display:flex;gap:10px;flex-wrap:wrap}'+
    'dialog.lead button{font:inherit;font-weight:600;min-height:50px;padding:11px 20px;border-radius:8px;cursor:pointer;width:auto;flex:1 1 180px}'+
    'dialog.lead button.go{border:1px solid #6D36C4;background:#6D36C4;color:#ffffff}'+
    'dialog.lead button.go[disabled]{background:#5B6478;border-color:#5B6478;cursor:wait}'+
    'dialog.lead button.no{border:1px solid #5B6478;background:#ffffff;color:#131623}'+
    'dialog.lead .err{background:#fdecea;border:1px solid #9b2c22;color:#7a1f17;border-radius:8px;padding:12px 14px;font-weight:600;margin:0 0 16px}'+
    'dialog.lead .trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}'+
    'dialog.lead :focus-visible{outline:3px solid #C238AB;outline-offset:2px}';
  var style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
  var d=document.createElement('dialog');d.className='lead';d.setAttribute('aria-labelledby','leadTitle');
  d.innerHTML='<form novalidate><div id="leadAsk"><h2 id="leadTitle"></h2><p id="leadIntro"></p><div class="err" id="leadErr" role="alert" hidden></div>'+
    '<label for="leadName">Your name</label><input id="leadName" name="name" type="text" autocomplete="name" required>'+
    '<label for="leadEmail">Email</label><input id="leadEmail" name="email" type="email" autocomplete="email" required>'+
    '<label for="leadPhone">Phone <small>(optional)</small></label><input id="leadPhone" name="phone" type="tel" autocomplete="tel">'+
    '<label for="leadMsg" id="leadMsgLabel"></label><textarea id="leadMsg" name="message"></textarea>'+
    '<div class="trap" aria-hidden="true"><label for="leadFax">Leave this empty</label><input id="leadFax" name="fax" type="text" tabindex="-1" autocomplete="off"></div>'+
    '<div class="row"><button type="submit" class="go" id="leadGo"></button><button type="button" class="no" id="leadNo">Cancel</button></div></div>'+
    '<div id="leadDone" hidden><h2>Thank you</h2><p id="leadDoneText"></p><div class="row"><button type="button" class="go" id="leadClose">Close</button></div></div></form>';
  document.body.appendChild(d);
  var $=function(id){return document.getElementById(id);},form=d.querySelector('form'),current=null;
  function close(){d.close();}
  $('leadNo').addEventListener('click',close);$('leadClose').addEventListener('click',close);
  window.openLead=function(o){
    current=o;$('leadTitle').textContent=o.title;$('leadIntro').textContent=o.intro||'';$('leadIntro').hidden=!o.intro;
    $('leadMsgLabel').innerHTML='';$('leadMsgLabel').append(o.messageLabel||'Anything we should know?',' ');
    var s=document.createElement('small');s.textContent='(optional)';$('leadMsgLabel').appendChild(s);
    $('leadGo').textContent=o.button||'Send';$('leadGo').disabled=false;$('leadErr').hidden=true;$('leadAsk').hidden=false;$('leadDone').hidden=true;
    d.showModal();$('leadName').focus();
  };
  form.addEventListener('submit',function(event){
    event.preventDefault();var o=current,go=$('leadGo'),err=$('leadErr');err.hidden=true;go.disabled=true;
    var body={kind:o.kind,item:o.item||'',token:o.token||'',name:form.name.value,email:form.email.value,phone:form.phone.value,message:form.message.value,fax:form.fax.value};
    fetch('/offer/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      .then(function(r){return r.json().then(function(v){return {ok:r.ok,value:v};});})
      .then(function(r){
        if(!r.ok)throw new Error(r.value.error||'Something went wrong. Please try again.');
        $('leadDoneText').textContent=o.done||'We have your message and will reply by email.';$('leadAsk').hidden=true;$('leadDone').hidden=false;$('leadClose').focus();
        form.message.value='';if(o.after)o.after();
      })
      .catch(function(e){err.textContent=e.message;err.hidden=false;go.disabled=false;});
  });
})();
