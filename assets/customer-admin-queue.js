import {allowedReply} from "./partner-link-policy.js";
import {downloadReport} from "./private-pdf.js";
/** Restricted customer intake operations UI — owner AAL2 only, backend re-verifies.
 * Never place credentials or customer PII into logs, localStorage or demo fixtures.
 */
const API="https://kukfpsqujlutlgwndplh.supabase.co/functions/v1/customer-operations";
const PUB="sb_publishable_6KyGNqt8CGNlE8vCBdtalA_Ayhfo-Rj";
const STATUSES=["received","reviewing","needs_information","closed"];
const el=(tag,text="",cls="")=>{
 const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;
};
const add=(root,...children)=>{root.append(...children);return root;};
const info=(key,value)=>add(el("div","","coa-item"),el("span",key),el("strong",value||"Not provided"));
function choose(label,items,value){
 const select=el("select");select.setAttribute("aria-label",label);
 for(const item of items){const opt=el("option",item.replaceAll("_"," "));opt.value=item;select.append(opt)}
 select.value=value;return select;
}
export function mountCustomerOperations(root,context){
 if(!root||typeof root.replaceChildren!=="function"||
   !context||context.role!=="owner"||typeof context.accessToken!=="string"||
   context.accessToken.length<100)return {ok:false};
 let active=true;let entries=[];let profiles=[];let running=false;let reports=[];let revision=0;let pending=false;
 const pane=el("section","","coa-panel");
 const title=el("h2","Applicant Profiles & Loan Enquiries");
 const warning=el("p","Verified Owner / AAL2 MFA only. Review each enquiry manually. Do not send PDFs to partners.");
 const reload=el("button","Refresh customer profiles & enquiries");reload.type="button";
 const message=el("p","Loading owner-only customer records…","coa-status");
 message.setAttribute("role","status");message.setAttribute("aria-live","polite");
 const total=el("p","","coa-totals");const queue=el("div","","coa-queue");
 const roster=el("section","","coa-roster");roster.setAttribute("aria-label","Verified customer profile roster");
 const files=el("section","","coa-queue");
 const test=el("div");
 add(pane,title,warning,reload,message,total,test,queue,files,roster);
 root.replaceChildren(pane);
 async function api(path,method="GET",data=null){
  const response=await fetch(API+path,{method,cache:"no-store",headers:{
   apikey:PUB,authorization:"Bearer "+context.accessToken,"content-type":"application/json"
  },body:data===null?undefined:JSON.stringify(data)});
  const reply=await response.json().catch(()=>({}));
  if(!response.ok){
   const err=reply.code||"request_failed";
   throw Error(err);
  }
  return reply;
 }
 const feedback=text=>{message.textContent=text};
 function renderGuideTest(){
  const panel=el("section","","coa-case");
  const select=el("select");select.setAttribute("aria-label","Guide test applicant");
  const blank=el("option","Select a test applicant");blank.value="";select.append(blank);
  for(const p of profiles){
   const option=el("option",p.full_name+" · "+p.email);
   option.value=p.user_id;select.append(option);
  }
  const toggle=el("button","Enable guide test");toggle.type="button";toggle.disabled=true;
  toggle.setAttribute("role","switch");toggle.setAttribute("aria-checked","false");
  toggle.setAttribute("aria-label","7-Day Guide test access");
  const status=el("p","Choose an account to check current access.","coa-status");status.setAttribute("role","status");
  let on=false;
  async function change(enabled){
   toggle.disabled=true;
   if(!select.value){status.textContent="Select a test applicant.";return}
   const applicant=select.value;
   select.disabled=true;status.textContent="Checking owner MFA and test access…";
   try{
    const res=await fetch(API.split("/functions/")[0]+"/rest/v1/rpc/vorvan_owner_guide_test",{
     method:"POST",cache:"no-store",headers:{apikey:PUB,authorization:"Bearer "+context.accessToken,"content-type":"application/json"},
     body:JSON.stringify({applicant,enabled}),signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error();
    const expiry=await res.json();
    if(expiry!==null&&!Number.isFinite(Date.parse(expiry)))throw Error();
    if(!active||select.value!==applicant)return;
    on=expiry!==null;
    toggle.setAttribute("aria-checked",String(on));toggle.disabled=false;
    toggle.textContent=on?"Disable guide test":"Enable guide test";
    status.textContent=on?"Test access until "+new Date(expiry).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST.":"Test access off.";
   }catch{status.textContent="Could not verify access. Check the owner MFA session and reselect the account."}
   finally{select.disabled=false}
  }
  select.addEventListener("change",()=>change(null));
  toggle.addEventListener("click",()=>change(!on));
  panel.append(el("h3","7-Day AI Guide · Owner test"),el("p","Use a test applicant only. This unlocks detailed guidance for seven days without a charge or purchase record. It never changes loan access. In CIBIL Guide, choose Refresh access after any change."),
   add(el("div","","coa-controls"),select,toggle),status);
  test.replaceChildren(panel);
 }
 function render(){
  renderGuideTest();
  roster.replaceChildren();
  roster.append(el("h3","Applicant profiles · verified contact intake"));
  roster.append(el("p",profiles.length+" visible recent customer contact profiles (maximum 80), including accounts without enquiries. Profile data is separate from uploaded reports."));
  for(const profile of profiles){
   const card=el("article","","coa-case");
   card.append(el("h4",profile.full_name||"Profile unavailable"));
   const grid=el("div","","coa-grid");
   add(grid,info("Mobile (+91)",profile.phone),info("Mobile verification",profile.consent_version==="applicant_mobile_v1_2026_11_12"?"Phone OTP verified at signup":"Self-reported contact number"),
    info(profile.consent_version==="contact_enquiry_v1_2026_11_11"?"Verified email at signup":"Contact email",profile.email),
    info("Father's name",profile.father_name),info("Address",profile.address_line),
    info("Town / Village",profile.locality),info("District",profile.district),
    info("State",profile.state_name),info("PIN",profile.postal_code),
    info("Employment category",String(profile.work_category||"").replaceAll("_"," ")),
    info("Employment subtype",String(profile.employment_subtype||"").replaceAll("_"," ")),
    info("Employer / Company",profile.employer_name),
    info("Government department",profile.department_name),
    info("Designation / Post",profile.designation),
    info("Business type",String(profile.business_type||"").replaceAll("_"," ")),
    info("Business / Firm name",profile.business_name),
    info("Working details",profile.work_details),
    info("Contact consent version",profile.consent_version),
    info("Consented",profile.consent_accepted_at),
    info("Joined",profile.created_at));
   card.append(grid);roster.append(card);
  }
  if(!profiles.length)roster.append(el("p","No verified customer contact profiles saved yet."));
  queue.replaceChildren();
  queue.append(el("h3","Live loan & card enquiries · manual review"));
  total.textContent=profiles.length+" customer profiles · "+entries.length+" recent enquiries · "+reports.length+" private reports (max 80 each).";
  for(const item of entries){
   const profile=item.profile;
   const card=el("article","","coa-case");
   add(card,el("h3",(profile?.full_name||"Profile unavailable")+" · "+
      item.loan_category.replaceAll("_"," ")),
    el("p","Enquiry "+item.id+" · "+item.status.replaceAll("_"," ")+" · "+new Date(item.created_at).toLocaleString()));
   const grid=el("div","","coa-grid");
   add(grid,info("Mobile (+91)",profile?.phone),
    info("Contact email",profile?.email),
    info("Father's name",profile?.father_name),
    info("Full address",profile?.address_line),
    info("Location",profile?.locality&&profile?.district&&profile?.postal_code?
      profile.locality+", "+profile.district+", "+(profile.state_name||"")+", PIN "+profile.postal_code:"Not provided"),
    info("Work category",profile?.work_category?.replaceAll("_"," ")),
    info("Employment subtype",profile?.employment_subtype?.replaceAll("_"," ")),
    info("Employer",profile?.employer_name),
    info("Government department",profile?.department_name),
    info("Designation",profile?.designation),
    info("Business type",profile?.business_type?.replaceAll("_"," ")),
    info("Business / Firm",profile?.business_name),
    info("Occupation / working details",profile?.work_details),
    info("Enquiry topic",item.enquiry_topic.replaceAll("_"," ")),
    info("Customer question",item.message||"No additional message"),
    info("Contact-consent version",profile?.consent_version),
    info("Contact-consent recorded",profile?.consent_accepted_at));
   if(item.enquiry_consent==="manual_review_v1"){
    add(grid,info(item.loan_category==="credit_card"?"Requested card limit":"Loan amount","₹"+Number(item.loan_amount).toLocaleString("en-IN")),
     info("Monthly income","₹"+Number(item.monthly_income).toLocaleString("en-IN")),
     info("Employment type",item.employment_type.replaceAll("_"," ")),info("Enquiry city / PIN",item.city+" · "+item.pin_code),
     info("Enquiry consent","Manual review · separate confirmation required for lender sharing"));
   }else grid.append(info("Record type","Earlier information enquiry"));
   card.append(grid);
   const controls=el("form","","coa-controls");
   const status=choose("Review status for "+item.id,STATUSES,item.status);
   const reply=el("textarea");reply.rows=3;reply.maxLength=500;reply.value=item.staff_reply||"";
   reply.setAttribute("aria-label","Manual customer response for "+item.id);
   reply.placeholder="Reply here or use support@vorvan.co.in. No phone numbers, outside links or promises.";
   const save=el("button","Save manual review");save.type="submit";
   if(item.status==="closed"){status.disabled=true;reply.disabled=true;save.disabled=true}
   controls.append(add(el("label"),el("span","Manual review status"),status),
    add(el("label"),el("span","Response visible to this customer"),reply),save);
   controls.addEventListener("submit",async e=>{
    e.preventDefault();if(running)return;
    const answer=reply.value.trim();
    if(!allowedReply(answer)){
     feedback("Remove telephone numbers, outside links and personal contact details. Use only the dashboard or support@vorvan.co.in.");return;
    }
    if(answer.length>500||/[<>\x00-\x1f]/.test(answer)||
      /[0-9]{12}|[A-Z]{5}[0-9]{4}[A-Z]/i.test(answer)){
     feedback("Remove sensitive numbers, PAN-like identifiers or markup from the response.");return;
    }
    if(item.status===status.value){feedback("Select a new status to create an auditable manual review event.");return}
    running=true;save.disabled=true;
    try{
     await api("/enquiries/"+encodeURIComponent(item.id),"PATCH",{
      status:status.value,staff_reply:answer,expected_updated_at:item.updated_at
     });
     feedback("Manual review saved with server-side audit. No lending decision was made.");
     await load(false);
    }catch(e){
     feedback(e.message==="stale_review_revision"?"This case changed. Refresh before trying again.":
      "Manual update was denied or unavailable. No approval was issued.");
    }finally{running=false;save.disabled=false;if(pending){pending=false;load(false,true)}}
   });
   card.append(controls);queue.append(card);
  }
  if(!entries.length)queue.append(el("p","No loan or credit card enquiries yet."));
  files.replaceChildren();
  files.append(el("h3","Private credit reports"));
  if(!reports.length)files.append(el("p","No recent reports."));
  for(const report of reports){
   const profile=profiles.find(p=>p.user_id===report.user_id)||entries.find(e=>e.user_id===report.user_id)?.profile;
   const card=el("article","","coa-case");
   const open=el("button","Download private PDF");open.type="button";
   open.addEventListener("click",async()=>{
    open.disabled=true;
    try{await downloadReport(API.split("/functions/")[0],PUB,context.accessToken,report.user_id,report.id,()=>active)}
    catch{if(active)feedback("PDF access denied or unavailable. Verify your MFA session.")}
    finally{open.disabled=false}
   });
   card.append(el("h4",profile?.full_name||"Applicant "+report.user_id),
    el("p",new Date(report.created_at).toLocaleString()+" · "+report.id),open);
   files.append(card);
  }
 }
 async function load(showProgress=true,automatic=false){
  if(!active||running&&showProgress)return;
  if(automatic&&running){pending=true;return}
  const current=++revision;
  if(showProgress)feedback("Loading verified owner queue…");
  try{
   const [profileData,enquiryData,reportData]=await Promise.all([api("/profiles"),api("/enquiries"),api("/reports").catch(()=>null)]);
   if(!active||current!==revision)return;
   if(!profileData.ok||profileData.owner_only!==true||!Array.isArray(profileData.items)||
     !enquiryData.ok||enquiryData.owner_only!==true||!Array.isArray(enquiryData.items))
     throw Error("not_authorized");
   const available=reportData?.ok&&reportData.owner_only===true&&Array.isArray(reportData.items);
   const nextReports=available?reportData.items:[];
   if(automatic&&running){pending=true;return}
   if(automatic&&entries[0]?.id===enquiryData.items[0]?.id&&reports[0]?.id===nextReports[0]?.id&&
    profiles[0]?.user_id===profileData.items[0]?.user_id)return;
   // Do not lose an owner's in-progress manual response when a new case arrives.
   const drafts=automatic?[...queue.querySelectorAll("form")].map((form,i)=>({
    id:entries[i].id,version:entries[i].updated_at,status:form.querySelector("select").value,reply:form.querySelector("textarea").value
   })):[];
   profiles=profileData.items;entries=enquiryData.items;reports=nextReports;render();
   if(!available)files.replaceChildren(el("p","Private report list unavailable. Refresh to retry."));
   if(automatic){
    queue.querySelectorAll("form").forEach((form,i)=>{
     const old=drafts.find(d=>d.id===entries[i].id&&d.version===entries[i].updated_at);
     if(old){form.querySelector("select").value=old.status;form.querySelector("textarea").value=old.reply}
    });
    feedback("New customer activity. The queue has been updated.");
   }
   if(showProgress)feedback("Customer queue refreshed securely.");
  }catch(e){
   if(!active||current!==revision)return;
   entries=[];profiles=[];reports=[];files.replaceChildren();queue.replaceChildren();roster.replaceChildren();total.textContent="";
   feedback("Unable to open confidential customer queue. Verify Owner MFA access and backend availability.");
  }
 }
 reload.addEventListener("click",()=>load());
 load();
 const stop=watchQueue(context.accessToken,()=>load(false,true));
 return {ok:true,dispose:()=>{
  active=false;stop();entries=[];profiles=[];reports=[];root.replaceChildren();
 }};
}

// Only an empty change notification crosses this private channel. Every read
// still goes through the existing server-side owner ACL, Auth and AAL2 guard.
function watchQueue(token,refresh){
 if(typeof window==="undefined"||!window.WebSocket)return ()=>{};
 const topic="realtime:vorvan-owner-intake";
 const endpoint=API.split("/functions/")[0].replace("https:","wss:")+"/realtime/v1/websocket?apikey="+encodeURIComponent(PUB)+"&vsn=1.0.0";
 let socket,seq=0,connected=false,closed=false,lastPoll=Date.now(),heartbeat="";
 function send(topic,event,payload){
  const ref=String(++seq);
  socket.send(JSON.stringify({topic,event,payload,ref}));return ref;
 }
 function connect(){
  if(closed||document.hidden)return;
  try{socket=new WebSocket(endpoint)}catch{return}
  const current=socket;
  current.onopen=()=>{
   if(closed||current!==socket)return current.close();
   send(topic,"phx_join",{config:{private:true,broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[]},access_token:token});
  };
  current.onmessage=e=>{
   if(closed||current!==socket)return;
   let msg;try{msg=JSON.parse(e.data)}catch{return}
   if(msg.topic==="phoenix"&&msg.ref===heartbeat){heartbeat="";return}
   if(msg.topic!==topic)return;
   if(msg.event==="phx_reply"&&msg.payload?.status==="ok"){connected=true;refresh()}
   else if(msg.event==="broadcast"&&msg.payload?.event==="refresh")refresh();
   else if(["phx_error","phx_close","phx_reply"].includes(msg.event))current.close();
  };
  current.onclose=()=>{if(current===socket){connected=false;heartbeat=""}};
 }
 connect();
 const timer=setInterval(()=>{
  if(document.hidden||closed)return;
  if(!connected&&Date.now()-lastPoll>=15000){lastPoll=Date.now();refresh()}
  if(!socket||socket.readyState===3)connect();
  else if(socket.readyState===1&&Date.now()-lastBeat>=20000){
   if(heartbeat)socket.close();
   else{heartbeat=send("phoenix","heartbeat",{});lastBeat=Date.now()}
  }
 },5000);
 let lastBeat=Date.now();
 const resume=()=>{if(!document.hidden&&!closed)refresh()};
 document.addEventListener("visibilitychange",resume);
 return ()=>{closed=true;clearInterval(timer);document.removeEventListener("visibilitychange",resume);socket?.close()};
}
