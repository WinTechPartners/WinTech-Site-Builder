// The five business questions a prospect may answer. Their answers put a lens on the build: the copy is
// written around the owner's own words, and QA treats them as a source.
export const QUESTIONS={
  why:'Why did you start this business?',
  different:'How are you different from everybody else?',
  think:'What do you want people to think about your company?',
  person:'If your company were a person, how would your customers describe it?',
  next:"What's next? Where do you hope to take this?"
};
export function cleanAnswers(value){
  const out={};
  for(const key of Object.keys(QUESTIONS)){const text=String(value?.[key]||'').replace(/\s+/g,' ').trim().slice(0,1200);if(text)out[key]=text;}
  return Object.keys(out).length?out:null;
}
export const ownerAnswers=job=>Object.entries(job?.request?.answers||{}).filter(([k])=>QUESTIONS[k]).map(([k,answer])=>({question:QUESTIONS[k],answer}));
export const answersText=job=>ownerAnswers(job).map(a=>`${a.question} ${a.answer}`).join('\n');
