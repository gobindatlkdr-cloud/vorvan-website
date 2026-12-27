// Intercept every request. No email, password change or login reaches a provider.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const path=require("node:path");
const base=path.resolve(__dirname,"../.."),site="https://admin.invalid";
const company="admin@vorvan.co.in",samplePassword="fixture-only-value";
async function exercise(browser,width,variant){
 const page=await browser.newPage({viewport:{width,height:880},serviceWorkers:"block"});
 const errors=[];
 let updates=0,emails=0,roleChecks=0,logouts=0;
 const account={id:"fake-owner",email:company,email_confirmed_at:"verified",is_anonymous:false,
  factors:[{id:"fake-factor",factor_type:"totp",status:variant==="incomplete"?"unverified":"verified"}]};
 page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(4500);
 await page.route("**/*",async route=>{
  try{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.origin===site){
    if(!["/admin.html","/assets/admin.js","/assets/admin.css","/assets/favicon.svg"].includes(p))return route.abort();
    return route.fulfill({path:path.join(base,p)});
   }
   assert.equal(url.origin,"https://kukfpsqujlutlgwndplh.supabase.co");
   const send=(json,status=200)=>route.fulfill({json,status,headers:{"access-control-allow-origin":site}});
   const data=req.postDataJSON(),auth=req.headers().authorization;
   if(p==="/auth/v1/otp"){
    assert.deepEqual(data,{email:company,create_user:false});assert(!auth);emails++;
    if(variant==="limited")return send({error_code:"over_email_send_rate_limit"},429);
    return send({});
   }
   if(p==="/auth/v1/verify"){
    assert.equal(data.type,"email");assert.equal(data.email,company);assert(!auth);
    if(data.token!==(width===390?"01234567":"012345"))return send({error_code:"otp_expired"},403);
    return send({access_token:"synthetic-first"});
   }
   if(p==="/auth/v1/token"){
    assert.equal(data.email,company);assert.equal(url.search,"?grant_type=password");
    assert.equal(data.password,samplePassword);
    return send({access_token:"synthetic-first"});
   }
   if(p==="/auth/v1/user"&&req.method()==="GET"){
    assert.equal(auth,"Bearer synthetic-first");return send(account);
   }
   if(p==="/auth/v1/factors/fake-factor/challenge"){
    assert.equal(auth,"Bearer synthetic-first");return send({id:"sample-challenge"});
   }
   if(p==="/auth/v1/factors/fake-factor/verify"){
    assert.equal(auth,"Bearer synthetic-first");
    assert.equal(data.challenge_id,"sample-challenge");
    return data.code==="054321"?send({access_token:"synthetic-second"}):send({error_code:"mfa_verification_failed"},422);
   }
   if(p==="/functions/v1/admin-console/overview"){
    assert.equal(auth,"Bearer synthetic-second");roleChecks++;
    return send({ok:true,role:variant==="denied"?"operator":"owner",tasks:[],modules:[]});
   }
   if(p==="/auth/v1/user"&&req.method()==="PUT"){
    assert.equal(variant,"reset");assert.equal(roleChecks,1);assert.equal(auth,"Bearer synthetic-second");
    assert.deepEqual(data,{password:samplePassword});updates++;return send(account);
   }
   if(p==="/auth/v1/logout"){logouts++;return send({})}
   throw Error("Unexpected endpoint "+p);
  }catch(e){errors.push(e.message);return route.abort()}
 });
 const $=id=>page.locator("#"+id);
 const shown=async id=>$(id).waitFor({state:"visible"});
 const click=async id=>$(id).click();
 const submit=async id=>$(id).locator('button[type="submit"]').click();
 try{
  await page.goto(site+"/admin.html");
  assert.equal(await $("signup-open").count(),0);
  await click("forgot-open");
  await shown("send-email-code");assert.equal(emails,0);
  await click("send-email-code");
  if(variant==="limited"){
   await page.getByText(/Too many requests/).waitFor();assert(await $("send-email-code").isDisabled());
   assert(!await $("email-code-form").isVisible());return;
  }
  await shown("email-code");assert.equal(emails,1);assert(await $("send-email-code").isDisabled());
  await $("email-code").fill("000000");await submit("email-code-form");
  await page.getByText(/could not be verified/).waitFor();
  assert(!await $("password-view").isVisible());
  await $("email-code").fill(width===390?"01234567":"012345");await submit("email-code-form");
  if(variant==="incomplete"){
   await page.getByText(/Password reset requires/).waitFor();
   assert(!await $("mfa-setup").isVisible());assert.equal(roleChecks,0);return;
  }
  await shown("mfa-code");assert(!await $("mfa-pending-help").isVisible());
  await $("mfa-code").fill("000000");await submit("mfa-form");
  await page.getByText(/Verification failed/).waitFor();
  assert.equal(roleChecks,0);assert(!await $("password-view").isVisible());
  await $("mfa-code").fill("054321");await submit("mfa-form");
  if(variant==="denied"){await page.getByText(/Owner verification failed/).waitFor();return}
  await shown("new-password");assert.equal(roleChecks,1);assert(!await $("dashboard-view").isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await $("new-password").fill(samplePassword);await $("new-confirm").fill("different-value");
  await submit("password-form");await page.getByText(/do not match/).waitFor();assert.equal(updates,0);
  await $("new-confirm").fill(samplePassword);await submit("password-form");
  await page.getByText(/Admin password updated/).waitFor();
  assert.equal(updates,1);assert.equal(await $("new-password").inputValue(),"");
  await $("password").fill(samplePassword);await submit("signin-form");
  await shown("mfa-code");assert(!await $("dashboard-view").isVisible());
  await $("mfa-code").fill("054321");await submit("mfa-form");
  await shown("dashboard-view");assert.equal(roleChecks,2);assert.equal(logouts,1);
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
 }finally{
  if(variant!=="reset")assert.equal(updates,0);
  await page.close();
  assert.deepEqual(errors,[]);
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const [w,v] of [[390,"reset"],[1280,"reset"],[390,"denied"],[390,"incomplete"],[390,"limited"]]){
   await exercise(browser,w,v);console.log("PASS",w,v);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
