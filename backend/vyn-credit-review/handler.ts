import { getDocumentProxy } from "npm:unpdf@3.1.0";
import { classify, explain, makeReview } from "./review.ts";

const origins = new Set(["https://vorvan.co.in","https://www.vorvan.co.in"]);
const cap = 5*1024*1024;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const env=(key:string)=>Deno.env.get(key)||"";
async function readPdf(req:Request) {
  if (!req.body || Number(req.headers.get("content-length"))>cap) return null;
  const stream=req.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {value,done}=await stream.read();
      if(done) break;
      size+=value.byteLength;
      if (size>cap) { await stream.cancel();return null; }
      chunks.push(value);
    }
  } finally {stream.releaseLock();}
  const bytes=new Uint8Array(size);
  let pos=0;
  for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.length;}
  const decode=new TextDecoder();
  if (!/^%PDF-[12]\.\d/.test(decode.decode(bytes.subarray(0,8))) ||
      !decode.decode(bytes.slice(-1024)).includes("%%EOF")) return null;
  return bytes;
}
export async function inspect(bytes:Uint8Array) {
  // PDF.js may transfer the input buffer. Keep an unmodified copy for Storage.
  const doc=await getDocumentProxy(bytes.slice(), {verbosity:0,useWasm:false,useWorkerFetch:false,
    disableFontFace:true,stopAtErrors:true});
  try {
    if (doc.numPages<1 || doc.numPages>80 || (await doc.getAttachments())?.size) return null;
    let text="";
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i);
      const content=await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) text+=item.str+(item.hasEOL?"\n":" ");
        if(text.length>450000) return null;
      }
      page.cleanup();
    }
    return classify(text);
  } finally {await doc.loadingTask.destroy();}
}

export async function handler(req:Request) {
  const origin=req.headers.get("origin")||"";
  const headers=new Headers({"Content-Type":"application/json","Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff","Vary":"Origin"});
  if (origins.has(origin)) {
    headers.set("Access-Control-Allow-Origin",origin);
    headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers","authorization, apikey, content-type, x-report-consent");
  }
  const out=(data:unknown,status=200)=>new Response(JSON.stringify(data),{headers,status});
  const fail=(code:string,status:number)=>out({code},status);
  if (origin && !origins.has(origin)) return fail("origin",403);
  if(req.method==="OPTIONS") return new Response(null,{headers,status:204});
  if(req.method!=="POST")return fail("post_only",405);
  const authorization=req.headers.get("authorization")||"";
  if (!/^Bearer [A-Za-z0-9_.-]{32,4096}$/.test(authorization))return fail("login_required",401);
  if(req.headers.get("x-report-consent")!=="pdf_review_v1")return fail("consent_required",400);
  if(req.headers.get("content-type")!=="application/pdf")return fail("invalid_pdf",415);
  const url=env("SUPABASE_URL"), anon=env("SUPABASE_ANON_KEY"), secret=env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url||!anon||!secret) return fail("unavailable",503);
  const userHeaders={apikey:anon,authorization};
  const service={apikey:secret,authorization:"Bearer "+secret,"content-type":"application/json"};
  const call=(path:string,init:RequestInit={})=>fetch(url+path,{headers:userHeaders,...init,
    cache:"no-store",signal:AbortSignal.timeout(12000)});
  const rpc=(name:string,data:unknown)=>call("/rest/v1/rpc/"+name,{method:"POST",headers:service,body:JSON.stringify(data)});
  try {
    const auth=await call("/auth/v1/user");
    if(!auth.ok) return fail("login_required",401);
    const user=await auth.json();
    if(!uuid.test(user.id)||!user.email_confirmed_at||user.is_anonymous!==false) return fail("email_required",403);
    const quotaResponse=await call("/rest/v1/rpc/vorvan_report_quota");
    if (!quotaResponse.ok) return fail("unavailable",503);
    const [quota]=await quotaResponse.json();
    if(!quota||!Number.isInteger(quota.used))return fail("profile_required",403);
    if(quota.used>=10)return fail("weekly_limit",429);
    const bytes=await readPdf(req);
    if(!bytes)return fail("invalid_pdf",415);
    const signals=await inspect(bytes).catch(()=>null);
    if(!signals)return fail("unreadable_pdf",422);
    // Only the server selects user, path and week. No report ID or summary from the caller.
    const reserved=await rpc("vorvan_reserve_report",{applicant:user.id,consent:"pdf_review_v1"});
    if(!reserved.ok)return fail("unavailable",503);
    const id=await reserved.json();
    if(id===null)return fail("weekly_limit",429);
    if(typeof id!=="string"||!uuid.test(id))return fail("unavailable",503);
    const record="/rest/v1/vorvan_credit_reports?id=eq."+id+"&user_id=eq."+user.id+"&status=eq.reserved&select=id";
    const finish=(data:unknown)=>call(record,{method:"PATCH",headers:{...service,prefer:"return=representation"},body:JSON.stringify(data)});
    // Use the applicant's verified token, not the service role, for the RLS-protected object.
    const saved=await call("/storage/v1/object/credit-reports/"+user.id+"/"+id+".pdf",{
      method:"POST",headers:{...userHeaders,"content-type":"application/pdf","x-upsert":"false","cache-control":"max-age=0"},
      body:bytes
    });
    if(!saved.ok){
      await finish({status:"failed"});
      return fail("storage_failed",503);
    }
    // Respect the existing global Vyn budget as well as the per-applicant limit.
    let review=makeReview(signals);
    const key=env("GEMINI_API_KEY");
    if(key){
      try{
        const budget=await rpc("vyn_reserve_ai_turn",{});
        if(budget.ok&&await budget.json()===true)
          review=await explain(signals,key,env("VYN_REVIEW_MODEL")||"gemini-3.5-flash-lite");
      }catch{/* Never mislabel a rules-based review as Gemini output. */}
    }
    const done=await finish({status:"ready",review});
    if(!done.ok||(await done.json())?.[0]?.id!==id)return fail("finalise_failed",503);
    return out({id,review},201);
  } catch {return fail("unavailable",503);}
}
