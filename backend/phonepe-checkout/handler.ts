// Quote-only PhonePe integration boundary. No live checkout, return URL grant,
// subscription, redirect or webhook is accepted by this release.
const origins=new Set(["https://vorvan.co.in","https://www.vorvan.co.in"]);
const env=(name:string)=>Deno.env.get(name)||"";
export function gatewayConfiguration(){
 const v2=["PHONEPE_CLIENT_ID","PHONEPE_CLIENT_SECRET","PHONEPE_CLIENT_VERSION"].every(k=>!!env(k));
 const legacy=["PHONEPE_MERCHANT_ID","PHONEPE_SALT_KEY","PHONEPE_SALT_INDEX"].every(k=>!!env(k));
 return {version:v2?"v2":legacy?"legacy":null,live:false as const};
}
export async function checkout(req:Request){
 const origin=req.headers.get("origin")||"";
 const headers=new Headers({"Cache-Control":"private, no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"});
 const out=(data:unknown,status=200)=>Response.json(data,{headers,status});
 if(origin&&!origins.has(origin))return out({code:"origin_denied"},403);
 if(origin){
  headers.set("Access-Control-Allow-Origin",origin);
  headers.set("Access-Control-Allow-Headers","authorization,apikey,content-type");
  headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
 }
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return out({code:"post_only"},405);
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer [\w.-]{32,4096}$/.test(authorization))return out({code:"login_required"},401);
 // No applicant-provided price, target account, status, test flag, or order ID.
 if(new URL(req.url).search)return out({code:"unexpected_payload"},400);
 if(req.body!==null){
  const reader=req.body.getReader();
  try{const chunk=await reader.read();if(!chunk.done){await reader.cancel();return out({code:"unexpected_payload"},400)}}
  catch{return out({code:"invalid_request"},400)}
  finally{reader.releaseLock()}
 }
 const url=env("SUPABASE_URL"),apikey=env("SUPABASE_ANON_KEY");
 if(!url||!apikey)return out({code:"unavailable"},503);
 const get=(path:string)=>fetch(url+path,{headers:{apikey,authorization},cache:"no-store",signal:AbortSignal.timeout(7000)});
 try{
  const auth=await get("/auth/v1/user");
  if(!auth.ok)return out({code:"login_required"},401);
  const user=await auth.json();
  if(!user.id||!user.email_confirmed_at||user.is_anonymous!==false)return out({code:"verified_email_required"},403);
  const access=await get("/rest/v1/rpc/vorvan_guide_access");
  if(!access.ok)return out({code:"verified_profile_required"},403);
  const info=await access.json();
  if(![1,2].includes(info.tier)||info.expires_at)return out({code:"no_purchase_needed"},409);
  const amount=info.pass_type==="starter_19"?19:info.pass_type==="renewal_29"?29:0;
  if(!amount||info.price!==amount)return out({code:"invalid_quote"},503);
  // When onboarding is complete, implement a server-created order in paise
  // and verify the provider callback + status before any paid transition.
  return out({live:gatewayConfiguration().live,provider:"PhonePe",pass_type:info.pass_type,
    currency:"INR",amount_paise:amount*100,gst_included:true,duration_hours:168,autopay:false});
 }catch{return out({code:"unavailable"},503)}
}
