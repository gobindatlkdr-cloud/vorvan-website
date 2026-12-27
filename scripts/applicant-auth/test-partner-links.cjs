// All traffic is intercepted. Use synthetic identities and a reserved example domain.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),site="https://vorvan.invalid";
const products=["personal","business","education","short_term","credit_card"];
const account={id:"fixture-owner",email:"admin@vorvan.co.in",email_confirmed_at:"ok",factors:[{id:"fixture-factor",factor_type:"totp",status:"verified"}]};
const applicant={id:"fixture-applicant",email:"example@invalid.example",email_confirmed_at:"ok",is_anonymous:false};
const destination=key=>"https://apply.example.org/"+key+"?source=corporate&plan=one";
async function run(browser,width){
 const page=await browser.newPage({viewport:{width,height:920},serviceWorkers:"block"});
 const errors=[],requests=[],outbound=[],saved=[];
 const rows=products.map(category=>({category,revision:0,application_url:null}));
 let score=700,role="owner",stale=false,visits=[];
 const shot=async name=>{if(process.env.VORVAN_SCREEN_DIR)await page.screenshot({path:process.env.VORVAN_SCREEN_DIR+"/"+name+"-"+width+".png"})};
 const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
 page.setDefaultTimeout(6000);
 page.on("pageerror",err=>errors.push(err.message));
 page.on("dialog",d=>d.accept());
 await page.route("**/*",async route=>{
  try{
   const req=route.request(),url=new URL(req.url()),p=url.pathname,h=req.headers();
   if(url.origin===site){
    if(!/^\/(solutions\.html|customer\.html|admin\.html|assets\/[A-Za-z0-9./-]+)$/.test(p))return route.abort();
    return route.fulfill({path:path.join(root,p)});
   }
   if(url.hostname==="apply.example.org"){
    assert(!h.authorization&&!h.apikey&&!h.referer&&!req.postData());
    assert.equal(req.method(),"GET");outbound.push(req.url());
    return route.fulfill({body:"Lender fixture",contentType:"text/html"});
   }
   assert.equal(url.origin,"https://kukfpsqujlutlgwndplh.supabase.co");
   const send=(json,status=200)=>route.fulfill({json,status,headers:{"access-control-allow-origin":site}});
   if(p==="/auth/v1/token")return send({access_token:"first"});
   if(p==="/auth/v1/user")return send(h.authorization==="Bearer first"?account:applicant);
   if(p==="/auth/v1/factors/fixture-factor/challenge")return send({id:"fixture"});
   if(p==="/auth/v1/factors/fixture-factor/verify")return send({access_token:"second"});
   if(p==="/functions/v1/admin-console/overview"){assert.equal(h.authorization,"Bearer second");return send({role,tasks:[],modules:[]})}
   if(p==="/rest/v1/vorvan_partner_product_links"){
    assert.equal(h.authorization,"Bearer second");assert.equal(role,"owner");
    if(req.method()==="GET")return send(rows);
    assert.equal(req.method(),"PATCH");
    const row=rows.find(x=>"eq."+x.category===url.searchParams.get("category"));
    assert.equal("eq."+row.revision,url.searchParams.get("revision"));
    const body=req.postDataJSON();assert.deepEqual(Object.keys(body),["application_url"]);
    saved.push(row.category);row.revision++;row.application_url=body.application_url;
    return send([row]);
   }
   assert.equal(h.authorization,"Bearer applicant");
   if(p==="/rest/v1/vorvan_customer_intake_profiles")return send([{user_id:applicant.id,email:applicant.email,full_name:"Sample Applicant",work_category:"student"}]);
   if(p==="/rest/v1/vorvan_customer_enquiries")return send([]);
   if(p==="/rest/v1/rpc/vorvan_my_guide")return send([{guide:{score,tier:score===null?0:score<700?1:score<750?2:3,can_enquire:score>=700,reports:[]}}]);
   if(p==="/rest/v1/rpc/vorvan_my_partner_history")return send(visits);
   if(p==="/rest/v1/rpc/vorvan_report_quota")return send([{used:1}]);
   if(p==="/rest/v1/rpc/vorvan_partner_destination"){
    assert.equal(req.method(),"POST");
    const body=req.postDataJSON(),opening=body.expected_revision!==undefined;
    assert.deepEqual(Object.keys(body).sort(),opening?["expected_revision","product"]:["product"]);
    requests.push(body.product);
    const row=rows.find(x=>x.category===body.product);
    if(score<700)return send({code:"42501"},403);
    if(!row?.application_url||opening&&(stale||body.expected_revision!==row.revision))return send([]);
    const destination_host="apply.example.org";
    if(opening)visits=[{category:row.category,destination_host,requested_at:new Date().toISOString()}];
    return send([{...row,destination_host,application_url:opening?row.application_url:null}]);
   }
   throw Error("Unexpected service path "+p);
  }catch(e){errors.push(e.message);return route.abort()}
 });
 const $=s=>page.locator(s), btn=name=>page.getByRole("button",{name,exact:true});
 async function signIn(){
  await page.goto(site+"/admin.html");
  await $("#password").fill("sample-password-fixture");
  await $("#signin-form button").click();await $("#mfa-code").fill("111111");await $("#mfa-form button").click();
  await $("#dashboard-view").waitFor();
 }
 try{
  role="operator";await signIn();assert(await $("#product-links-tab").isHidden());
  role="owner";await signIn();await $("#product-links-tab").click();
  await page.getByText("0 of 5 active").waitFor();
  const fill=async (key,value)=>{await $("#pl-"+key).fill(value);await $("#pl-"+key).press("Enter")};
  for(const unsafe of ["http://apply.example.org","https://wa.me/9000000000","https://user@apply.example.org","https://localhost/apply"]){
   await fill("personal",unsafe);await page.getByText(/Enter a direct public HTTPS URL/).waitFor();
  }
  assert.equal(saved.length,0);
  for(const key of products)await fill(key,destination(key));
  await page.getByText("5 of 5 active").waitFor();await fit();await shot("manager");
  assert.deepEqual(saved,products);
  await $(".pl-row").first().getByText("Remove").click();
  await page.getByText("4 of 5 active").waitFor();assert.equal(rows[0].application_url,null);
  await page.goto(site+"/solutions.html");
  await page.evaluate(()=>sessionStorage.setItem("vorvan-applicant-return",JSON.stringify({token:"applicant",until:Date.now()+500000})));
  await $('a.vv-apply[href="customer.html?product=personal"]').click();
  await page.getByText(/No direct application link/).waitFor();
  const go=btn("Continue to Lender Application ↗");
  assert.equal(await go.count(),0);await btn("Submit enquiry →").waitFor();
  const picker=page.getByLabel("Product",{exact:true});
  for(const key of products.slice(1)){
   await picker.selectOption(key);await go.waitFor();assert.equal(requests.at(-1),key);
  }
  await picker.selectOption("business");await go.waitFor();
  await page.getByText(/VORVAN PRIVATE LIMITED facilitates this introduction/).waitFor();
  await fit();await $(".cp-handoff").scrollIntoViewIfNeeded();await shot("applicant");
  stale=true;await go.click();await btn("Check again").waitFor();assert.equal(outbound.length,0);
  stale=false;await btn("Check again").click();await go.waitFor();
  score=699;await go.click();await btn("Check again").waitFor();assert.equal(outbound.length,0);
  for(const blocked of [null,699]){
   score=blocked;const before=requests.length;
   await page.goto(site+"/customer.html?product=business");await page.getByText(/Enquiries on hold/).waitFor();
   assert.equal(await go.count(),0);assert.equal(requests.length,before);
  }
  score=700;await page.goto(site+"/customer.html?product=education");
  await go.click();await page.waitForURL(destination("education"));
  assert.deepEqual(outbound,[destination("education")]);
  score=750;await page.goto(site+"/customer.html?product=credit_card");
  await go.waitFor();await btn("My enquiries").click();
  await page.getByText("LINK REQUESTED").waitFor();await page.getByText(/Only the lender can confirm submission/).waitFor();
  await btn("View product").click();await go.waitFor();assert.equal(await picker.inputValue(),"education");
  await btn("CIBIL Guide").click();await go.waitFor();
  await btn("Dashboard").click();await go.waitFor();
  assert.deepEqual(errors,[]);console.log("PASS",width,"owner-only manager, five products, no WhatsApp, score gate, stale destination, no referrer or PII, history");
 }catch(e){console.error(errors);throw e}finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{for(const width of [390,1280])await run(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
