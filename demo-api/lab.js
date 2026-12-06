"use strict";
const allowed=new Set(["credit-score","credit-report","loan-eligibility","lender-products","loan-kfs","loan-application","loan-status","identity-kyc","account-aggregator","payment","sms-otp","provider-outage"]);
const select=document.getElementById("endpoint"),run=document.getElementById("run"),status=document.getElementById("status"),output=document.getElementById("response");
run.addEventListener("click",async()=>{
 const key=select.value;if(!allowed.has(key))return;
 run.disabled=true;output.textContent="";status.textContent="Fetching fixed synthetic response…";
 try{const response=await fetch(new URL("v1/"+key+".json",document.baseURI),{method:"GET",cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});if(!response.ok)throw Error("HTTP "+response.status);const data=await response.json();if(data.mode!=="synthetic_only"||data.endpoint!==key||data.actual_provider_calls!==0||data.production_enabled!==false)throw Error("Unexpected fixture");output.textContent=JSON.stringify(data,null,2);status.textContent="HTTP "+response.status+" · Synthetic fixture · No external API call";}catch{status.textContent="Demo fixture could not be fetched. No provider call was attempted.";}finally{run.disabled=false;}
});
