import type {Signals} from "./review.ts";

// A deterministic read of an explicit score label in the applicant's own PDF.
// Never use an LLM to estimate a missing number or decide who can enquire.
export function reportedScore(raw:string):number|null{
 const text=raw.normalize("NFKC").replace(/\s+/g," ");
 const found=new Set<number>();
 const label=/\b(?:transunion\s+)?(?:cibil(?:\s+transunion)?|experian|equifax|crif(?: high mark)?|credit|bureau)(?:®|™)?(?:\s+credit)?\s+score(?:®|™)?\b(?:\s+is)?\s*[:|=\-–—]?\s*(\d{3})(?![\w%]|\.\d)/gi;
 for(const match of text.matchAll(label)){
  const before=text.slice(Math.max(0,match.index-38),match.index);
  const after=text.slice(match.index+match[0].length,match.index+match[0].length+35);
  if(/\b(example|sample|target|previous|old|minimum|maximum|ideal|benchmark|recommended|desired|historical)\s*[:\-]?\s*$/i.test(before))continue;
  if(/^ *900\b/.test(after)&&match[1]==="300")continue;
  if(/^\s*(?:to\b|[-–—]\s*\d|\/(?!\s*900\b)|\+|%|and above\b|or above\b)/i.test(after))continue;
  const score=Number(match[1]);
  if(score<300||score>900)return null;
  found.add(score);
 }
 return found.size===1?[...found][0]:null;
}

export function teaser(s:Signals):string[]{
 const items=[];
 if(s.overdue==="amount_due"||s.dpd==="positive")items.push("Overdue/DPD Entries Detected");
 if(s.utilisation==="75_or_more")items.push("High Credit Utilization");
 if(s.repayment==="late_marker"&&s.dpd!=="positive")items.push("Late Payment Entries Detected");
 return items;
}
