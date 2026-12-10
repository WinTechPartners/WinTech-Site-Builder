// Offer page form. Posts the domain and email to /offer/request, then shows where the build stands.
(function(){
  var form=document.getElementById('offerForm'),go=document.getElementById('go'),error=document.getElementById('error');
  var formPanel=document.getElementById('formPanel'),resultPanel=document.getElementById('resultPanel');
  var title=document.getElementById('resultTitle'),text=document.getElementById('resultText'),status=document.getElementById('resultStatus');
  var COPY={
    building:['We are building your preview','It takes 15 to 20 minutes. We check it, then email the private link to EMAIL. You can close this page.','Status: building'],
    waitlist:['You are on the list','Today\'s builds are full, or you already have one in progress. We saved your website and email, and your preview will be ready within 24 hours. We will email the link to EMAIL.','Status: waiting to start'],
    exists:['This website is already in progress','A preview for this website has already been requested. The link goes to the email address that asked for it.',''],
    review:['Your preview is in final review','The site is built and being checked. The link is emailed as soon as it is approved.','Status: in review'],
    sent:['Your preview has been emailed','Check your inbox for the private link. If it is not there, look in your spam folder.','Status: sent']
  };
  function show(state,email){
    var c=COPY[state]||COPY.building;
    title.textContent=c[0];text.textContent=c[1].replace('EMAIL',email||'you');status.textContent=c[2];
    formPanel.hidden=true;resultPanel.hidden=false;
  }
  function poll(id,email){
    setTimeout(function(){
      fetch('/offer/status?id='+encodeURIComponent(id)).then(function(r){return r.json();}).then(function(v){
        if(v.status&&v.status!=='unknown')show(v.status,email);
        if(v.status!=='sent')poll(id,email);
      }).catch(function(){poll(id,email);});
    },30000);
  }
  // Rotating statistics. Every figure here is cited in the research section of offer.html.
  var STATS=[
    ['83%','of people judge a website\'s credibility in under 20 seconds.','Clutch consumer survey, 2025'],
    ['87%','have left a website immediately because it did not look trustworthy.','Clutch consumer survey, 2025'],
    ['57%','of IT providers polled are not confident their website turns visitors into qualified leads.','IN2communications audience poll, 2026'],
    ['60%','of reseller websites do not accurately represent the vendors they work with.','ChannelBridge analysis of reseller websites, 2025'],
    ['68%','of tech companies studied had messaging that AI engines struggled to interpret.','Study of 370 UK startups, reported by IT Europa'],
    ['1.38B','websites were online at the end of 2025. Yours has to stand out from all of them.','Netcraft Web Server Survey, December 2025'],
    ['252,000','new websites launch every day, about one every three seconds.','Siteefy, cited by Figma, 2026']
  ];
  var stat=document.getElementById('stat'),statNum=document.getElementById('statNum'),statText=document.getElementById('statText'),statSrc=document.getElementById('statSrc');
  var toggle=document.getElementById('statToggle'),dots=document.getElementById('statDots'),at=0,paused=false,hover=false;
  STATS.forEach(function(){dots.appendChild(document.createElement('i'));});
  function paint(){
    var s=STATS[at];statNum.textContent=s[0];statText.textContent=s[1];statSrc.textContent=s[2];
    for(var i=0;i<dots.children.length;i++)dots.children[i].className=i===at?'on':'';
    stat.classList.remove('in');void stat.offsetWidth;stat.classList.add('in');
  }
  paint();
  setInterval(function(){if(paused||hover||document.hidden)return;at=(at+1)%STATS.length;paint();},5000);
  stat.addEventListener('mouseenter',function(){hover=true;});
  stat.addEventListener('mouseleave',function(){hover=false;});
  toggle.addEventListener('click',function(){paused=!paused;toggle.textContent=paused?'Play':'Pause';toggle.setAttribute('aria-pressed',String(paused));});
  var research=document.getElementById('research');
  function openResearch(){research.open=true;}
  document.getElementById('openResearch').addEventListener('click',openResearch);
  if(location.hash==='#research')openResearch();

  form.addEventListener('submit',function(event){
    event.preventDefault();error.hidden=true;
    var body={domain:form.domain.value,email:form.email.value,fax:form.fax.value};
    go.disabled=true;go.textContent='Sending';
    fetch('/offer/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      .then(function(r){return r.json().then(function(v){return {ok:r.ok,value:v};});})
      .then(function(r){
        if(!r.ok)throw new Error(r.value.error||'Something went wrong. Please try again.');
        show(r.value.status,body.email.trim());
        if(r.value.id)poll(r.value.id,body.email.trim());
      })
      .catch(function(e){error.textContent=e.message;error.hidden=false;go.disabled=false;go.textContent='Build my preview';});
  });
})();
