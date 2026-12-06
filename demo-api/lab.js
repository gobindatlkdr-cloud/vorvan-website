"use strict";
const allowed=new Set(["credit-score","credit-report","loan-eligibility","lender-products","loan-kfs","loan-application","loan-status","identity-kyc","account-aggregator","payment","sms-otp","provider-outage"]);
const $=id=>document.getElementById(id);
const visual=$("visual"),statusNode=$("status"),raw=$("response"),next=$("next");
const buttons=[...document.querySelectorAll("button[data-endpoint]")];
let requestId=0,nextKey="";
const element=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(cls)node.className=cls;return node;};
const money=p=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(p/100);
function heading(k,title,description){$("panel-kicker").textContent=k;$("panel-title").textContent=title;$("panel-desc").textContent=description;}
function metrics(rows){const grid=element("div",undefined,"metrics");for(const [label,value] of rows){const card=element("div",undefined,"metric");card.append(element("span",label),element("strong",value));grid.append(card);}visual.append(grid);}
function note(text){visual.append(element("p",text,"sample"));}
function proceed(key,label){nextKey=key;next.textContent=label;next.hidden=false;}
function render(key,d){
 visual.replaceChildren();next.hidden=true;nextKey="";
 switch(key){
 case "credit-score": {heading("CREDIT HEALTH","Your sample credit score","An illustrative score for a fictional profile.");const ring=element("div",undefined,"score");ring.append(element("strong",d.illustrative_score),element("small","out of "+d.range[1]));visual.append(ring);metrics([["Profile","Sample customer"],["Score band","Illustrative good"]]);note("Not your CIBIL score. No real bureau lookup.");proceed("credit-report","View sample credit report");break;}
 case "credit-report":heading("CREDIT REPORT","Sample credit report","Review fictional account balances and credit enquiries.");metrics([["Illustrative score",d.illustrative_score],["Sample accounts",d.accounts.length],["Sample enquiries",d.enquiries.length]]);for(const a of d.accounts)metrics([["Account",a.type.replaceAll("_"," ")],["Balance",money(a.balance_paise)],["Status",a.status==="fictional_current"?"Sample current":"Sample closed"]]);proceed("loan-eligibility","Explore loan readiness");break;
 case "loan-eligibility":heading("LOAN READINESS","Explore your loan journey","This preview does not assess or approve real borrowers.");metrics([["Category",d.category],["Sample information","Complete"],["Real eligibility","Not determined"]]);note("Actual eligibility depends on a regulated lender's assessment.");proceed("lender-products","Explore sample categories");break;
 case "lender-products":heading("LOAN CATEGORIES","Explore loan categories","Fictional categories only; not offers from actual lenders.");metrics(d.categories.map(c=>[c.replaceAll("_"," ")+" loan","Preview only"]));proceed("loan-kfs","View sample terms");break;
 case "loan-kfs":heading("LOAN TERMS","Sample key facts preview","Illustrative figures, not an actual KFS or a loan offer.");metrics([["Example principal",money(d.principal_paise)],["Example tenure",d.tenure_months+" months"],["Example annual interest",d.illustrative_annual_interest_percent+"%"],["Example processing fee",money(d.illustrative_processing_fee_paise)]]);proceed("loan-application","Preview application");break;
 case "loan-application":heading("APPLICATION","Sample application preview","A fictional request illustrates the next step without submitting data.");metrics([["Demo reference",d.fixture_id],["Sample status","Received"],["Actual submission","None"]]);proceed("loan-status","Track sample application");break;
 case "loan-status":heading("TRACKING","Sample application tracking","Follow an illustrative application lifecycle.");metrics([["Demo reference",d.fixture_id],["Sample status","Under review"],["Real approval","None"],["Disbursal","None"]]);break;
 case "identity-kyc":heading("IDENTITY","Sample verification","No document upload, PAN or Aadhaar is required.");metrics([["Demo reference",d.fixture_id],["Sample result","Match"],["Real verification","Not performed"]]);proceed("account-aggregator","Preview bank-data consent");break;
 case "account-aggregator":heading("CONSENT","Sample Account Aggregator journey","No actual consent or bank account access.");metrics([["Demo reference",d.fixture_id],["Sample consent","Granted (fictional)"],["Bank data received","None"]]);break;
 case "payment":heading("PAYMENT","Sample subscription payment","No payment gateway, charge or active subscription.");metrics([["Example amount",money(d.amount_paise)],["Sample status","Success"],["Actual charge",money(d.actual_charge_paise)]]);break;
 case "sms-otp":heading("MOBILE VERIFICATION","Sample SMS verification","No phone number or OTP is requested.");metrics([["Demo reference",d.fixture_id],["Sample status","Delivered (fictional)"],["Actual SMS","Not sent"]]);break;
 case "provider-outage":heading("DEVELOPER TEST","Simulated service unavailable","This is an intentionally simulated error. The demo fixture itself was fetched successfully.");note("No real provider request failed. Choose another service to continue.");proceed("credit-score","Return to credit score");break;
 }
}
async function load(key){
 if(!allowed.has(key))return;
 const seq=++requestId;next.hidden=true;nextKey="";visual.replaceChildren(element("p","Loading sample…"));raw.textContent="No response loaded.";statusNode.textContent="Loading demo…";
 for(const button of buttons)button.setAttribute("aria-pressed",String(button.dataset.endpoint===key));
 try{
 const res=await fetch(new URL("v1/"+key+".json",document.baseURI),{method:"GET",cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
 if(!res.ok)throw Error("fixture unavailable");const result=await res.json();if(seq!==requestId)return;
 if(result.mode!=="synthetic_only"||result.endpoint!==key||result.actual_provider_calls!==0||result.production_enabled!==false)throw Error("unexpected fixture");
 render(key,result.data);raw.textContent=JSON.stringify(result,null,2);statusNode.textContent="Demo data loaded · No external provider call.";
 }catch{if(seq!==requestId)return;heading("DEMO","Sample temporarily unavailable","Try again or choose another demo service.");visual.replaceChildren();next.hidden=false;next.textContent="Retry demo";nextKey=key;statusNode.textContent="Could not load the website's demo fixture. No external provider call was made.";}
}
for(const button of buttons)button.addEventListener("click",()=>load(button.dataset.endpoint));
next.addEventListener("click",()=>{if(nextKey)load(nextKey);});
load("credit-score");
