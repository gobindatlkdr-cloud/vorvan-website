import {AuthClient} from "./vendor/supabase-auth-2.121.0.js";
import {ROADMAP,ISSUES} from "./customer-journey-engine.js";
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
 if(chosen||destination==="guide")header.append(show("span",chosen?productLabel(chosen):"Free credit report review","cp-kicker"));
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
  const label=show("label","I agree that VORVAN PRIVATE LIMITED may store my verified email address, contact mobile number, full name, father's name, address and occupation details to manage my account and respond to enquiries. Sending a loan enquiry and uploading a credit report each require separate consent.");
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
 area.append(form,feedback,actions,notice("We use these details to manage your profile and respond to your enquiries. Email legal@vorvan.co.in to request a correction or deletion."));
}

function homePanel(area){
 const group=show("div","","cp-guide-grid");
 const apply=add(show("article","","cp-guide-card cp-intake-tile"),
  show("span","LOANS & CARDS","cp-kicker"),show("h3","What do you need?"),
  show("p","Choose a product and share your requirements with our team."));
 const select=picker("Choose a product",products);
 select.value=state.selectedCategory||"personal";
 apply.append(field("Product",select),button("Apply / Check Eligibility",()=>{
  state.selectedCategory=select.value;state.view="loans";draw();
 }));
 const report=add(show("article","","cp-guide-card cp-intake-tile"),
  show("span","VYN · FREE REVIEW","cp-kicker"),show("h3","Understand your credit report"),
  show("p","Get a plain-language review of payment history, card usage and past dues. No bureau lookup."),
  button("Upload Credit Report PDF for Free AI Review",()=>{state.view="guide";draw()}));
 group.append(apply,report);area.append(group,notice("You can send an enquiry without uploading a report. Only lenders decide eligibility and approval."));
}
function loanPanel(area){
 area.append(add(show("div","","cp-panel-head"),show("span","MANUAL REVIEW","cp-eyebrow"),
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
 const label=show("label","I ask VORVAN to save my enquiry and profile details, review my requirements and contact me about this product. I understand this is a non-binding enquiry. I will confirm separately before my details are sent to a lender.");
 label.htmlFor=consent.id;
 const send=show("button","Submit enquiry →","cp-button");send.type="submit";
 form.append(field("Product",product),amountField,field("Monthly income (₹)",income),field("Employment type",work),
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
 area.append(form,notice("This form starts a team review. The lender makes the final decision. No fee or credit report is required."));
}
function reviewCard(entry,expanded){
 const box=show("details","","cp-report");box.open=expanded;
 const review=entry.review;
 const ai=review.source==="gemini";
 box.append(show("summary",(ai?"Vyn AI review":"Credit guide")+" · "+new Date(entry.created_at).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"})),
  notice(ai?"AI educational guidance based on your uploaded PDF. No direct bureau pull. Check the original before acting.":"Vyn AI was unavailable. This educational checklist uses the entries we recognised in your PDF. No direct bureau pull."));
 for(const [i,title] of ["Repayment history","Credit utilisation","Overdue & days past due (DPD)"].entries()){
  box.append(show("h4",title),show("strong",review.facts[i]),show("p",review.explanations[i]));
 }
 const plan=show("ol");
 for(const step of review.steps)plan.append(show("li",step));
 box.append(show("h4","Your step-by-step plan"),plan,notice("Some entries may be missing or misread. No score increase or credit approval is guaranteed."),
  button("Download my private PDF",async()=>{
   const user=state.user;busy(true);
   try{await downloadReport(API,PUB,await access(),user.id,entry.id,()=>state.user===user)}
   catch{explain("Could not download your PDF. Sign in again and retry.")}
   finally{busy(false)}
  },"cp-button cp-secondary"));
 return box;
}
function guidePanel(area){
 area.append(add(show("div","","cp-panel-head"),show("span","CIBIL GUIDE · FREE","cp-eyebrow"),
  show("h3","Upload Credit Report PDF for Free AI Review"),
  show("p","Use your own text-based report from Paytm, PhonePe, OneScore or a credit bureau. Choose an unlocked PDF, up to 5 MB and 80 pages. Scans cannot be read. Never enter a PDF password here.")));
 const quota=show("p","Checking your weekly allowance…","cp-quota");
 const form=show("form","","cp-form cp-upload");
 const pdf=show("input");pdf.type="file";pdf.accept="application/pdf,.pdf";pdf.required=true;
 const consent=show("input");consent.type="checkbox";consent.id="cp-report-consent";consent.required=true;
 const label=show("label","I am 18 or older. This is my own report. I consent to VORVAN storing the PDF and review privately and allowing its MFA-verified owner to review them. Vyn sends only predefined credit patterns to Google Gemini for educational guidance. No PDF, identity or exact financial figures are sent to Gemini.");
 label.htmlFor=consent.id;
 const send=show("button","Review my PDF for free →","cp-button");send.type="submit";send.disabled=true;
 const policy=show("a","Privacy & deletion requests","cp-link");policy.href="privacy.html";policy.target="_blank";policy.rel="noopener noreferrer";
 const history=show("div","","cp-history");
 const progress=show("p","","cp-feedback");progress.setAttribute("role","status");
 form.append(quota,field("Your credit report PDF",pdf),add(show("div","","cp-consent"),consent,label),policy,send,progress);
 const user=state.user;
 async function refresh(){
  try{
   const [[usage],reports]=await Promise.all([request("/rest/v1/rpc/vorvan_report_quota"),request(
    "/rest/v1/vorvan_credit_reports?select=id,created_at,review&user_id=eq."+encodeURIComponent(user.id)+"&order=created_at.desc&limit=30")]);
   if(!usage||!Number.isInteger(usage.used))throw Error();
   quota.textContent=usage.used+" of 10 weekly reviews used · Resets Monday at midnight IST";
   send.disabled=usage.used>=10;pdf.disabled=send.disabled;
   if(send.disabled)quota.textContent+=" · Weekly limit reached";
   history.replaceChildren();
   if(reports.length)history.append(show("h3","Recent reviews"));
   for(const [i,item] of reports.entries())history.append(reviewCard(item,i===0));
  }catch{
   send.disabled=true;quota.textContent="Could not load your allowance. Reopen CIBIL Guide or sign in again.";
  }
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
    headers:{apikey:PUB,authorization:"Bearer "+await access(),"content-type":"application/pdf","x-report-consent":"pdf_review_v1"},
    body:file,signal:AbortSignal.timeout(65000)});
   const result=await response.json();
   if(!response.ok||!result.id)throw {code:result.code,status:response.status};
   pdf.value="";consent.checked=false;
   progress.textContent=result.review.source==="gemini"?"Your free Vyn AI review is ready below.":"AI is unavailable. Your PDF-based guide is ready below.";
   history.replaceChildren(reviewCard({...result,created_at:new Date()},true));
  }catch(err){
   progress.textContent=({weekly_limit:"You’ve used all 10 slots this week. Try again on Monday.",
    invalid_pdf:"Choose a valid PDF up to 5 MB.",
    unreadable_pdf:"No supported credit data could be read. Choose an unlocked, text-based credit report with payment history, utilisation or overdue figures.",
    storage_failed:"The private upload failed. Check your remaining slots and contact support.",
    auth_required:"Please sign out and sign in again.",login_required:"Sign in again to upload."
   })[err.code]||"We could not confirm the review. Check recent reviews before trying again.";
  }finally{await refresh();busy(false)}
 });
 area.append(form,history,notice("One slot is reserved when a readable upload is accepted, even if processing later fails. Use the original PDF to verify any findings."));
 const help=show("details","","cp-report");
 help.append(show("summary","How to check errors on your report"));
 for(const issue of ISSUES.slice(0,4))help.append(show("h4",issue.name),show("p",issue.next));
 for(const step of ROADMAP)help.append(show("h4","Day "+step.day+" · "+step.title),show("p",step.action));
 area.append(help);
 refresh();
}

function requestsPanel(area){
 area.append(add(show("div","","cp-panel-head"),show("span","YOUR ENQUIRIES","cp-eyebrow"),
  show("h3","Track your enquiries"),show("p","Your enquiries are saved in the secure database. The VORVAN team will review each request and can reply here.")));
 const refresh=button("Refresh my enquiries",async()=>{
  try{await loadEnquiries();draw();explain("Enquiry statuses refreshed.");}catch(e){fail(e,"Could not refresh enquiries.");}
 },"cp-button cp-secondary");
 area.append(refresh);
 if(!state.enquiries.length){area.append(notice("No enquiries submitted yet. Choose Loan enquiry to get started."));return;}
 const items=show("div","","cp-requests");
 for(const q of state.enquiries){
  const category=productLabel(q.loan_category)||"Loan enquiry";
  const x=add(show("article","","cp-request-card"),show("span",category+" · "+q.status.replaceAll("_"," "),"cp-kicker"),
    show("h4",q.loan_amount?money(q.loan_amount)+" requested · "+q.city+" "+q.pin_code:q.enquiry_topic.replaceAll("_"," ")),
    show("p",q.message||"No additional message"),show("small","Reference: "+q.id+" · "+new Date(q.created_at).toLocaleDateString()));
  if(q.staff_reply)x.append(add(show("div","","cp-staff-response"),show("strong","VORVAN manual response"),show("p",q.staff_reply)));
  items.append(x);
 }
 area.append(items);
}
function dashboard(area){
 const top=show("div","","cp-session");
 top.append(add(show("div"),show("span","VERIFIED EMAIL · APPLICANT PROFILE SAVED","cp-kicker"),
   show("h3","Welcome, "+state.profile.full_name),show("p",state.user.email+" · Contact mobile +91 "+state.profile.phone)));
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
 if(state.view==="home")homePanel(section);
 else if(state.view==="guide")guidePanel(section);
 else if(state.view==="loans")loanPanel(section);
 else if(state.view==="requests")requestsPanel(section);
 area.append(section);
}
function draw(){
 if(!root)return;
 clearTimeout(resendTimer);explain("");
 document.body.classList.toggle("cp-authenticated",state.phase!=="login");
 root.replaceChildren();
 const area=show("div","","cp-app-inner");
 if(state.phase==="login")loginScreen(area);
 else if(state.phase==="profile")profileScreen(area);
 else dashboard(area);
 if(!area.contains(feedback))area.append(feedback);
 root.append(area);
 if(state.phase==="login"&&state.email)root.querySelector('[autocomplete="one-time-code"]').focus();
}
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
start();
