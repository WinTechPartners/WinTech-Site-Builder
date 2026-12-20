// Offer page form. Posts the domain and email to /offer/request, then shows where the build stands.
(function(){
  var form=document.getElementById('offerForm'),go=document.getElementById('go'),error=document.getElementById('error');
  var formPanel=document.getElementById('formPanel'),resultPanel=document.getElementById('resultPanel');
  var title=document.getElementById('resultTitle'),text=document.getElementById('resultText'),status=document.getElementById('resultStatus');
  var COPY={
    building:['We are building your preview','It takes 15 to 20 minutes. We check it, then email the private link to EMAIL. You can close this page.','Status: building'],
    waitlist:['You are on the list','Today\'s builds are full. We saved your website and email, and your preview will be ready within 24 hours. We will email the link to EMAIL.','Status: waiting to start'],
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
  // Each entry: number, claim, source label, source URL. Wording follows the source; keep its qualifiers.
  var U={
    clutch:'https://clutch.co/resources/what-trustworthy-websites-look-like-2025',
    clutchSmb:'https://clutch.co/resources/state-of-small-business-websites-2025',
    dreamhost:'https://www.dreamhost.com/blog/dreamhost-2026-local-business-trust-index/',
    g2:'https://company.g2.com/news/g2-research-the-answer-economy',
    sixsense:'https://6sense.com/report/buyer-experience/',
    sixsense24:'https://www.businesswire.com/news/home/20241009142556/en/',
    forrester:'https://www.forrester.com/blogs/b2b_buyers_make_zero_click_buying_number_one/',
    channelbridge:'https://www.channelbridge.ai/blog-scaling-content-distribution-a-must-do/',
    iteuropa:'https://www.iteuropa.com/news/ai-messaging-service-targets-growth-opportunity-msps-and-vars',
    pewClicks:'https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/',
    pewAi:'https://www.pewresearch.org/internet/2026/06/17/americans-and-ai-2026/',
    sparktoro:'https://sparktoro.com/blog/2024-zero-click-search-study-for-every-1000-us-google-searches-only-374-clicks-go-to-the-open-web-in-the-eu-its-360/',
    bain:'https://www.bain.com/insights/goodbye-clicks-hello-ai-zero-click-search-redefines-marketing/',
    google:'https://blog.google/products/admanager/the-need-for-mobile-speed/',
    googleResearch:'https://research.google/blog/users-love-simple-and-familiar-designs-why-websites-need-to-make-a-great-first-impression/',
    netcraft:'https://www.netcraft.com/blog/december-2025-web-server-survey',
    siteefy:'https://siteefy.com/how-many-websites-are-there/',
    figma:'https://www.figma.com/resource-library/web-design-statistics/',
    in2:'https://in2communications.com/why-your-website-isnt-generating-it-and-cybersecurity-leads/',
    msp:'https://mspsuccess.com/5-ai-trends-defining-success-for-msps-in-2026/'
  };
  var STATS=[
    ['83%',"of people judge a website's credibility in under 20 seconds.",'Clutch consumer survey, 2025',U.clutch],
    ['60%','of consumers say an outdated-looking website negatively affects their perception of a business.','DreamHost survey of 1,201 US consumers, 2026',U.dreamhost],
    ['87%','have left a website immediately because it did not look trustworthy.','Clutch consumer survey, 2025',U.clutch],
    ['45%','of consumers distrust a website with an outdated or clunky design.','Clutch consumer survey, 2025',U.clutch],
    ['51%','of B2B software buyers start their research with an AI chatbot more often than with Google.','G2 survey of 1,076 buyers, 2026',U.g2],
    ['57%','of IT providers polled are not confident their website turns visitors into qualified leads.','IN2communications audience poll, 2026',U.in2],
    ['61%','of the buying journey is over, on average, before a B2B buyer first contacts a seller.','6sense Buyer Experience Report, 2025',U.sixsense],
    ['95%','of the time, the vendor that wins was already on the buyer’s shortlist on day one.','6sense Buyer Experience Report, 2025',U.sixsense],
    ['94%','of business buyers report using AI in their buying process.','Forrester Buyers’ Journey Survey, 2025',U.forrester],
    ['60%','of reseller websites do not accurately represent the vendors they work with.','ChannelBridge analysis of reseller websites, 2025',U.channelbridge],
    ['68%','of tech companies studied had messaging that AI engines struggled to interpret.','Study of 370 UK startups, reported by IT Europa',U.iteuropa],
    ['8%','of visits led to a click on a search result when Google showed an AI summary. Without one it was 15%.','Pew Research Center, 2025',U.pewClicks],
    ['58.5%','of US Google searches ended without a single click in 2024.','SparkToro and Datos, 2024',U.sparktoro],
    ['4 in 5','consumers rely on zero-click results in at least 40% of their searches.','Bain & Company survey, 2025',U.bain],
    ['44%','of US adults now report using ChatGPT, up from 34% a year earlier.','Pew Research Center, 2026',U.pewAi],
    ['71%','of B2B software buyers rely on AI chatbots at some point in their research.','G2 survey of 1,076 buyers, 2026',U.g2],
    ['69%','of consumers say a website is essential for a local business to be credible.','DreamHost survey of 1,201 US consumers, 2026',U.dreamhost],
    ['35%','is the share of consumers who would consider a company an AI tool recommended if it has no website.','DreamHost survey of 1,201 US consumers, 2026',U.dreamhost],
    ['45%','say their first impression of a website completely shapes whether they engage any further.','Clutch consumer survey, 2025',U.clutch],
    ['65%','distrust a website with typos, bad grammar or placeholder text.','Clutch consumer survey, 2025',U.clutch],
    ['49%','distrust a website with confusing navigation.','Clutch consumer survey, 2025',U.clutch],
    ['46%','distrust a website with broken links or error pages.','Clutch consumer survey, 2025',U.clutch],
    ['44%','distrust a website that loads slowly.','Clutch consumer survey, 2025',U.clutch],
    ['42%','distrust a website with no visible way to contact the company.','Clutch consumer survey, 2025',U.clutch],
    ['28%','judge a website almost immediately.','Clutch consumer survey, 2025',U.clutch],
    ['30%','notice design and layout first when they land on a new website.','Clutch consumer survey, 2025',U.clutch],
    ['80%','of the time or more, the buyer makes the first contact, not the seller.','6sense Buyer Experience Report, 2024',U.sixsense24],
    ['53%','of mobile visits are likely to be abandoned if a page takes longer than 3 seconds to load.','Google analytics data from 3,700 sites, 2016',U.google],
    ['0.05s','is all it takes to form a first impression of how a website looks (17 to 50 milliseconds).','Google Research, 2012',U.googleResearch],
    ['1.38B','websites were online at the end of 2025. Yours has to stand out from all of them.','Netcraft Web Server Survey, December 2025',U.netcraft],
    ['85%','of all websites are inactive. Only about 15% are kept up.','Netcraft data, reported by Siteefy, 2026',U.siteefy],
    ['4','brands is what a typical ChatGPT answer named in a check of 978 AI answers.','Siteefy, 2026',U.siteefy],
    ['94.8%','of the top one million home pages failed basic accessibility checks.','WebAIM, 2025, cited by Figma',U.figma],
    ['79.1%','of home pages had low-contrast text that is hard to read.','WebAIM, 2025, cited by Figma',U.figma],
    ['48%','of mobile websites pass Google’s Core Web Vitals. More than half do not.','HTTP Archive, 2025, cited by Figma',U.figma],
    ['52%','of consumers stopped using a brand after one bad experience.','PwC, 2025, cited by Figma',U.figma],
    ['6.1%','drop in overall website conversions in 2025.','Contentsquare, 2025, cited by Figma',U.figma],
    ['9%','rise in the cost of winning a single website visit in 2025.','Contentsquare, 2025, cited by Figma',U.figma],
    ['83%','of US small businesses now have a website, up from 64% in 2018.','Clutch survey of 406 small business owners, 2025',U.clutchSmb],
    ['62%','of IT buyers say their website experience directly affects their buying decision.','Reported by IN2communications, 2026; underlying study not named',U.in2],
    ['68%','of B2B buyers prefer to research on their own before they speak to sales.','Reported by IN2communications, 2026; underlying study not named',U.in2],
    ['90%','of MSP prospects will not fill out a generic Contact Us form.','Reported by IN2communications, 2026; underlying study not named',U.in2],
    ['40%','of web traffic, roughly, arrives after business hours.','Reported by IN2communications, 2026; underlying study not named',U.in2],
    ['30-40%','of chat conversations on MSP websites captured a lead.','MSP Success analysis of 7,900 chats, 2026',U.msp]
  ];
  var all=document.getElementById('allStats');
  STATS.forEach(function(s){
    var li=document.createElement('li'),b=document.createElement('strong'),a=document.createElement('a');
    b.textContent=s[0]+' ';a.href=s[3];a.target='_blank';a.rel='noopener';a.textContent=s[2];
    li.appendChild(b);li.appendChild(document.createTextNode(s[1]+' '));li.appendChild(a);all.appendChild(li);
  });
  var stat=document.getElementById('stat'),statNum=document.getElementById('statNum'),statText=document.getElementById('statText'),statSrc=document.getElementById('statSrc');
  var toggle=document.getElementById('statToggle'),count=document.getElementById('statCount'),at=0,paused=false,hover=false,timer;
  function paint(){
    var s=STATS[at];statNum.textContent=s[0];statText.textContent=s[1];statSrc.textContent=s[2];
    count.textContent=(at+1)+' of '+STATS.length;
    stat.classList.remove('in');void stat.offsetWidth;stat.classList.add('in');
  }
  // Each new number flashes the whole stat box so the change really pops.
  function flash(){stat.classList.remove('flash');void stat.offsetWidth;stat.classList.add('flash');}
  function step(by){at=(at+by+STATS.length)%STATS.length;paint();flash();}
  // A click on an arrow restarts the 5 second clock so the stat just chosen stays up for a full turn.
  function restart(){clearInterval(timer);timer=setInterval(function(){if(paused||hover||document.hidden)return;step(1);},5000);}
  paint();restart();
  document.getElementById('statPrev').addEventListener('click',function(){step(-1);restart();});
  document.getElementById('statNext').addEventListener('click',function(){step(1);restart();});
  stat.addEventListener('mouseenter',function(){hover=true;});
  stat.addEventListener('mouseleave',function(){hover=false;});
  toggle.addEventListener('click',function(){paused=!paused;toggle.textContent=paused?'Play':'Pause';toggle.setAttribute('aria-pressed',String(paused));});
  var research=document.getElementById('research');
  function openResearch(){research.open=true;}
  document.getElementById('openResearch').addEventListener('click',openResearch);
  if(location.hash==='#research')openResearch();
  fetch('/offer/pricing').then(function(r){return r.ok?r.json():null;}).then(function(p){
    if(!p)return;var el=document.getElementById('pricing'),st=document.getElementById('sticker');
    if(p.founding){document.getElementById('stTotal').textContent=p.founding.total;document.getElementById('stPrice').textContent=p.founding.price;document.getElementById('stPrice2').textContent=p.founding.price;st.hidden=false;}
    else if(p.special){document.getElementById('stBody').textContent=p.special;document.getElementById('stHead').textContent='Current special';document.getElementById('stBig').hidden=true;st.hidden=false;}
    el.textContent=p.founding?'Like what you see? Our first '+p.founding.total+' customers get their site for '+p.founding.price+' a month, locked in. Regular price '+p.priceFrom+' a month.':'Like what you see? Sites are '+p.priceFrom+' a month, less when paid quarterly or annually.';el.hidden=false;
  }).catch(function(){});
  document.getElementById('talk').addEventListener('click',function(){
    window.openLead({kind:'talk',title:"Let's talk",intro:'Tell us how to reach you and what you have in mind. We reply by email.',button:'Send',messageLabel:'What do you need?'});
  });

  var readAnswers=window.lensFields(document.getElementById('lensFields'));
  form.addEventListener('submit',function(event){
    event.preventDefault();error.hidden=true;
    var body={domain:form.domain.value,email:form.email.value,fax:form.fax.value,answers:readAnswers()};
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
