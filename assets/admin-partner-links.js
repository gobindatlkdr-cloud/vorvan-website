import {applicationUrl} from "./partner-link-policy.js";
const products=[
 ["personal","Personal Loan"],["business","Business Loan"],["education","Education Loan"],
 ["short_term","Short-Term Loan"],["credit_card","Credit Cards"]
];
const element=(tag,text="",cls="")=>{
 const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;
};
export async function manageLinks(mount,table,active){
 const info=element("section","","pl-head");
 const count=element("strong","Checking links…","pl-count");
 info.append(count,element("p","Save one approved HTTPS application URL per product. Use your corporate partner link. Leave the field empty until the lender relationship and destination are verified."));
 info.append(element("p","Only applicants with a readable score of 700+ can continue. Never use personal numbers, messaging links, private access tokens or customer-specific URLs."));
 const reload=element("button","Reload links","outline");reload.type="button";
 const status=element("p","","pl-note");status.setAttribute("role","status");
 const cards=element("div","","pl-list");
 mount.replaceChildren(info,status,cards,reload);
 let live=0,saving=0;
 const total=()=>{count.textContent=live+" of 5 active"};
 function drawRow(key,name,row){
  const panel=element("form","","pl-row");
  panel.method="post";panel.noValidate=true;
  const header=element("div","","pl-caption");
  const label=element("label",name);label.htmlFor="pl-"+key;
  const badge=element("span","","pl-badge");header.append(label,badge);
  const box=element("input");box.type="url";box.id=label.htmlFor;box.maxLength=2048;box.autocomplete="off";
  box.spellcheck=false;box.placeholder="https://…";box.setAttribute("aria-describedby",box.id+"-note");
  const note=element("p","","pl-note");note.id=box.id+"-note";note.setAttribute("role","status");
  const save=element("button","Save link","primary");save.type="submit";
  const remove=element("button","Remove","outline");remove.type="button";
  const actions=element("div","","pl-actions");actions.append(save,remove);
  let stale=false;
  function present(){
   box.value=row.application_url||"";
   badge.textContent=row.application_url?"Active":"Not configured";
   badge.classList.toggle("pl-live",!!row.application_url);
   remove.hidden=!row.application_url;
   note.textContent=row.application_url?"Destination · "+applicationUrl(row.application_url)?.hostname:"Only the enquiry form is available.";
  }
  present();
  box.addEventListener("input",()=>{
   if(stale)return;
   const value=box.value.trim(),url=applicationUrl(value);
   note.textContent=url?"Destination · "+url.hostname:value?"Enter a direct corporate HTTPS URL.":row.application_url?"Use Remove to withdraw the current link.":"No URL entered.";
  });
  async function apply(deleting){
   if(!active()||stale||box.disabled)return;
   const url=deleting?null:applicationUrl(box.value.trim());
   if(!deleting&&!url){note.textContent="Enter a direct public HTTPS URL without contact information or a shortener.";box.focus();return}
   const value=url?url.href:null;
   if(value===row.application_url){note.textContent="No change to the saved link.";return}
   if(!window.confirm(deleting?"Remove the "+name+" application link? Enquiries will stay available.":
    "Publish "+url.hostname+" for "+name+"? Confirm this is the official application page for your approved RBI-regulated partner."))return;
   saving++;reload.disabled=box.disabled=save.disabled=remove.disabled=true;
   note.textContent="Saving…";
   try{
    const [updated]=await table({category:key,revision:row.revision,value});
    if(!active())return;
    if(!updated||updated.category!==key||updated.revision!==row.revision+1||updated.application_url!==value){
     stale=true;note.textContent="This link changed or your access expired. Reload links before editing.";return;
    }
    live+=Number(!!value)-Number(!!row.application_url);
    row=updated;present();total();
    note.textContent=deleting?"Link removed. The enquiry form remains available.":"Saved · "+url.hostname;
   }catch(err){
    note.textContent=err.status===400?"That URL was rejected. Use the approved corporate HTTPS link without personal details.":"Could not confirm the save. Reload links or verify your owner MFA session.";
   }finally{
    saving--;reload.disabled=saving>0;box.disabled=save.disabled=remove.disabled=stale;
   }
  }
  panel.addEventListener("submit",e=>{e.preventDefault();apply(false)});
  remove.addEventListener("click",()=>apply(true));
  panel.append(header,box,note,actions);
  return panel;
 }
 async function load(){
  if(saving||!active())return;
  reload.disabled=true;cards.replaceChildren();count.textContent="Checking links…";status.textContent="";
  try{
   const rows=await table();
   if(!active())return;
   const byKey=new Map(rows.map(r=>[r.category,r]));
   if(rows.length!==5||products.some(([k])=>!Number.isSafeInteger(byKey.get(k)?.revision)))throw Error();
   live=rows.filter(r=>r.application_url).length;total();
   for(const [k,label] of products)cards.append(drawRow(k,label,byKey.get(k)));
  }catch{
   count.textContent="Links unavailable";
   status.textContent="Verify your owner MFA session and reload. Nothing has been changed.";
  }finally{reload.disabled=false}
 }
 reload.addEventListener("click",()=>load());
 await load();
}
