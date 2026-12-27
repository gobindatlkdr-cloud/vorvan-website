import {applicationUrl,partnerHost,allowedReply} from "./partner-link-policy.js";
import {AuthClient} from "./vendor/supabase-auth-2.121.0.js";
import {downloadReport} from "./private-pdf.js";
const products=[
 ["personal","Personal Loan"],["business","Business Loan"],["education","Education Loan"],
 ["short_term","Short-Term / Instant Micro Loan"],["credit_card","Credit Cards"]
];
const productLabel=id=>products.find(([value])=>value===id)?.[1];
const params=new URLSearchParams(location.search);
const chosen=productLabel(params.get("product"))?params.get("product"):null;
const destination=chosen?"loans":params.get("view")==="guide"?"guide":"home";
const money=value=>"₹"+Number(value).toLocaleString("en-IN");
const accessKey="vorvan-applicant-return";
let resumedToken="",accessUntil=0;
function clearReturn(){try{sessionStorage.removeItem(accessKey)}catch{}}
function allowReturn(session){
 // A short, tab-only handoff for catalog links. Never persist refresh tokens, profiles or reports.
 accessUntil=Math.min(Date.now()+600000,session.expires_at*1000);
 try{sessionStorage.setItem(accessKey,JSON.stringify({token:session.access_token,until:accessUntil}))}catch{}
}
const API="https://kukfpsqujlutlgwndplh.supabase.co";
const PUB="sb_publishable_6KyGNqt8CGNlE8vCBdtalA_Ayhfo-Rj";
// Use the standalone Supabase Auth SDK. No session sharing with Admin or URL callbacks.
const supabase={auth:new AuthClient({
 url:API+"/auth/v1",headers:{apikey:PUB},storageKey:"vorvan-applicant",
 persistSession:false,detectSessionInUrl:false,autoRefreshToken:false
})};
// Existing verified-email contact policy. The mobile-specific version requires a phone JWT.
const CONSENT="contact_enquiry_v1_2026_11_11";
const PROFILE_COLS="user_id,full_name,father_name,phone,email,address_line,locality,district,state_name,postal_code,work_category,work_details,employment_subtype,employer_name,department_name,designation,business_type,business_name,consent_version,consent_accepted_at";
const root=document.getElementById("customer-portal");
const state={user:null,profile:null,enquiries:[],phase:"login",view:destination,
 email:"",lastRecipient:"",resendAt:0,busy:false,selectedCategory:chosen};
const show=(tag,text="",cls="")=>{
 const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;
};
const add=(node,...children)=>{node.append(...children);return node};
const button=(name,fn,cls="cp-button")=>{
 const n=show("button",name,cls);n.type="button";n.addEventListener("click",fn);return n;
};
const feedback=show("p","","cp-feedback");feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");
const notice=(s)=>show("p",s,"cp-note");
const picker=(label,options)=>{
 const select=show("select");select.setAttribute("aria-label",label);
 for(const [value,name] of options){const option=show("option",name);option.value=value;select.append(option)}
 if(options.length)select.value=options[0][0];return select;
};
const field=(label,control)=>add(show("label","","cp-field"),show("span",label),control);
function input(type,placeholder,maxLength=120){
 const x=show("input");x.type=type;x.placeholder=placeholder;x.maxLength=maxLength;
 x.autocomplete=type==="email"?"email":type==="tel"?"tel":"off";return x;
}
let resendTimer;
function busy(yes){
 state.busy=yes;
 root.setAttribute("aria-busy",String(yes));
 for(const b of root.querySelectorAll("button:not(.cp-resend)")){
  if(yes&&!b.disabled){b.disabled=true;b.dataset.busy="1"}
  if(!yes&&b.dataset.busy){b.disabled=false;delete b.dataset.busy}
 }
 if(yes)explain("");
}
function explain(message){feedback.textContent=message}
function fail(err,defaultText="Unable to complete this action."){
 const code=String(err?.code||"");
 if(err?.status===429||/rate_limit/.test(code))explain("Too many attempts. Please wait before trying again.");
 else if(/otp_expired|invalid_otp|invalid_credentials/.test(code)||(state.email&&err?.status===403))explain("Invalid or expired code. Enter the latest code from your email or request a new one.");
 else if(code==="23505")explain("Your profile already exists. Sign out and sign back in to load it.");
 else if(code==="42501")explain("Security rules prevented saving. Contact support if this continues.");
 else if(code==="auth_required"||err?.status===401)explain("Your session expired. Please sign out and sign in again.");
 else explain(defaultText);
}
async function access(){
 if(resumedToken){
  if(!state.user||Date.now()>=accessUntil)throw {code:"auth_required"};
  return resumedToken;
 }
 // Read the current in-memory session for every request, including after a token refresh.
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!state.user||!session?.access_token||session.user.id!==state.user.id)throw {code:"auth_required"};
 return session.access_token;
}
async function request(url,method="GET",payload=null){
 const headers={apikey:PUB,authorization:"Bearer "+await access(),
  "content-type":"application/json",accept:"application/json"};
 if(payload!==null)headers.prefer="return=representation";
 const res=await fetch(API+url,{method,headers,cache:"no-store",
  body:payload===null?undefined:JSON.stringify(payload)});
 const data=await res.json().catch(()=>null);
 if(!res.ok)throw {code:data?.code,status:res.status};
 if(!Array.isArray(data))throw {code:"invalid_response"};
 return data;
}
function sessionClear(){
 state.user=null;state.profile=null;state.enquiries=[];
 state.phase="login";state.view=destination;state.email="";state.lastRecipient="";state.resendAt=0;
 clearReturn();resumedToken="";accessUntil=0;state.selectedCategory=chosen;
}
async function requestLogin(rawEmail){
 if(state.busy)return;
 const email=rawEmail.trim().toLowerCase();
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
  explain("Enter a valid email address.");return;
 }
 if(state.lastRecipient===email&&Date.now()<state.resendAt){
  state.email=email;draw();explain("Use the code already sent to this address.");return;
 }
 busy(true);explain("Requesting a code…");
 try{
  const {error}=await supabase.auth.signInWithOtp({email});
  if(error)throw error;
  state.email=email;state.lastRecipient=email;state.resendAt=Date.now()+60000;
  draw();
 }catch(err){fail(err,"We could not send a code. Check your email address and try again.");}
 finally{busy(false)}
}
async function verifyCode(rawCode){
 if(state.busy||!state.email)return;
 const email=state.email,token=rawCode.trim();
 if(!/^[0-9]{6}$/.test(token)){explain("Enter all six digits from your email.");return;}
 busy(true);explain("Verifying your code…");
 let signedIn=false;
 try{
  const {data,error}=await supabase.auth.verifyOtp({email,token,type:'email'});
  if(error)throw error;
  if(!data?.session?.access_token)throw {code:"no_session"};
  signedIn=true;
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user?.id||user.id!==data.session.user?.id||user.is_anonymous||
     !user.email_confirmed_at||user.email?.toLowerCase()!==email.toLowerCase()){
   throw {code:"unverified_email"};
  }
  await enterAccount(user);
  allowReturn(data.session);
 }catch(err){
  if(signedIn){
   sessionClear();draw();
   await supabase.auth.signOut({scope:"local"}).catch(()=>{});
   explain("We could not confirm your account or load your details. Please sign in again.");
  }else fail(err,"We could not verify that code. Try the latest code in your inbox.");
 }finally{busy(false)}
}
async function enterAccount(user){
 state.user={id:user.id,email:user.email};
 const profiles=await request("/rest/v1/vorvan_customer_intake_profiles?user_id=eq."+
  encodeURIComponent(user.id)+"&select="+PROFILE_COLS+"&limit=1");
 state.profile=profiles[0]||null;
 if(state.profile&&state.profile.user_id!==user.id)throw {code:"invalid_profile"};
 state.email="";state.lastRecipient="";state.resendAt=0;
 state.phase=state.profile?"dashboard":"profile";
 draw();window.scrollTo(0,0);
 if(state.profile){
  try{await loadEnquiries()}catch{explain("Open My enquiries to refresh your requests.")}
 }
}
async function start(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(accessKey)||"null");
  if(saved?.until>Date.now()&&saved.until<=Date.now()+600000&&typeof saved.token==="string"){
   const {data:{user},error}=await supabase.auth.getUser(saved.token);
   if(!error&&user?.id&&user.email_confirmed_at&&!user.is_anonymous){
    resumedToken=saved.token;accessUntil=saved.until;
    await enterAccount(user);return;
   }
  }
 }catch{/* No valid handoff. Prompt for a new OTP. */}
 sessionClear();draw();
}
async function loadEnquiries(){
 if(!state.user)return;
 const user=state.user;
 const data=await request("/rest/v1/vorvan_customer_enquiries?user_id=eq."+
  encodeURIComponent(user.id)+"&select=id,loan_category,enquiry_topic,loan_amount,monthly_income,employment_type,city,pin_code,message,status,staff_reply,created_at,updated_at&order=created_at.desc&limit=30");
 if(state.user===user)state.enquiries=data;
}
async function logout(){
 if(state.busy)return;
 const token=resumedToken;
 sessionClear();draw();busy(true);
 try{
  if(token)await fetch(API+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:PUB,authorization:"Bearer "+token}});
  else await supabase.auth.signOut({scope:"local"});
 }catch{explain("Signed out on this page. Please close this tab.")}
 finally{busy(false)}
}
function loginScreen(area){
 area.classList.add("cp-auth-screen");
 const header=show("div","","cp-login-header");
 if(chosen||destination==="guide")header.append(show("span",chosen?productLabel(chosen):"Credit report & guide","cp-kicker"));
 const form=show("form","","cp-form cp-login-form");
 const submit=show("button","","cp-button");submit.type="submit";
 if(!state.email){
  header.append(show("h2","Sign in with email"),
   show("p","We’ll email you a six-digit code. Enter it here to open your applicant profile."));
  const email=input("email","you@example.com",254);
  email.required=true;email.autocapitalize="none";email.spellcheck=false;
  submit.textContent="Send email OTP →";
  form.append(field("Email address",email),submit);
  form.addEventListener("submit",e=>{e.preventDefault();requestLogin(email.value)});
 }else{
  header.append(show("h2","Check your inbox"),
   show("p","Enter the six-digit code sent to "+state.email+". Check your spam folder if you don’t see it."));
  const code=input("text","6-digit OTP",6);
  code.inputMode="numeric";code.pattern="[0-9]{6}";code.autocomplete="one-time-code";code.required=true;
  submit.textContent="Verify & continue →";
  form.append(field("Email OTP",code),submit);
  form.addEventListener("submit",e=>{e.preventDefault();verifyCode(code.value)});
  const resend=button("Resend code",()=>requestLogin(state.email),"cp-link cp-resend");
  const edit=button("Change email",()=>{
   const previous=state.email;
   state.email="";draw();
   const email=root.querySelector('input[type="email"]');email.value=previous;email.focus();
  },"cp-link");
  const updateTimer=()=>{
   const seconds=Math.ceil((state.resendAt-Date.now())/1000);
   resend.disabled=seconds>0;
   resend.textContent=seconds>0?"Resend in "+seconds+"s":"Resend code";
   if(seconds>0)resendTimer=setTimeout(updateTimer,1000);
  };
  updateTimer();
  form.append(add(show("div","","cp-login-actions"),edit,resend));
 }
 area.append(header,form,feedback,notice("Keep this code private. VORVAN staff will never ask for it."));
}
function profileScreen(area){
 if(!state.user)return;
 area.append(add(show("div","","cp-panel-head"),
  show("span","STEP 02 · EMAIL VERIFIED","cp-eyebrow"),
  show("h3",state.profile?"Update Applicant Details":"Applicant Details Form"),
  show("p",state.profile?"Your mobile number is fixed. Contact support if you need to correct it.":
   "Enter your Indian mobile number for contact only. Check it carefully before submitting. You can enter it only once.")));
 const form=show("form","","cp-form cp-profile-form");
 const previous=state.profile||{};
 const textField=(caption,placeholder,max=100,value="")=>{
  const x=input("text",placeholder,max);x.value=value||"";x.required=true;x.minLength=2;
  return [field(caption,x),x];
 };
 const [nameWrap,name]=textField("Applicant Full Name","Full name",100,previous.full_name);
 const [fatherWrap,father]=textField("Father's Name","Father's full name",100,previous.father_name);
 const [addressWrap,address]=textField("Full Address","House/road/village or locality",200,previous.address_line);
 address.minLength=6;
 const [localWrap,locality]=textField("Town / Village","Town or village",80,previous.locality);
 const [districtWrap,district]=textField("District","District",80,previous.district);
 const [stateWrap,stateName]=textField("State","State",80,previous.state_name||"West Bengal");
 const pin=input("text","6-digit PIN",6);pin.inputMode="numeric";pin.required=true;pin.pattern="[1-9][0-9]{5}";pin.value=previous.postal_code||"";
 const email=input("email","",254);email.value=state.user.email;email.readOnly=true;
 const phone=input("tel","10-digit mobile number",16);
 phone.autocomplete="tel-national";phone.inputMode="tel";phone.required=true;
 phone.value=previous.phone||"";phone.readOnly=Boolean(state.profile);
 const mobile=add(show("div","","cp-phone-input"),show("span","+91","cp-country-code"),phone);
 // Accept a pasted +91 prefix as well as ten national digits. The DB stores only the latter.
 const mobileDigits=()=>phone.value.replace(/[\s-]/g,"").replace(/^\+91/,"");
 phone.addEventListener("blur",()=>{
  if(!phone.readOnly&&/^[6-9][0-9]{9}$/.test(mobileDigits()))phone.value=mobileDigits();
 });
 phone.addEventListener("input",()=>phone.setCustomValidity(""));
 const work=picker("Occupation type",[
  ["salaried","Salaried"],["self_employed","Business / Self-employed"],
  ["student","Student"],["homemaker","Homemaker"],["other","Other"]
 ]);work.value=previous.work_category||"salaried";
 const detailsInput=input("text","Brief role / profession (no salary amount)",160);
 detailsInput.minLength=3;detailsInput.required=true;detailsInput.value=previous.work_details||"";
 const employment=picker("Salaried job type",[
  ["private_company","Private Company"],["central_government","Central Government"],
  ["state_government","State Government"],["public_sector","Public Sector / PSU"],
  ["other_salaried","Other Salaried"]
 ]);employment.value=previous.employment_subtype||"private_company";
 const company=input("text","Company / employer name",140);company.value=previous.employer_name||"";
 const department=input("text","Government department",140);department.value=previous.department_name||"";
 const designation=input("text","Job title / designation",100);designation.value=previous.designation||"";
 const businessType=picker("Business category",[
  ["retail","Retail"],["services","Services"],["manufacturing","Manufacturing"],
  ["trading","Trading / Wholesale"],["professional","Professional / Freelance"],
  ["agriculture","Agriculture"],["other_business","Other Business"]
 ]);businessType.value=previous.business_type||"retail";
 const businessName=input("text","Business / firm name",140);businessName.value=previous.business_name||"";
 const salariedFields=show("div","","cp-dynamic-work");
 const companyWrap=field("Company / Employer Name",company);
 const deptWrap=field("Government Department",department);
 salariedFields.append(field("Select salaried category",employment),companyWrap,deptWrap,
   field("Designation / Post",designation));
 const businessFields=show("div","","cp-dynamic-work");
 businessFields.append(field("Type of Business",businessType),field("Business / Firm Name",businessName));
 const updateWork=()=>{
  const salaried=work.value==="salaried",biz=work.value==="self_employed";
  salariedFields.hidden=!salaried;businessFields.hidden=!biz;
  const gov=["central_government","state_government"].includes(employment.value);
  companyWrap.hidden=!salaried||gov;deptWrap.hidden=!salaried||!gov;
  company.required=salaried&&!gov;department.required=salaried&&gov;
  designation.required=salaried;businessName.required=biz;
  company.disabled=!company.required;department.disabled=!department.required;
  designation.disabled=!salaried;employment.disabled=!salaried;
  for(const e of [businessType,businessName])e.disabled=!biz;
 };
 work.addEventListener("change",updateWork);employment.addEventListener("change",updateWork);
 form.append(field("Verified email address",email),field("Mobile number (required)",mobile),
  nameWrap,fatherWrap,addressWrap,localWrap,districtWrap,stateWrap,field("Postal PIN Code",pin),
  field("Employment / Applicant Category",work),field("Occupation Details",detailsInput),
  salariedFields,businessFields);
 updateWork();
 const consent=show("input");consent.type="checkbox";consent.id="applicant-data-consent";
 consent.required=!state.profile;
 if(!state.profile){
  const label=show("label","I agree that VORVAN PRIVATE LIMITED may store my verified email address, contact mobile number, full name, father's name, address and occupation details to manage my account and respond through My enquiries or support@vorvan.co.in. Sending a loan enquiry and uploading a credit report each require separate consent.");
  label.setAttribute("for","applicant-data-consent");
  form.append(add(show("div","","cp-consent"),consent,label));
 }
 const submit=show("button",state.profile?"Save Updated Details →":"Submit Applicant Details →","cp-button");
 submit.type="submit";form.append(submit);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(state.busy)return;
  if(!state.profile&&!consent.checked){explain("Please accept the applicant contact-data consent.");return;}
  const phoneDigits=mobileDigits();
  if(!state.profile&&!/^[6-9][0-9]{9}$/.test(phoneDigits)){
   phone.setCustomValidity("Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.");
   phone.reportValidity();return;
  }
  const payload={
   full_name:name.value.trim(),father_name:father.value.trim(),
   address_line:address.value.trim(),locality:locality.value.trim(),district:district.value.trim(),
   state_name:stateName.value.trim(),postal_code:pin.value.trim(),
   work_category:work.value,work_details:detailsInput.value.trim(),
   employment_subtype:work.value==="salaried"?employment.value:null,
   employer_name:work.value==="salaried"&&!["central_government","state_government"].includes(employment.value)?company.value.trim():null,
   department_name:work.value==="salaried"&&["central_government","state_government"].includes(employment.value)?department.value.trim():null,
   designation:work.value==="salaried"?designation.value.trim():null,
   business_type:work.value==="self_employed"?businessType.value:null,
   business_name:work.value==="self_employed"?businessName.value.trim():null
  };
  const profileText=[payload.full_name,payload.father_name,payload.address_line,payload.locality,
   payload.district,payload.state_name,payload.work_details,
   payload.employer_name,payload.department_name,payload.designation,payload.business_name]
    .filter(Boolean);
  if(!/^[1-9][0-9]{5}$/.test(payload.postal_code)||profileText.some(x=>/[<>\x00-\x1f]/.test(x))||
    payload.full_name.length<2||payload.father_name.length<2||payload.address_line.length<6||
    [locality,district,stateName,company,department,designation,businessName].some(x=>x.required&&x.value.trim().length<2)||
    payload.work_details.length<3||!form.checkValidity()){
    explain("Complete the applicant fields correctly. Do not include sensitive identifiers.");return;
  }
  busy(true);
  try{
   let result;
   if(state.profile){
    result=await request("/rest/v1/vorvan_customer_intake_profiles?user_id=eq."+
      encodeURIComponent(state.user.id)+"&select="+PROFILE_COLS,"PATCH",payload);
   }else{
    // The server-verified email binds this row to the JWT. Mobile is insert-only contact data.
    result=await request("/rest/v1/vorvan_customer_intake_profiles?select="+PROFILE_COLS,
      "POST",{...payload,user_id:state.user.id,
       phone:phoneDigits,email:state.user.email,consent_version:CONSENT});
   }
   if(result.length!==1||result[0].user_id!==state.user.id)throw {code:"profile_save_failed"};
   state.profile=result[0];state.phase="dashboard";state.view=previous.user_id?"home":destination;
   draw();window.scrollTo(0,0);explain("Applicant details saved. You can now explore the guide or send an enquiry.");
  }catch(err){fail(err,"Unable to save Applicant Details. No loan enquiry was sent.");}
  finally{busy(false)}
 });
 const actions=show("div","","cp-login-actions");
 if(state.profile)actions.append(button("Back to dashboard",()=>{state.view="home";state.phase="dashboard";draw()},"cp-link"));
 actions.append(button("Sign out",logout,"cp-link"));
 area.append(form,feedback,actions,notice("We use these details to manage your profile and respond to your enquiries. Email support@vorvan.co.in to request a correction or deletion."));
}

function supportLink(){
 const a=show("a","support@vorvan.co.in","cp-link");
 a.href="mailto:support@vorvan.co.in";return a;
}
function partnerSlot(parent,select){
 const slot=show("div","","cp-handoff");slot.setAttribute("aria-live","polite");
 parent.append(slot);
 let current=0;
 async function check(){
  const key=select.value,serial=++current,user=state.user;
  const active=()=>slot.isConnected&&state.user===user&&serial===current&&key===select.value;
  const address="/rest/v1/rpc/vorvan_partner_destination";
  slot.replaceChildren(show("p","Checking direct application availability…"));
  if(!productLabel(key)){slot.replaceChildren();return}
  try{
   const [item]=await request(address,"POST",{product:key});
   if(!active())return;
   if(!item){
    slot.replaceChildren(show("p","No direct application link is available for "+productLabel(key)+" yet. You can still send a free enquiry to VORVAN."));return;
   }
   if(item.category!==key||!partnerHost(item.destination_host)||!Number.isSafeInteger(item.revision))throw Error();
   const feedback=show("p","","cp-feedback");feedback.setAttribute("role","status");
   const go=button("Continue to Lender Application ↗",async()=>{
    if(!active()||state.busy||go.disabled)return;
    go.disabled=true;feedback.textContent="Confirming the current destination…";
    try{
     const [fresh]=await request(address,"POST",{product:key,expected_revision:item.revision});
     if(!active())return;
     const url=applicationUrl(fresh?.application_url);
     if(!url||fresh.category!==key||fresh.revision!==item.revision||fresh.destination_host!==item.destination_host||
        url.hostname!==item.destination_host)throw Error();
     // Keep the provider's corporate URL intact. No applicant details or session in the link.
     const anchor=document.createElement("a");
     anchor.href=url.href;anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";anchor.target="_self";
     feedback.textContent="Opening "+url.hostname+"…";anchor.click();
    }catch{
     if(active())slot.replaceChildren(show("p","This link or your access has changed. Refresh to check availability."),button("Check again",()=>draw(),"cp-link"));
    }
   });
   slot.replaceChildren(show("span","DIRECT APPLICATION","cp-kicker"),
    show("h4",productLabel(key)+" · "+item.destination_host),
    show("p","You’re leaving VORVAN for an RBI-regulated lending partner. VORVAN PRIVATE LIMITED facilitates this introduction. The lender’s terms and privacy policy apply, and the lender decides approval."),
    go,show("small","We record the product, destination domain and time in My enquiries. We don’t send your contact details, score or PDF to the lender. Complete the application on the lender’s site."),feedback);
  }catch{
   if(active())slot.replaceChildren(show("p","Direct application unavailable. Refresh to check your access or contact support."),supportLink());
  }
 }
 select.addEventListener("change",check);check();
}
function partnerHistory(parent){
 const user=state.user;
 const list=show("div","","cp-requests");
 parent.append(list);
 request("/rest/v1/rpc/vorvan_my_partner_history").then(rows=>{
  if(!list.isConnected||user!==state.user||!rows.length)return;
  list.append(show("h4","Direct lender links"),notice("These entries record the latest link request for each product. Only the lender can confirm submission, status and approval."));
  for(const row of rows){
   if(!productLabel(row.category)||!partnerHost(row.destination_host))continue;
   list.append(add(show("article","","cp-request-card"),show("span","LINK REQUESTED","cp-kicker"),
    show("h4",productLabel(row.category)),show("p",row.destination_host+" · "+displayDate(row.requested_at)),
    button("View product",()=>{state.selectedCategory=row.category;state.view="loans";draw()},"cp-link")));
  }
 }).catch(()=>{if(list.isConnected)list.append(notice("Could not load lender link history. Refresh my enquiries to try again."))});
}
function homePanel(area,g){
 const group=show("div","","cp-guide-grid");
 const apply=add(show("article","","cp-guide-card cp-intake-tile"),
  show("span","LOANS & CARDS","cp-kicker"),show("h3","What do you need?"),
  show("p","Choose your product to see direct application options or send a free enquiry."));
 const select=picker("Choose a product",products);
 select.value=state.selectedCategory||"personal";
 apply.append(field("Product",select));
 select.addEventListener("change",()=>{state.selectedCategory=select.value});
 if(g.can_enquire&&g.score>=700)partnerSlot(apply,select);
 apply.append(button(g.can_enquire?"Open enquiry form":"Apply / Check Eligibility",()=>{
  state.selectedCategory=select.value;state.view="loans";draw();
 }));
 const report=add(show("article","","cp-guide-card cp-intake-tile"),
  show("span","VYN · CREDIT GUIDE","cp-kicker"),show("h3","Understand your credit report"),
  show("p","Check the score on your PDF for free. See your guide options and manage your uploads."),
  button("Open CIBIL Guide",()=>{state.view="guide";draw()}));
 group.append(apply,report);area.append(group,notice("All enquiries are free. Only lenders decide eligibility and approval."));
}
function loanPanel(area){
 area.append(add(show("div","","cp-panel-head"),show("span","APPLY OR ENQUIRE","cp-eyebrow"),
  show("h3","Loan & credit card enquiry"),
  show("p","Loan & Credit Card applications are reviewed by our team and facilitated through RBI-regulated Bank & NBFC partners.")));
 const form=show("form","","cp-form cp-enquiry-form");
 const product=picker("Product",products);
 product.value=state.selectedCategory||"personal";
 const amount=input("text","Amount in rupees",10),income=input("text","Monthly income in rupees",9);
 amount.inputMode=income.inputMode="numeric";
 amount.pattern="[1-9][0-9]{0,9}";income.pattern="0|[1-9][0-9]{0,8}";
 const amountField=field("Loan amount (₹)",amount);
 const updateProduct=()=>{
  amountField.firstElementChild.textContent=product.value==="credit_card"?"Requested card limit (₹)":"Loan amount (₹)";
  state.selectedCategory=product.value;
 };
 updateProduct();product.addEventListener("change",updateProduct);
 const work=picker("Employment type",[["salaried","Salaried"],["self_employed","Business / Self-employed"],["student","Student"],["homemaker","Homemaker"],["other","Other"]]);
 work.value=state.profile.work_category;
 const city=input("text","City or town",80),pin=input("text","6-digit PIN",6);
 city.value=state.profile.locality||"";city.minLength=2;
 pin.value=state.profile.postal_code||"";pin.inputMode="numeric";pin.pattern="[1-9][0-9]{5}";
 for(const x of [product,amount,income,work,city,pin])x.required=true;
 const consent=show("input");consent.type="checkbox";consent.id="cp-enquiry-agree";consent.required=true;
 const label=show("label","I ask VORVAN to save my enquiry and profile details, review my requirements and reply through My enquiries or support@vorvan.co.in. I understand this is a non-binding enquiry. I will confirm separately before my details are sent to a lender.");
 label.htmlFor=consent.id;
 const send=show("button","Submit enquiry →","cp-button");send.type="submit";
 const choice=field("Product",product);
 choice.classList.add("cp-product-choice");area.append(choice);
 partnerSlot(area,product);
 form.append(show("h4","Optional VORVAN enquiry"),show("p","Use this form for team assistance. A direct application does not require a VORVAN enquiry."),amountField,field("Monthly income (₹)",income),field("Employment type",work),
  field("City / town",city),field("PIN code",pin),add(show("div","","cp-consent"),consent,label),send);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(state.busy||!form.reportValidity()||!consent.checked)return;
  if(city.value.trim().length<2||/[<>\x00-\x1f]/.test(city.value)){explain("Enter a valid city or town.");return;}
  busy(true);
  try{
   const payload={user_id:state.user.id,loan_category:product.value,enquiry_topic:"eligibility_question",
    loan_amount:Number(amount.value),monthly_income:Number(income.value),employment_type:work.value,
    city:city.value.trim(),pin_code:pin.value,enquiry_consent:"manual_review_v1"};
   const [saved]=await request("/rest/v1/vorvan_customer_enquiries?select=id,loan_category,enquiry_topic,loan_amount,city,pin_code,status,created_at",
    "POST",payload);
   if(!saved?.id)throw {code:"not_saved"};
   state.view="requests";state.selectedCategory=null;
   state.enquiries=[saved,...state.enquiries];
   history.replaceState(null,"",location.pathname);
   draw();window.scrollTo(0,0);
   explain("Enquiry received. Reference "+saved.id+". Track your team review here.");
  }catch(err){fail(err,"We could not confirm submission. Check My enquiries before trying again.");}
  finally{busy(false)}
 });
 area.append(form,notice("This form starts a team review. The lender makes the final decision. There is no enquiry fee."));
}
const guidanceLabel="Educational Credit Awareness & Self-Improvement Guidance";
const blocked="Your current score is below 700. Most banks and NBFCs require a 700+ score for unsecured loans. Use the 7-Day AI Guide to identify issues and improve your score first.";
const optional="You are eligible to submit a loan enquiry! However, boosting your score to 750+ can unlock lower interest rates and better bank offers. Unlock the 7-Day AI Guide if you'd like a step-by-step improvement plan.";
const feeNotice="One-time payment for 7 days access. No automatic recurring charges (No AutoPay).";
const limits="700 is VORVAN’s enquiry threshold. Lenders set their own criteria. A guide cannot unlock a loan, guarantee a score increase or remove accurate records.";
const priceLine=g=>(g.pass_type==="renewal_29"?"Renewal":"Starter pass")+" · "+money(g.price)+" (incl. GST) for 7 days";
const displayDate=s=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST";
let expiryTimer,accessDeadline=0;
function manualHelp(){
 const contact=show("a","Request free manual review","cp-link");
 contact.href="mailto:support@vorvan.co.in?subject=Free%20manual%20review";
 return add(show("div","","cp-help"),contact,notice("Contact support@vorvan.co.in if the score is missing or incorrect. Do not email reports, passwords, OTPs or ID numbers."));
}
function scorePanel(area,g){
 const summary=show("article","","cp-score-card");
 const score=Number.isInteger(g.score)?String(g.score):"No score yet";
 const status=g.can_enquire?"Enquiries open":"Enquiries on hold";
 summary.append(show("span","SCORE FROM YOUR PDF","cp-kicker"),show("h3",score+" · "+status));
 if(!g.tier)summary.append(show("p","A readable score is required before regular loan or credit card enquiries. Upload your own report or request free manual review."));
 else if(g.tier===1)summary.append(show("p",blocked));
 else summary.append(show("p",g.tier===3?"Your review and guide are free for this report.":"Your loan enquiry is free. The 7-Day AI Guide is optional."));
 summary.append(notice(limits));
 if(!g.can_enquire)summary.append(manualHelp());
 if(state.view!=="guide")summary.append(button(g.tier?"View CIBIL Guide":"Upload credit report PDF",()=>{state.view="guide";draw()},"cp-button cp-secondary"));
 else if(g.can_enquire)summary.append(button("Continue to Loan Enquiry",()=>{state.view="loans";draw()},"cp-button cp-secondary"));
 area.append(summary);
 if(state.view==="guide"&&g.can_enquire&&g.score>=700){
  const select=picker("Application product",products);
  select.value=state.selectedCategory||"personal";
  select.addEventListener("change",()=>{state.selectedCategory=select.value});
  summary.append(field("Application product",select));partnerSlot(summary,select);
 }
}
function teasers(entry){
 const list=show("ul","","cp-factors");
 for(const factor of entry.factors||[])list.append(show("li",factor));
 if(!list.children.length)list.append(show("li","No specific negative factor identified in the readable text."));
 return list;
}
function showPass(area,g,entry){
 if(![1,2].includes(g.tier)||g.expires_at||entry.review||!area.isConnected)return;
 const modal=show("dialog","","cp-pass");
 modal.setAttribute("aria-labelledby","cp-pass-title");
 const title=show("h3","7-Day AI Guide");title.id="cp-pass-title";
 const actions=show("div","","cp-actions");
 const status=show("p","","cp-feedback");status.setAttribute("role","status");
 const policy=show("a","Refund & Cancellation Policy","cp-link");policy.href="refund-policy.html";policy.target="_blank";policy.rel="noopener";
 const unlock=button("Unlock 7-Day Guide",async()=>{
  unlock.disabled=true;status.textContent="Checking your pass price…";
  try{
   const response=await fetch(API+"/functions/v1/phonepe-checkout",{method:"POST",cache:"no-store",
    headers:{apikey:PUB,authorization:"Bearer "+await access()},signal:AbortSignal.timeout(12000)});
   const quote=await response.json();
   if(!response.ok||quote.live!==false||quote.autopay!==false||quote.pass_type!==g.pass_type||
    quote.amount_paise!==g.price*100||quote.currency!=="INR"||quote.duration_hours!==168||!quote.gst_included)throw Error();
   title.textContent="7-Day AI Guide · Checkout";
   status.textContent="PhonePe payments are currently disabled. No money has been taken. You can close this window.";
   unlock.textContent="Payment unavailable";
  }catch{status.textContent="Could not confirm this quote. Close and refresh access. No payment was taken.";unlock.disabled=false}
 });
 actions.append(unlock);
 if(g.tier===2)actions.append(button("Skip & Continue to Loan Enquiry",()=>{modal.close();state.view="loans";draw()},"cp-button cp-secondary"));
 actions.append(button("Close",()=>modal.close(),"cp-link"));
 modal.append(show("span","YOUR SCORE · "+g.score,"cp-kicker"),title,show("p",g.tier===1?blocked:optional),
  teasers(entry),show("p","Unlock the detailed breakdown and daily plan for this report and eligible re-uploads."),
  show("strong",priceLine(g),"cp-price"),show("p",feeNotice),notice(guidanceLabel+". "+limits),policy,status,actions);
 modal.addEventListener("close",()=>modal.remove(),{once:true});area.append(modal);modal.showModal();
}
function reviewCard(entry,expanded,g){
 const box=show("details","","cp-report");box.open=expanded;
 const review=entry.review;
 box.append(show("summary",(entry.score?"Score "+entry.score:"Earlier review")+" · "+displayDate(entry.created_at)));
 if(review){
  box.append(show("h4",guidanceLabel),notice(review.source==="gemini"?
   "Vyn AI review based on your uploaded PDF. No direct bureau pull. Check the original before acting.":
   "AI was unavailable. This educational checklist uses only recognised patterns in the PDF. No direct bureau pull."));
  for(const [i,title] of ["Repayment history","Credit utilisation","Overdue & days past due (DPD)"].entries()){
   box.append(show("h4",title),show("strong",review.facts[i]),show("p",review.explanations[i]));
  }
  const plan=show("ol");
  const steps=["Match the report date and accounts against your records.",review.steps[0],
   "List upcoming due dates and set payment reminders.",review.steps[1],
   "Compare the balances and credit limits against recent statements.",review.steps[2],
   "Track unresolved issues. Raise inaccuracies with the lender or bureau and keep the reference number."];
  steps.forEach((step,i)=>plan.append(add(show("li"),show("strong","Day "+(i+1)+" · "),show("span",step))));
  box.append(show("h4","Your 7-day plan"),plan,notice("Some entries may be missing or misread. "+limits));
 }else{
  box.append(teasers(entry),notice("Detailed review and daily plan locked. "+priceLine(g)+"."));
  if([1,2].includes(g.tier)&&entry.id===g.reports[0]?.id)box.append(button("View 7-Day Guide options",()=>showPass(box,g,g.reports[0])));
 }
 if(entry.pdf_deleted_at)box.append(notice("Original PDF deleted. The score and review are retained."));
 else box.append(add(show("div","","cp-actions"),button("Download my private PDF",async()=>{
  const user=state.user;busy(true);
  try{await downloadReport(API,PUB,await access(),user.id,entry.id,()=>state.user===user)}
  catch{explain("Could not download your PDF. Sign in again and retry.")}
  finally{busy(false)}
 },"cp-button cp-secondary"),button("Delete My Uploaded PDF",async()=>{
  if(state.busy||!window.confirm("Permanently delete this original PDF? The extracted score, review, enquiry rule and weekly usage will remain. See Privacy for full erasure requests."))return;
  busy(true);
  try{
   const r=await fetch(API+"/functions/v1/vyn-credit-review/"+encodeURIComponent(entry.id),{method:"DELETE",cache:"no-store",
    headers:{apikey:PUB,authorization:"Bearer "+await access()},signal:AbortSignal.timeout(30000)});
   if(!r.ok||!(await r.json()).deleted)throw Error();
   draw();explain("Original PDF deleted.");
  }catch{explain("Deletion could not be confirmed. Refresh access and retry or contact support.")}
  finally{busy(false)}
 },"cp-link")));
 return box;
}
async function guidePanel(area,g,newId){
 area.append(add(show("div","","cp-panel-head"),show("span","CIBIL GUIDE · "+guidanceLabel,"cp-eyebrow"),
  show("h3","Upload your credit report PDF"),
  show("p","Choose your own unlocked, text-based PDF with a labelled credit score (up to 5 MB and 80 pages). Scans cannot be read. Never enter a PDF password here."),
  show("p","Score checks and rechecks are free. Below 750, a 7-day pass covers detailed guidance and updated plans. ₹19 first time, ₹29 to renew, including GST. No AutoPay. Live payments are off.")));
 if(g.expires_at)area.append(show("p",(g.test_access?"Owner test access · no charge":"Active guide pass")+" until "+displayDate(g.expires_at),"cp-quota"));
 area.append(button("Refresh access",()=>draw(),"cp-link"));
 const quota=show("p","Checking your weekly allowance…","cp-quota");
 const form=show("form","","cp-form cp-upload");
 const pdf=show("input");pdf.type="file";pdf.accept="application/pdf,.pdf";pdf.required=true;
 const consent=show("input");consent.type="checkbox";consent.id="cp-report-consent";consent.required=true;
 const label=show("label","I am 18 or older and this is my report. I consent to private storage and review by VORVAN’s MFA-verified owner. Vyn reads the score for enquiry routing and the report for guidance. Only predefined patterns go to Google Gemini. No PDF, identity, score or exact financial figures are sent to Gemini.");
 label.htmlFor=consent.id;
 const send=show("button","Review my PDF →","cp-button");send.type="submit";send.disabled=true;
 const policy=show("a","Privacy & deletion requests","cp-link");policy.href="privacy.html";policy.target="_blank";policy.rel="noopener noreferrer";
 const progress=show("p","","cp-feedback");progress.setAttribute("role","status");
 form.append(quota,field("Your credit report PDF",pdf),add(show("div","","cp-consent"),consent,label),policy,send,progress);
 async function refreshQuota(){
  try{
   const [usage]=await request("/rest/v1/rpc/vorvan_report_quota");
   if(!usage||!Number.isInteger(usage.used))throw Error();
   quota.textContent=usage.used+" of 10 weekly reviews used · Resets Monday at midnight IST";
   send.disabled=usage.used>=10;pdf.disabled=send.disabled;
   if(send.disabled)quota.textContent+=" · Weekly limit reached";
  }catch{send.disabled=true;quota.textContent="Could not load your allowance. Reopen CIBIL Guide or sign in again."}
 }
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(state.busy||send.disabled||!consent.checked)return;
  const file=pdf.files[0];
  if(!file||file.size>5242880||!file.size||!/\.pdf$/i.test(file.name)){
   progress.textContent="Choose a PDF up to 5 MB.";return;
  }
  busy(true);send.disabled=true;delete send.dataset.busy;
  progress.textContent="Reading your private report. Keep this page open…";
  try{
   const response=await fetch(API+"/functions/v1/vyn-credit-review",{method:"POST",cache:"no-store",
    headers:{apikey:PUB,authorization:"Bearer "+await access(),"content-type":"application/pdf","x-report-consent":"score_guide_v2"},
    body:file,signal:AbortSignal.timeout(65000)});
   const result=await response.json();
   if(!response.ok||!result.id)throw {code:result.code,status:response.status};
   if(area.isConnected)draw(result.id);
  }catch(err){
   progress.textContent=({weekly_limit:"You’ve used all 10 slots this week. Try again on Monday.",
    invalid_pdf:"Choose a valid PDF up to 5 MB.",
    unreadable_pdf:"Choose an unlocked, text-based credit report or request free manual review.",
    score_unclear:"We could not identify a single current score. Try a different report or request free manual review. Your last readable score is unchanged.",
    storage_failed:"The private upload failed. Check your remaining slots and contact support.",
    auth_required:"Please sign out and sign in again.",login_required:"Sign in again to upload."
   })[err.code]||"We could not confirm the review. Check recent reviews before trying again.";
   await refreshQuota();
  }finally{busy(false)}
 });
 area.append(form,notice("One weekly slot is reserved per accepted PDF even if processing later fails. Review your score before acting. You can delete the original PDF below."));
 if(g.can_enquire)area.append(manualHelp());
 const history=show("div","","cp-history");
 if(g.reports.length)history.append(show("h3","Your reviews"));
 for(const [i,item] of g.reports.entries())history.append(reviewCard(item,i===0,g));
 if(g.reports.length===30){
  let page=1;
  const older=button("Show older reports",async()=>{
   older.disabled=true;
   try{
    const [{guide:more}]=await request("/rest/v1/rpc/vorvan_my_guide?page_number="+page);
    if(!area.isConnected)return;
    if(g.expires_at!==more.expires_at||g.reports[0]?.id!==more.latest_id){draw();return}
    for(const item of more.reports)history.insertBefore(reviewCard(item,false,g),older);
    if(more.reports.length<30)older.remove();
    page++;
   }catch{explain("Could not load older reports. Refresh access and try again.")}
   finally{older.disabled=false}
  },"cp-link");
  history.append(older);
 }
 area.append(history);
 if(newId&&newId===g.reports[0]?.id){
  (g.can_enquire?area:history).scrollIntoView({block:"start"});
  showPass(area,g,g.reports[0]);
 }
 await refreshQuota();
}
async function loadRoute(area,newId){
 const user=state.user;
 area.append(notice("Checking your latest report…"));
 try{
  const [{guide:g}]=await request("/rest/v1/rpc/vorvan_my_guide");
  if(!area.isConnected||state.user!==user)return;
  if(!g||!Array.isArray(g.reports)||![0,1,2,3].includes(g.tier))throw Error();
  area.replaceChildren();
  scorePanel(area,g);
  if(state.view==="home")homePanel(area,g);
  else if(state.view==="loans"&&g.can_enquire&&g.score>=700)loanPanel(area);
  else if(state.view==="guide"){
   if(g.expires_at){
    const delay=Date.parse(g.expires_at)-Date.parse(g.server_time);
    if(!(delay>0))throw Error();
    accessDeadline=Date.now()+delay;
    expiryTimer=setTimeout(()=>draw(),delay+100);
   }
   await guidePanel(area,g,newId);
  }
 }catch{
  if(area.isConnected)area.replaceChildren(notice("Could not confirm your score and access. Please try again."),manualHelp(),button("Retry",()=>draw()));
 }
}
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden&&accessDeadline&&Date.now()>=accessDeadline)draw();
});


function requestsPanel(area){
 area.append(add(show("div","","cp-panel-head"),show("span","YOUR ENQUIRIES","cp-eyebrow"),
  show("h3","Track your enquiries"),show("p","VORVAN replies here and through its official support email. Never send a report, password or OTP by email.")));
 const refresh=button("Refresh my enquiries",async()=>{
  try{await loadEnquiries();draw();explain("Enquiry statuses refreshed.");}catch(e){fail(e,"Could not refresh enquiries.");}
 },"cp-button cp-secondary");
 area.append(supportLink(),refresh);
 partnerHistory(area);
 if(!state.enquiries.length){area.append(notice("No VORVAN enquiries yet. Direct lender applications are separate."));return;}
 const items=show("div","","cp-requests");
 for(const q of state.enquiries){
  const category=productLabel(q.loan_category)||"Loan enquiry";
  const x=add(show("article","","cp-request-card"),show("span",category+" · "+q.status.replaceAll("_"," "),"cp-kicker"),
    show("h4",q.loan_amount?money(q.loan_amount)+" requested · "+q.city+" "+q.pin_code:q.enquiry_topic.replaceAll("_"," ")),
    show("p",q.message||"No additional message"),show("small","Reference: "+q.id+" · "+new Date(q.created_at).toLocaleDateString()));
  if(q.staff_reply)x.append(add(show("div","","cp-staff-response"),show("strong","VORVAN manual response"),show("p",allowedReply(q.staff_reply)?q.staff_reply:"Please contact support@vorvan.co.in for this update.")));
  items.append(x);
 }
 area.append(items);
}
function dashboard(area,newId){
 const top=show("div","","cp-session");
 top.append(add(show("div"),show("span","VERIFIED EMAIL · APPLICANT PROFILE SAVED","cp-kicker"),
   show("h3","Welcome, "+state.profile.full_name),show("p",state.user.email+" · Updates in My enquiries")));
 top.append(button("Sign out",logout,"cp-button cp-secondary"));
 area.append(top);
 const nav=show("nav","","cp-tabs");nav.setAttribute("aria-label","Customer journey");
 const tabs=[["home","Dashboard"],["loans","Loan enquiry"],["guide","CIBIL Guide"],["requests","My enquiries"],["profile","My details"]];
 for(const [id,name] of tabs){
  const x=button(name,()=>{if(!state.busy){state.view=id;if(id==="profile")state.phase="profile";draw()}},"cp-tab"+(state.view===id?" is-active":""));
  if(state.view===id)x.setAttribute("aria-current","page");nav.append(x);
 }
 area.append(nav);
 const section=show("section","","cp-journey-panel");
 if(state.view==="requests")requestsPanel(section);
 else loadRoute(section,newId);
 area.append(section);
}
function draw(newId){
 clearTimeout(expiryTimer);accessDeadline=0;
 if(!root)return;
 clearTimeout(resendTimer);explain("");
 document.body.classList.toggle("cp-authenticated",state.phase!=="login");
 root.replaceChildren();
 const area=show("div","","cp-app-inner");
 if(state.phase==="login")loginScreen(area);
 else if(state.phase==="profile")profileScreen(area);
 else dashboard(area,newId);
 if(!area.contains(feedback))area.append(feedback);
 root.append(area);
 if(state.phase==="login"&&state.email)root.querySelector('[autocomplete="one-time-code"]').focus();
}
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
start();
