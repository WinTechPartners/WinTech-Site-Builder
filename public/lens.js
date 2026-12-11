// The five business questions, typed or spoken. Used on the offer page and on the preview landing page.
(function(){
  var QUESTIONS=[['why','Why did you start this business?'],['different','How are you different from everybody else?'],['think','What do you want people to think about your company?'],['person','If your company were a person, how would your customers describe it?'],['next',"What's next? Where do you hope to take this?"]];
  var Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  var css=document.createElement('style');
  css.textContent='.lens-q{margin:0 0 14px}.lens-q label{display:block;font:600 15px "Segoe UI",Calibri,Arial,sans-serif;color:#131623;margin:0 0 6px}.lens-q textarea{display:block;width:100%;box-sizing:border-box;min-height:76px;font:16px/1.5 "Segoe UI",Calibri,Arial,sans-serif;color:#131623;background:#ffffff;border:1px solid #5B6478;border-radius:8px;padding:10px 12px;resize:vertical}.lens-q textarea:focus{outline:3px solid #C238AB;outline-offset:1px}.lens-q .lens-rec{display:inline-block;width:auto;margin:6px 0 0;min-height:40px;padding:6px 14px;font:600 14px "Segoe UI",Calibri,Arial,sans-serif;color:#6D36C4;background:#ffffff;border:1px solid #6D36C4;border-radius:8px;cursor:pointer}.lens-rec[aria-pressed="true"]{background:#C238AB;border-color:#C238AB;color:#ffffff}.lens-note{font:14px/1.5 "Segoe UI",Calibri,Arial,sans-serif;color:#5B6478;margin:0 0 12px}'+
    'details.lens{border:1px solid #D9D2EF;border-radius:10px;padding:0 14px;margin:14px 0 4px;background:#F5F3FB}details.lens summary{cursor:pointer;font:600 16px "Segoe UI",Calibri,Arial,sans-serif;color:#6D36C4;padding:12px 0}details.lens[open]{padding-bottom:6px}'+
    'dialog.lensd{width:min(600px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;border:1px solid #D9D2EF;border-radius:12px;padding:24px;font:16px/1.5 "Segoe UI",Calibri,Arial,sans-serif;color:#131623;background:#ffffff}dialog.lensd::backdrop{background:rgba(11,10,51,.7)}dialog.lensd h2{font-size:26px;font-weight:300;color:#0B0A33;margin:0 0 6px}dialog.lensd .row{display:flex;flex-wrap:wrap;gap:10px;margin:6px 0 0}dialog.lensd .row button{min-height:48px;padding:10px 18px;font:600 16px "Segoe UI",Calibri,Arial,sans-serif;border-radius:8px;cursor:pointer}dialog.lensd .send{background:#6D36C4;color:#ffffff;border:1px solid #6D36C4}dialog.lensd .close{background:#ffffff;color:#131623;border:1px solid #5B6478}dialog.lensd .err{color:#9B1C1C;font-weight:600;margin:0 0 10px}';
  document.head.appendChild(css);
  // Builds the five fields inside box and returns a function that reads the answers.
  window.lensFields=function(box){
    var fields={};
    QUESTIONS.forEach(function(q){
      var wrap=document.createElement('div'),label=document.createElement('label'),area=document.createElement('textarea'),id='lens-'+q[0]+'-'+Math.random().toString(36).slice(2,7);
      wrap.className='lens-q';label.textContent=q[1];label.htmlFor=id;area.id=id;area.maxLength=1200;area.rows=3;wrap.append(label,area);
      if(Speech){
        var button=document.createElement('button'),rec=null;button.type='button';button.className='lens-rec';button.textContent='Record';button.setAttribute('aria-pressed','false');
        button.addEventListener('click',function(){
          if(rec){rec.stop();return;}
          rec=new Speech();rec.lang=navigator.language||'en-US';rec.continuous=true;rec.interimResults=false;
          rec.onresult=function(e){for(var i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)area.value=(area.value+' '+e.results[i][0].transcript).trim().slice(0,1200);};
          rec.onend=rec.onerror=function(){rec=null;button.textContent='Record';button.setAttribute('aria-pressed','false');};
          button.textContent='Stop recording';button.setAttribute('aria-pressed','true');rec.start();
        });
        wrap.append(button);
      }
      fields[q[0]]=area;box.append(wrap);
    });
    if(Speech){var note=document.createElement('p');note.className='lens-note';note.textContent='Record uses your browser\'s own speech-to-text to fill in the box. The audio itself is never uploaded.';box.append(note);}
    return function(){var out={};Object.keys(fields).forEach(function(k){var v=fields[k].value.trim();if(v)out[k]=v;});return out;};
  };
  // The landing page version: answers go to /offer/answers and the preview is rebuilt around them.
  window.openLens=function(token){
    var d=document.createElement('dialog');d.className='lensd';d.setAttribute('aria-labelledby','lensTitle');
    var h=document.createElement('h2');h.id='lensTitle';h.textContent='Tell us about your business';
    var p=document.createElement('p');p.textContent='Answer any of these, typed or out loud. We rebuild your preview around your own words and email you when it is ready, in 15 to 20 minutes.';
    var err=document.createElement('p');err.className='err';err.setAttribute('role','alert');err.hidden=true;
    var box=document.createElement('div'),row=document.createElement('div'),send=document.createElement('button'),close=document.createElement('button');
    row.className='row';send.type='button';send.className='send';send.textContent='Rebuild my preview';close.type='button';close.className='close';close.textContent='Cancel';row.append(send,close);
    d.append(h,p,err,box,row);document.body.append(d);var read=window.lensFields(box);
    close.addEventListener('click',function(){d.close();});d.addEventListener('close',function(){d.remove();});
    send.addEventListener('click',function(){
      var answers=read();err.hidden=true;
      if(!Object.keys(answers).length){err.textContent='Answer at least one question.';err.hidden=false;return;}
      send.disabled=true;send.textContent='Sending';
      fetch('/offer/answers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token,answers:answers})})
        .then(function(r){return r.json().then(function(v){return {ok:r.ok,value:v};});})
        .then(function(r){
          if(!r.ok)throw new Error(r.value.error||'Something went wrong. Please try again.');
          box.remove();send.remove();h.textContent='Thank you';p.textContent='We are rebuilding your preview around your answers. It takes 15 to 20 minutes, and we will email you when it is ready.';close.textContent='Close';
        })
        .catch(function(e){err.textContent=e.message;err.hidden=false;send.disabled=false;send.textContent='Rebuild my preview';});
    });
    d.showModal();
  };
})();
