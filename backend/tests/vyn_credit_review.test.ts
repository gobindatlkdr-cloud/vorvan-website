import {reportedScore} from "../vyn-credit-review/score.ts";
import { classify, explain } from "../vyn-credit-review/review.ts";
import { handler, inspect } from "../vyn-credit-review/handler.ts";
function assert(ok:unknown,msg="check failed"): asserts ok {if(!ok)throw Error(msg)}
// Small synthetic, searchable PDF with an uncompressed text stream.
function fixture(text:string) {
 const stream="BT /F1 11 Tf 20 175 Td ("+text+") Tj ET";
 const objects=[
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 750 210] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"
 ];
 let str="%PDF-1.4\n",xref="xref\n0 6\n0000000000 65535 f \n";
 for(const [i,obj] of objects.entries()){
  xref+=String(str.length).padStart(10,"0")+" 00000 n \n";
  str+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";
 }
 return str+xref+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+str.length+"\n%%EOF";
}
const fake="CIBIL Score: 699  Credit report  DPD: 000 030 000  Credit utilisation: 89%  Amount overdue: INR 2,345  sample@invalid.example";
Deno.test("PDF parser uses labelled fields only, missing data stays unknown",async()=>{
 const parsed=await inspect(new TextEncoder().encode(fixture(fake)));
 assert(parsed?.score===699);
 const flags=parsed.signals;
 assert(flags?.repayment==="late_marker"&&flags.utilisation==="75_or_more"&&flags.dpd==="positive"&&flags.overdue==="amount_due");
 assert(classify("Not a report. Payment history: 030")===null);
 assert(classify("CIBIL Credit report 900")===null);
 const partial=classify("Experian credit report. Total overdue: Rs. 0");
 assert(partial?.overdue==="zero_reported"&&partial.utilisation==="unclear"&&partial.repayment==="unclear");
 assert(classify("Credit report. Credit utilization ratio: 19%")?.utilisation==="below_30");
});
const modelAnswer={explanations:["Check payment dates against the statement.","Review outstanding balances against limits.","A late marker may refer to an earlier month."],
 steps:["Confirm the balance with your lender.","Set reminders for due dates.","Recheck the next report for corrections."]};
const modelResponse=(answer:unknown)=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]});
Deno.test("Model failures and unsafe output cannot be presented as AI guidance",async()=>{
 const flags=classify(fake)!;
 for(const answer of [{},{...modelAnswer,steps:["<script>","Guaranteed approval","123"]}]){
  const result=await explain(flags,"fake","model",(async()=>modelResponse(answer)) as typeof fetch);
  assert(result.source==="guide");
 }
});
Deno.test("Private review endpoint enforces applicant, consent, upload limits and minimum Gemini disclosure",async()=>{
 const original=globalThis.fetch,config={SUPABASE_URL:"https://example.invalid",SUPABASE_ANON_KEY:"public-test",SUPABASE_SERVICE_ROLE_KEY:"privileged-test",GEMINI_API_KEY:"test"};
 const old=new Map(Object.keys(config).map(k=>[k,Deno.env.get(k)]));
 for(const [k,v] of Object.entries(config))Deno.env.set(k,v);
 const uid="00000000-0000-4000-8000-000000000005",id="00000000-0000-4000-8000-000000000999";
 const authorization="Bearer "+"x".repeat(80);
 let wrongOwner=true,removed=false;
 let used=0,uploads=0,gemini=0,verified=false,okToReserve=false,finalised=false;
 const request=(body:string,consent=true)=>new Request("https://edge.invalid",{method:"POST",headers:{authorization,"content-type":"application/pdf","x-report-consent":consent?"score_guide_v2":""},body});
 const pdf=fixture(fake);
 globalThis.fetch=(async(url:RequestInfo|URL,options:RequestInit={})=>{
  const path=new URL(String(url)).pathname, h=new Headers(options.headers);
  if(path==="/auth/v1/user")return Response.json({id:uid,email_confirmed_at:verified?"verified":null,is_anonymous:false});
  if(path.endsWith("vorvan_report_quota"))return Response.json([{used}]);
  if(path.endsWith("vorvan_reserve_report")){
   assert(h.get("apikey")==="privileged-test"&&JSON.parse(String(options.body)).applicant===uid);
   return Response.json(okToReserve?id:null);
  }
  if(path==="/storage/v1/object/credit-reports/"+uid+"/"+id+".pdf"){
   assert(h.get("authorization")===authorization&&h.get("x-upsert")==="false");
   assert(new TextDecoder().decode(options.body as Uint8Array)===pdf);
   uploads++;return Response.json({});
  }
  if(path.endsWith("vyn_reserve_ai_turn"))return Response.json(true);
  if(path.endsWith(":generateContent")){
   const data=JSON.parse(String(options.body));
   assert(data.contents[0].parts[0].text===JSON.stringify(classify(fake)));
   assert(!/sample@|699|2,345|89%|ignore previous|privileged-test/.test(String(options.body)));
   gemini++;return modelResponse(modelAnswer);
  }
  if(path.endsWith("vorvan_credit_reports")&&!options.method){
   assert(h.get("authorization")===authorization);
   return Response.json([{user_id:wrongOwner?"different-user":uid,id}]);
  }
  if(path.endsWith("/object/credit-reports")&&options.method==="DELETE"){
   assert(h.get("apikey")==="privileged-test"&&String(options.body)===JSON.stringify({prefixes:[uid+"/"+id+".pdf"]}));
   removed=true;return Response.json([]);
  }
  if(path.endsWith("vorvan_confirm_pdf_deletion")){
   assert(removed&&String(options.body)===JSON.stringify({applicant:uid,report:id}));return Response.json(true);
  }
  if(path.endsWith("vorvan_credit_reports")&&options.method==="PATCH"){
   const result=JSON.parse(String(options.body));
   assert(result.status==="ready"&&result.review.source==="gemini");
   assert(result.credit_score===699&&result.factors.includes("High Credit Utilization")&&result.factors.includes("Overdue/DPD Entries Detected"));
   finalised=true;return Response.json([{id}]);
  }
  throw Error("unexpected request");
 }) as typeof fetch;
 try{
  assert((await handler(new Request("https://edge.invalid",{method:"POST"}))).status===401);
  assert((await handler(request(pdf,false))).status===400);
  assert((await handler(request(pdf))).status===403);
  verified=true;
  assert((await handler(request("not pdf"))).status===415);
  assert((await handler(request(fixture("unrelated stuff")))).status===422);
  assert((await handler(request(fixture("Credit report. DPD: 030")))).status===422);
  used=10;assert((await handler(request(pdf))).status===429);
  used=9;assert((await handler(request(pdf))).status===429);
  okToReserve=true;
  const response=await handler(request(pdf));
  assert(response.status===201&&uploads===1&&gemini===1&&finalised,"failed workflow "+response.status);
  assert(await response.text()===JSON.stringify({id}));
  used=10;
  const del=()=>handler(new Request("https://edge.invalid/vyn-credit-review/"+id,{method:"DELETE",headers:{authorization}}));
  assert((await del()).status===404&&!removed);
  wrongOwner=false;
  assert((await del()).ok&&removed);
 }finally{
  globalThis.fetch=original;
  for(const [k,v] of old)if(v===undefined)Deno.env.delete(k);else Deno.env.set(k,v);
 }
});
Deno.test("Labelled PDF scores only, no inferred, historical or conflicting values",()=>{
 for(const n of [300,699,700,749,750,900])assert(reportedScore("TransUnion CIBIL Score: "+n)===n);
 assert(reportedScore("Your CIBIL TransUnion score is 746. Updated today")===746);
 assert(reportedScore("Credit score 745 / 900")===745);
 for(const t of ["Credit score 300 900","Unlabelled 750","Credit score: 299","Credit score: 901","CIBIL score: 300 - 900",
  "Example CIBIL score 761","Previous credit score 760","Credit score: 745.6","CIBIL Score: 720 Equifax Score: 700",
  "CIBIL Score: 750+","Credit score 7025","Credit score NH"])assert(reportedScore(t)===null,t);
});
