import {checkout,gatewayConfiguration} from "../phonepe-checkout/handler.ts";
function assert(ok:unknown){if(!ok)throw Error("quote check failed")}
Deno.test("Only server quotes, no order or charge even with credentials configured",async()=>{
 const keys=["SUPABASE_URL","SUPABASE_ANON_KEY","PHONEPE_MERCHANT_ID","PHONEPE_SALT_KEY","PHONEPE_SALT_INDEX",
  "PHONEPE_CLIENT_ID","PHONEPE_CLIENT_SECRET","PHONEPE_CLIENT_VERSION"];
 const old=keys.map(k=>Deno.env.get(k)),original=globalThis.fetch;
 keys.forEach(k=>Deno.env.set(k,k==="SUPABASE_URL"?"https://test.invalid":"test-only"));
 const authorization="Bearer "+"x".repeat(64);
 const req=(body?:string)=>new Request("https://edge.invalid",{method:"POST",headers:{authorization},body});
 let price=19,tier=1,active=false,calls=0;
 globalThis.fetch=(async(url:RequestInfo|URL,options:RequestInit={})=>{
  assert(options.method===undefined&&new Headers(options.headers).get("authorization")===authorization);
  calls++;
  if(url==="https://test.invalid/auth/v1/user")return Response.json({id:"synthetic",email_confirmed_at:"verified",is_anonymous:false});
  assert(url==="https://test.invalid/rest/v1/rpc/vorvan_guide_access");
  return Response.json({price,pass_type:price===19?"starter_19":"renewal_29",tier,expires_at:active?"active":null});
 }) as typeof fetch;
 try{
  assert(gatewayConfiguration().version==="v2"&&!gatewayConfiguration().live);
  Deno.env.delete("PHONEPE_CLIENT_SECRET");assert(gatewayConfiguration().version==="legacy"&&!gatewayConfiguration().live);
  assert((await checkout(new Request("https://edge.invalid",{method:"POST"}))).status===401);
  assert((await checkout(req('{"amount":1,"test":true}'))).status===400&&calls===0);
  for(price of [19,29]){
   const out=await checkout(req()),q=await out.json();
   assert(out.ok&&q.amount_paise===price*100&&q.duration_hours===168&&!q.autopay&&q.gst_included&&q.live===false);
   assert(!JSON.stringify(q).includes("test-only"));
  }
  for(tier of [0,3])assert((await checkout(req())).status===409);
  tier=2;active=true;assert((await checkout(req())).status===409);
  assert(calls===10);
 }finally{
  globalThis.fetch=original;
  keys.forEach((k,i)=>old[i]===undefined?Deno.env.delete(k):Deno.env.set(k,old[i]!));
 }
});
