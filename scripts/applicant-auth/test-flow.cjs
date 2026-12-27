// Exercise the real HTML, local SDK and form with synthetic responses. All requests are intercepted.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const site="https://applicant.invalid";
const api="https://kukfpsqujlutlgwndplh.supabase.co";
const email="applicant@invalid.example";
const user={id:"00000000-0000-4000-8000-000000000005",email,email_confirmed_at:"2026-12-26T00:00:00Z",is_anonymous:false};
const token="synthetic-browser-session";
async function exercise(browser,width){
 const page=await browser.newPage({viewport:{width,height:870},serviceWorkers:"block"});
 page.setDefaultTimeout(5000);
 const errors=[],sends=[],verifications=[],writes=[],enquiries=[],reports=[];
 const reportId="00000000-0000-4000-8000-000000000006";
 let score=750,testAccess=false,price=19,profile=null,confirmed=false,reads=0,throttle=true;
 page.on("pageerror",err=>errors.push(err.message));
 await page.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url()),pathname=url.pathname;
  const respond=(json,status=200)=>route.fulfill({json,status,headers:{
   "access-control-allow-origin":site,"access-control-expose-headers":"X-Supabase-Api-Version","x-supabase-api-version":"2024-01-01"
  }});
  try{
   if(url.origin===site){
    assert.match(pathname,/^\/(customer\.html|index\.html|solutions\.html|assets\/[a-zA-Z0-9./-]+)$/);
    return route.fulfill({path:path.join(root,pathname)});
   }
   assert.equal(url.origin,api);
   assert.match(req.headers().apikey,/^sb_publishable_/);
   const body=req.headers()["content-type"]==="application/pdf"?null:req.postDataJSON();
   if(pathname==="/auth/v1/otp"){
    assert.equal(req.method(),"POST");assert.equal(url.search,"");
    assert.equal(body.email,email);assert.equal(body.phone,undefined);
    if(throttle){throttle=false;return respond({code:"over_email_send_rate_limit",msg:"Wait"},429);}
    sends.push(body);return respond({});
   }
   if(pathname==="/auth/v1/verify"){
    assert.equal(url.search,"");assert.equal(body.email,email);assert.equal(body.type,"email");
    verifications.push(body);
    if(body.token!=="012345")return respond({code:"otp_expired",msg:"Invalid code"},403);
    return respond({user,access_token:token,refresh_token:"synthetic",expires_in:3600,token_type:"bearer"});
   }
   assert.equal(req.headers().authorization,"Bearer "+token);
   if(pathname==="/auth/v1/user")return respond({...user,email_confirmed_at:confirmed?user.email_confirmed_at:null});
   if(pathname==="/auth/v1/logout"){assert.equal(url.searchParams.get("scope"),"local");return respond({});}
   assert(confirmed);reads++;
   if(pathname==="/rest/v1/vorvan_customer_intake_profiles"){
    if(req.method()==="GET"){
     assert.equal(url.searchParams.get("user_id"),"eq."+user.id);
     return respond(profile?[profile]:[]);
    }
    writes.push(body);
    if(req.method()==="PATCH")assert.equal(url.searchParams.get("user_id"),"eq."+user.id);
    else assert.equal(req.method(),"POST");
    profile={...profile,...body};
    return respond([profile]);
   }
   const pass_type=price===19?"starter_19":"renewal_29";
   if(pathname==="/rest/v1/rpc/vorvan_partner_destination"||pathname==="/rest/v1/rpc/vorvan_my_partner_history")return respond([]);
   if(pathname==="/rest/v1/rpc/vorvan_report_quota")return respond([{used:6+reports.length}]);
   if(pathname==="/rest/v1/rpc/vorvan_my_guide"){
    return respond([{guide:{score,tier:!score?0:score<700?1:score<750?2:3,can_enquire:score>=700,pass_type,price,
     test_access:testAccess,expires_at:testAccess?new Date(Date.now()+7*86400000).toISOString():null,server_time:new Date().toISOString(),
     reports:reports.map(r=>({...r,review:r.score>=750||testAccess?r.review:null}))}}]);
   }
   if(pathname==="/functions/v1/phonepe-checkout"){
    assert.equal(req.method(),"POST");assert.equal(req.postData(),null);
    return respond({live:false,currency:"INR",gst_included:true,duration_hours:168,autopay:false,pass_type,amount_paise:price*100});
   }
   if(pathname==="/functions/v1/vyn-credit-review/"+reportId){
    assert.equal(req.method(),"DELETE");reports[0].pdf_deleted_at=new Date().toISOString();return respond({deleted:true});
   }
   if(pathname==="/functions/v1/vyn-credit-review"){
    assert.equal(req.headers()["x-report-consent"],"score_guide_v2");
    assert.equal(req.postDataBuffer().toString(),"%PDF-1.7 synthetic");
    const review={source:"gemini",facts:["Payment entry","High utilisation","Past dues"],explanations:["Check your history.","Compare limits.","Check dates."],steps:["Contact lender","Review statements","Check next update"]};
    score=[699,700,749,750][reports.length];
    const id=score===750?reportId:reportId.slice(0,-1)+reports.length;
    reports.unshift({review,score,factors:["High Credit Utilization"],id,created_at:new Date().toISOString()});
    return respond({id},201);
   }
   if(pathname==="/storage/v1/object/authenticated/credit-reports/"+user.id+"/"+reportId+".pdf")
    return route.fulfill({status:200,headers:{"access-control-allow-origin":site,"content-type":"application/pdf"},body:"%PDF-1.7 synthetic"});
   assert.equal(pathname,"/rest/v1/vorvan_customer_enquiries");
   if(req.method()==="POST"){
    assert.equal(body.user_id,user.id);assert.equal(body.enquiry_consent,"manual_review_v1");
    assert.equal(body.loan_amount,25000);assert.equal(body.monthly_income,12000);
    assert.equal(body.pin_code,"736135");assert.equal(body.city,"Sample Town");assert.equal(body.employment_type,"salaried");
    assert(!("status" in body));assert(!("staff_reply" in body));
    const entry={...body,id:"sample-case",status:"received",created_at:new Date().toISOString()};
    enquiries.unshift(entry);return respond([entry],201);
   }
   assert.equal(req.method(),"GET");assert.equal(url.searchParams.get("user_id"),"eq."+user.id);
   return respond(enquiries);
  }catch(error){errors.push(error.message);return route.abort()}
 });
 const button=name=>page.getByRole("button",{name});
 const code=page.locator('input[autocomplete="one-time-code"]');
 const address=page.locator('input[type="email"]');
 const phone=page.locator('input[type="tel"]');
 const enter=async value=>{await code.fill(value);await button(/Verify & continue/).click()};
 const send=async()=>{
  await address.fill(email);await button(/Send email OTP/).click();
  await code.waitFor();assert.equal(await code.getAttribute("maxlength"),"6");
  assert(await button(/Resend in/).isDisabled());
 };
 const noOverflow=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 try{
  await page.goto(site+"/customer.html?product=business#access_token=ignored&refresh_token=ignored");
  await address.waitFor();assert.equal(await phone.count(),0);assert.equal(reads,0);
  await address.fill(email);await button(/Send email OTP/).click();
  await page.getByText(/Too many attempts/).waitFor();assert.equal(await code.count(),0);
  await noOverflow();await send();await noOverflow();
  await button("Change email").click();await send();assert.equal(sends.length,1);
  await page.clock.install();
  await page.clock.fastForward(61000);
  await button("Resend code").click();await page.getByText(/Resend in/).waitFor();
  assert.equal(sends.length,2);
  await enter("1234");assert.equal(verifications.length,0);
  await enter("123456");await page.getByText(/Invalid or expired/).waitFor();
  assert.equal(await phone.count(),0);assert.equal(reads,0);
  await enter("012345");await page.getByText(/could not confirm/).waitFor();
  assert.equal(await phone.count(),0);assert.equal(reads,0);
  confirmed=true;await send();await enter("012345");await phone.waitFor();
  assert.equal(await address.inputValue(),email);assert(await address.isEditable()===false);
  assert(await phone.isEditable());assert(await phone.evaluate(x=>x.required));
  await noOverflow();
  const fields={"Applicant Full Name":"Sample Applicant","Father's Name":"Sample Parent",
   "Full Address":"20 Sample Street","Town / Village":"Sample Town","District":"Sample District",
   "Postal PIN Code":"736135","Occupation Details":"Sample employment",
   "Company / Employer Name":"Sample Employer","Designation / Post":"Sample Role"};
  for(const [name,value] of Object.entries(fields))await page.getByLabel(name,{exact:true}).fill(value);
  await phone.fill("9123456789");await button(/Submit Applicant/).click();assert.equal(writes.length,0);
  await page.locator("#applicant-data-consent").check();
  await phone.fill("1234567890");await button(/Submit Applicant/).click();assert.equal(writes.length,0);
  await phone.fill("+91 90000 00005");
  await button(/Submit Applicant/).click();
  await button("My details").waitFor();
  assert.equal(writes.length,1);
  assert.equal(await page.getByLabel("Product",{exact:true}).inputValue(),"business");
  await noOverflow();
  assert.equal(profile.user_id,user.id);assert.equal(profile.email,email);
  assert.equal(profile.phone,"9000000005");assert.equal(profile.consent_version,"contact_enquiry_v1_2026_11_11");
  assert.equal(profile.full_name,"Sample Applicant");assert.equal(profile.father_name,"Sample Parent");
  assert.equal(profile.address_line,"20 Sample Street");assert.equal(profile.work_category,"salaried");
  assert.equal(profile.employer_name,"Sample Employer");
  await button("My details").click();assert.equal(await phone.isEditable(),false);
  await phone.evaluate(x=>{x.value="9111111111"}); // A changed DOM must never cause a phone PATCH.
  await page.getByLabel("Occupation Details").fill("Updated test job");
  await button(/Save Updated/).click();await button("My details").waitFor();
  assert.equal(writes.length,2);
  for(const k of ["user_id","phone","email","consent_version"])assert(!(k in writes[1]));
  assert.equal(writes[1].work_details,"Updated test job");
  await button("Sign out").click();await address.waitFor();await send();await enter("012345");
  await button("My details").waitFor();assert.equal(writes.length,2);
  assert.equal(new URL(page.url()).pathname,"/customer.html");
  await noOverflow();
  const sameTab=await page.evaluate(()=>[localStorage.length,sessionStorage.length,sessionStorage.getItem("vorvan-applicant-return")]);
  assert.deepEqual(sameTab.slice(0,2),[0,1]);
  assert.deepEqual(Object.keys(JSON.parse(sameTab[2])).sort(),["token","until"]);
  for(const product of ["credit_card","short_term","business","education","personal"]){
   await page.goto(site+"/customer.html?product="+product);
   assert.equal(await page.getByLabel("Product",{exact:true}).inputValue(),product);
   await page.getByLabel(/Loan amount|Requested card limit/).fill("25000");
   await page.getByLabel(/Monthly income/).fill("12000");
   const before=enquiries.length;
   await button("Submit enquiry").click();assert.equal(enquiries.length,before);
   await page.locator("#cp-enquiry-agree").check();await button("Submit enquiry").click();
   await page.getByText(/Enquiry received/).waitFor();
   assert.equal(enquiries[0].loan_category,product);await noOverflow();
  }
  score=null;
  await button(/^Loan enquiry$/).click();
  await page.getByText(/No score yet/).waitFor();
  await page.getByRole("link",{name:"Request free manual review"}).waitFor();
  assert.equal(await button("Submit enquiry").count(),0);
  await button(/^CIBIL Guide$/).click();
  for(const next of [699,700,749,750]){
   await page.getByText(new RegExp((6+reports.length)+" of 10")).waitFor();
   await page.locator('input[type=file]').setInputFiles({name:"test.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.7 synthetic")});
   if(next===699){await button("Review my PDF").click();assert.equal(reports.length,0)}
   await page.locator("#cp-report-consent").check();await button("Review my PDF").click();
   await page.getByText(new RegExp(next+" · Enquiries")).waitFor();
   const modal=page.getByRole("dialog");
   if(next===750){assert.equal(await modal.count(),0);break}
   await modal.getByText("High Credit Utilization").waitFor();
   assert.equal(await page.getByText("High utilisation",{exact:true}).count(),0);
   await modal.getByText(new RegExp("₹"+price)).waitFor();
   assert.equal(await button("Skip & Continue").count(),Number(next>=700));
   await noOverflow();
   if(process.env.VORVAN_SCREEN_DIR)await page.screenshot({path:process.env.VORVAN_SCREEN_DIR+"/modal-"+next+"-"+width+".png"});
   await button("Unlock 7-Day Guide").click();
   await modal.getByText(/PhonePe payments are currently disabled/).waitFor();
   assert(await button("Payment unavailable").isDisabled());
   if(next===699){
    await button(/^Close$/).click();
    testAccess=true;await button("Refresh access").click();
    await page.getByText(/Owner test access/).waitFor();
    await page.getByText("High utilisation",{exact:true}).waitFor();
    await button(/^Loan enquiry$/).click();
    await page.getByText(/below 700/).waitFor();
    assert.equal(await button("Submit enquiry").count(),0);
    testAccess=false;price=29;
   }else{
    await button("Skip & Continue").click();
    await button("Submit enquiry").waitFor();
   }
   await button(/^CIBIL Guide$/).click();
  }
  await page.getByText("High utilisation").waitFor();await page.getByText(/Weekly limit reached/).waitFor();
  assert(await button("Review my PDF").isDisabled());await noOverflow();
  const [download]=await Promise.all([page.waitForEvent("download"),button("Download my private PDF").click()]);
  assert(download.suggestedFilename().endsWith(".pdf"));
  if(process.env.VORVAN_SCREEN_DIR)await page.screenshot({path:process.env.VORVAN_SCREEN_DIR+"/review-"+width+".png",fullPage:true});
  page.once("dialog",dialog=>dialog.accept());
  await button("Delete My Uploaded PDF").click();
  await page.getByText(/Original PDF deleted. The score/).waitFor();
  assert.equal(await button("Download my private PDF").count(),0);
  await button("Sign out").click();await address.waitFor();assert(!(await page.locator("body").innerText()).includes(email));
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  assert.deepEqual(errors,[]);
  console.log("PASS: inline OTP, unconfirmed user rejected, consent, one-time mobile, edit, product deep links, five enquiries, missing score, 699/700/749/750, owner test, both quotes, deletion, private download, limit and logout at "+width+"px");
 }catch(e){console.error(errors,await page.locator(".cp-feedback").allTextContents());throw e}
 finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{for(const w of [390,1280])await exercise(browser,w)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
