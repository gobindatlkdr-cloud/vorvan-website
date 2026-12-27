// Local interception only. No staff credentials or applicant data.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),site="https://test.invalid",token="s".repeat(128);
const user="00000000-0000-4000-8000-000000000001",id="00000000-0000-4000-8000-000000000002";
const enquiry={id,user_id:user,loan_category:"credit_card",enquiry_topic:"eligibility_question",
 loan_amount:100000,monthly_income:15000,employment_type:"salaried",city:"Test Town",pin_code:"700001",
 enquiry_consent:"manual_review_v1",updated_at:"2026-12-27T00:00:00Z",created_at:"2026-12-27T00:00:00Z",
 status:"received",profile:{user_id:user,full_name:"Sample User"}};
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const page=await b.newPage();
  page.setDefaultTimeout(6000);
  const errors=[];let records=[enquiry],calls=0;
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async r=>{
   const request=r.request(),url=new URL(request.url());
   if(url.origin===site){
    if(url.pathname==="/")return r.fulfill({contentType:"text/html",body:"<main></main>"});
    if(!["/assets/partner-link-policy.js","/assets/private-pdf.js","/assets/customer-admin-queue.js"].includes(url.pathname))return r.abort();
    return r.fulfill({path:path.join(root,url.pathname)});
   }
   calls++;
   if(request.headers().authorization!=="Bearer "+token)errors.push("missing staff authorization");
   if(url.pathname.endsWith("/rpc/vorvan_owner_guide_test")){
    const data=request.postDataJSON();
    assert.equal(data.applicant,user);
    assert.equal(data.enabled,[null,true,false][calls-4]);
    return r.fulfill({body:JSON.stringify(data.enabled?"2030-01-01T00:00:00Z":null),headers:{"content-type":"application/json","access-control-allow-origin":site}});
   }
   const items=url.pathname.endsWith("/enquiries")?records:url.pathname.endsWith("/reports")?[{id,user_id:user,created_at:enquiry.created_at}]:[enquiry.profile];
   return r.fulfill({json:{ok:true,owner_only:true,items},headers:{"access-control-allow-origin":site}});
  });
  await page.goto(site);
  await page.evaluate(async token=>{
   window.WebSocket=class{
    constructor(){window.socket=this;this.readyState=1;setTimeout(()=>this.onopen(),0)}
    send(msg){window.join=JSON.parse(msg)}
    close(){this.readyState=3}
   };
   const {mountCustomerOperations}=await import("/assets/customer-admin-queue.js");
   const root=document.querySelector("main");
   if(mountCustomerOperations(root,{role:"operator",accessToken:token}).ok)throw Error("operator access");
   window.mounted=mountCustomerOperations(root,{role:"owner",accessToken:token});
  },token);
  await page.getByText("₹1,00,000",{exact:true}).waitFor();
  await page.getByText("₹15,000",{exact:true}).waitFor();
  await page.getByText("Test Town · 700001",{exact:true}).waitFor();
  await page.getByText("Download private PDF").waitFor();
  assert.equal(calls,3);
  await page.getByLabel("Guide test applicant").selectOption(user);
  const toggle=page.getByRole("switch");
  await toggle.click();await page.getByText(/Test access until/).waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"),"true");
  await toggle.click();await page.getByText("Test access off.").waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"),"false");
  await page.locator("textarea").fill("Draft response");
  records=[{...enquiry,id:user,city:"New Town"},enquiry];
  await page.evaluate(()=>{
   if(!window.join.payload.config.private||!window.join.payload.access_token)throw Error("public realtime");
   window.socket.onmessage({data:JSON.stringify({topic:window.join.topic,event:"broadcast",payload:{event:"refresh"}})});
  });
  await page.getByText("New Town · 700001",{exact:true}).waitFor();
  assert.equal(await page.locator("textarea").last().inputValue(),"Draft response");
  assert(await page.evaluate(()=>{window.mounted.dispose();return !document.querySelector("main").textContent&&window.socket.readyState===3}));
  assert.deepEqual(errors,[]);
  console.log("PASS: restricted owner queue, per-applicant test grant and revoke, live enquiry signal, income, PIN, private report controls, draft retention and logout cleanup");
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
