/* Vyn — an original animated VORVAN website guide.
 * CSS-only mascot movement, no GIF or copied third-party artwork.
 * Live replies use VORVAN's free-tier rules-based FAQ backend; no external LLM.
 * No app cookies, saved chat history or client analytics. */
(()=>{
"use strict";
const root=document.getElementById("vv-assistant");
if(!root)return;
const endpoint="https://kukfpsqujlutlgwndplh.supabase.co/functions/v1/site-assistant";
const $=(selector)=>root.querySelector(selector);
const launch=$("[data-guide-launch]"),popup=$("[data-guide-panel]");
const close=$("[data-guide-close]"),feed=$("[data-guide-feed]");
const field=$("[data-guide-input]"),send=$("[data-guide-send]");
const lang=$("[data-guide-language]"),topics=root.querySelector(".vv-chat-options");
const composer=root.querySelector(".vv-chat-row");
const labels={
 en:{
  login:"Enter the six-digit code from your email on the Applicant Login page. Never share the code in chat.",
  hello:"Hello 👋",intro:"I am Vyn, your support assistant. I am here to help you.",
  choose:"Please choose your language.",ready:"I'm here to help with VORVAN, direct LSP partnerships, lending APIs and support. Choose a topic or ask a question.",
  fallback:"Vyn's live guide is temporarily unavailable. Please email info@vorvan.co.in.",
  privacy:"Please do not share phone numbers, PAN/Aadhaar, email addresses or personal financial data.",
  topics:{partnership:"LSP partnership",api:"Lending API",credit:"Credit app",support:"Support",legal:"Legal",contact:"Emails"}
 },
 bn:{
  login:"অ্যাপ্লিক্যান্ট লগইন পেজে ইমেইলে পাওয়া ছয় অঙ্কের কোডটি লিখুন। চ্যাটে কখনও কোডটি দেবেন না।",
  hello:"হ্যালো 👋",intro:"আমি Vyn, VORVAN-এর সাপোর্ট অ্যাসিস্ট্যান্ট। আপনাকে সাহায্য করতে এখানে আছি।",
  choose:"আপনার ভাষা নির্বাচন করুন।",ready:"VORVAN, সরাসরি LSP পার্টনারশিপ, লোন API বা সাপোর্ট সম্পর্কে জানতে নিচের অপশন বাছুন অথবা প্রশ্ন লিখুন।",
  fallback:"Vyn-এর লাইভ গাইড এখন কাজ করছে না। info@vorvan.co.in-এ মেইল করুন।",
  privacy:"ফোন নম্বর, PAN/Aadhaar, ইমেইল বা ব্যক্তিগত আর্থিক তথ্য এখানে দেবেন না।",
  topics:{partnership:"LSP পার্টনারশিপ",api:"লোন API",credit:"ক্রেডিট অ্যাপ",support:"সাপোর্ট",legal:"লিগ্যাল",contact:"ইমেইল"}
 },
 hi:{
  login:"आवेदक लॉगिन पेज पर ईमेल से मिला छह अंकों का कोड डालें। चैट में कभी भी कोड साझा न करें।",
  hello:"नमस्ते 👋",intro:"मैं Vyn हूँ, VORVAN का सपोर्ट असिस्टेंट। मैं आपकी मदद के लिए यहाँ हूँ।",
  choose:"अपनी भाषा चुनें।",ready:"VORVAN, सीधे LSP पार्टनरशिप, लेंडिंग API और सहायता के लिए विषय चुनें या सवाल लिखें।",
  fallback:"Vyn की लाइव सहायता अभी उपलब्ध नहीं है। info@vorvan.co.in पर लिखें।",
  privacy:"कृपया फ़ोन, PAN/Aadhaar, ईमेल या निजी वित्तीय जानकारी साझा न करें।",
  topics:{partnership:"LSP साझेदारी",api:"लोन API",credit:"क्रेडिट ऐप",support:"सहायता",legal:"कानूनी",contact:"ईमेल"}
 }
};
const languageNames={en:"English",bn:"বাংলা",hi:"हिंदी"};
/* The visible character is taken directly from the Vyn image supplied by
 * the site owner, not recreated as an approximate SVG robot. The transparent
 * screenshot-derived WebP retains the original 3D helmet, visor, wave, and
 * Vyn chest wordmark. SVG masks let the real left arm wave independently. */
const mascot=(variant="dock")=>{
 const arm="M 0 270 L 10 257 L 25 249 L 40 251 L 60 247 L 85 270 L 97 297 L 104 325 L 114 338 L 132 357 L 149 375 L 148 401 L 128 425 L 99 425 L 78 413 L 64 400 L 50 385 L 33 377 L 17 358 L 2 334 L -2 302 Z";
 const bodyMask="vyn-body-mask-"+variant;
 const handClip="vyn-hand-clip-"+variant;
 const asset="assets/vyn-reference.webp";
 return `<span class="vyn-mascot-wrap" aria-hidden="true"><svg class="vyn-mascot vyn-photo-mascot" viewBox="0 0 435 559" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">
 <defs>
   <clipPath id="${handClip}" clipPathUnits="userSpaceOnUse"><path d="${arm}"/></clipPath>
   <mask id="${bodyMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="435" height="559">
     <rect x="0" y="0" width="435" height="559" fill="white"/><path d="${arm}" fill="black"/>
   </mask>
 </defs>
 <g class="vyn-photo-float">
  <image class="vyn-photo-body" href="${asset}" x="0" y="0" width="435" height="559" mask="url(#${bodyMask})" preserveAspectRatio="none"/>
  <g class="vyn-photo-wave">
   <image href="${asset}" x="0" y="0" width="435" height="559" clip-path="url(#${handClip})" preserveAspectRatio="none"/>
  </g>
 </g>
 </svg></span>`;
};
// All inserted markup above is static and owned by this first-party application.
launch.classList.add("bian-launch");
launch.innerHTML=mascot("dock");
launch.setAttribute("aria-label","Open Vyn animated support assistant");
popup.classList.add("bian-chat");
popup.setAttribute("aria-label","Vyn — VORVAN website support assistant");
const head=root.querySelector(".vv-chat-head");
const heading=head?.querySelector("strong"),subhead=head?.querySelector("small");
if(heading)heading.textContent="Vyn";
if(subhead)subhead.textContent="VORVAN Support Assistant";
const headingBlock=head?.firstElementChild;
if(headingBlock){
 headingBlock.classList.add("bian-heading");
 headingBlock.insertAdjacentHTML("afterbegin",'<span class="bian-head-avatar">'+mascot("header")+"</span>");
}
send.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg><span class="vyn-send-label">Send</span>';
lang.setAttribute("aria-label","Change Vyn chat language");
close.setAttribute("aria-label","Close Vyn assistant");
let busy=false;
let languageSelected=false;
let initialized=false;
function add(text,mine=false){
 const p=document.createElement("div");
 p.className="vv-msg"+(mine?" visitor":"");
 p.textContent=text;
 if(mine)feed.append(p);
 else{
  const row=document.createElement("div");row.className="bian-message-row";
  const avatar=document.createElement("span");avatar.className="bian-message-avatar";
  avatar.setAttribute("aria-hidden","true");avatar.textContent="✦";
  row.append(avatar,p);feed.append(row);
 }
 feed.scrollTop=feed.scrollHeight;
}
function controls(ready){
 if(topics)topics.hidden=!ready;
 if(composer)composer.hidden=!ready;
 lang.hidden=!ready;
}
function begin(){
 initialized=true;languageSelected=false;
 feed.replaceChildren();
 controls(false);
 const l=labels.en;
 add(l.hello+"\n"+l.intro);add(l.choose);
 const choices=document.createElement("div");
 choices.className="bian-language-choices";
 choices.setAttribute("role","group");choices.setAttribute("aria-label","Choose a language");
 for(const key of ["en","bn","hi"]){
  const b=document.createElement("button");
  b.type="button";b.className="bian-language-choice";
  b.textContent=languageNames[key];
  b.setAttribute("data-bian-choice",key);
  b.addEventListener("click",()=>choose(key));
  choices.append(b);
 }
 feed.append(choices);
}
function choose(key){
 if(!labels[key]||busy)return;
 lang.value=key;
 languageSelected=true;
 feed.replaceChildren();
 add(languageNames[key],true);
 add(labels[key].ready);
 controls(true);
 field.placeholder=key==="bn"?"আপনার প্রশ্ন লিখুন…":key==="hi"?"अपना सवाल लिखें…":"Ask Vyn a question…";
 field.focus();
}
function open(opened){
 popup.hidden=!opened;
 root.classList.toggle("bian-open",opened);
 launch.setAttribute("aria-expanded",String(opened));
 if(opened){
  if(!initialized)begin();
  if(languageSelected)field.focus();
  else feed.querySelector(".bian-language-choice")?.focus();
 }else launch.focus();
}
launch.addEventListener("click",()=>open(popup.hidden));
close.addEventListener("click",()=>open(false));
document.addEventListener("keydown",(e)=>{if(e.key==="Escape"&&!popup.hidden)open(false)});
function looksSensitive(value){
 const text=value.normalize("NFKC");
 return /(?:\d[\s-]?){8,}|[^\s@]+@[^\s@]+\.[^\s@]+|\b[A-Z]{5}\d{4}[A-Z]\b|(?:\b(?:otp|one[- ]time (?:password|code)|pin|passcode|password|verification code)\s*[:=\-]?\s*\d{4,8}\b)/iu.test(text);
}
async function ask(topic,message){
 if(busy||!languageSelected)return;
 const local=labels[lang.value]||labels.en;
 if(message&&looksSensitive(message)){add(local.privacy);return}
 if(message&&/\blog\s*in\b|\bsign in\b|\botp\b|লগইন|ওটিপি|लॉगिन|ओटीपी/iu.test(message)){
  add(local.login);return;
 }
 busy=true;send.disabled=true;
 const data={language:lang.value};
 if(topic)data.topic=topic;
 if(message)data.message=message;
 try{
  const r=await fetch(endpoint,{
   method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify(data),cache:"no-store",credentials:"omit",
   referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8500)
  });
  const body=await r.json();
  if(r.status===400&&body.error==="please_remove_personal_information"){add(local.privacy);return}
  if(!r.ok||typeof body.reply!=="string")throw Error("unavailable");
  add(body.reply);
 }catch{add(local.fallback)}
 finally{busy=false;send.disabled=false}
}
for(const button of root.querySelectorAll("[data-guide-topic]")){
 button.addEventListener("click",()=>{
  if(!languageSelected||busy)return;
  const topic=button.getAttribute("data-guide-topic");
  add(labels[lang.value].topics[topic]||topic,true);
  ask(topic,null);
 });
}
function sendMessage(){
 if(!languageSelected||busy)return;
 const msg=field.value.trim();
 if(!msg||msg.length>240)return;
 field.value="";
 // Do not echo private identifiers into the chat DOM, including before sending.
 if(looksSensitive(msg)){add((labels[lang.value]||labels.en).privacy);return}
 add(msg,true);ask(null,msg);
}
send.addEventListener("click",sendMessage);
field.addEventListener("keydown",(e)=>{
 if(e.key==="Enter"){e.preventDefault();sendMessage()}
});
lang.addEventListener("change",()=>{
 if(labels[lang.value])choose(lang.value);
});
// The home search bar can open Vyn and immediately ask a general question.
const quick=document.querySelector("[data-vv-search]");
const quickButton=document.querySelector("[data-vv-search-submit]");
function quickAsk(){
 if(!quick||busy)return;
 const message=quick.value.trim();
 if(!message){open(true);return}
 if(message.length>240)return;
 open(true);
 if(!languageSelected)choose("en");
 quick.value="";
 field.value=message;
 sendMessage();
}
if(quick&&quickButton){
 quickButton.addEventListener("click",quickAsk);
 quick.addEventListener("keydown",(e)=>{
  if(e.key==="Enter"){e.preventDefault();quickAsk()}
 });
}
controls(false);
})();


/* Vyn voice support — fixed public FAQs, browser speech only; no paid API,
 * no transcript upload/storage by VORVAN and no account-specific advice. */
(()=>{
"use strict";
const root=document.querySelector("[data-vyn-voice]");
if(!root)return;
const find=s=>root.querySelector(s);
const language=find("[data-voice-lang]"),call=find("[data-voice-call]");
const panel=find("[data-voice-panel]"),status=find("[data-voice-status]");
const reply=find("[data-voice-reply]"),again=find("[data-voice-again]"),end=find("[data-voice-end]");
const Recognizer=window.SpeechRecognition||window.webkitSpeechRecognition;
const synth=window.speechSynthesis;
const locales={
 "bn-IN":{
 ready:"আপনার প্রশ্ন বলুন।",listening:"শুনছি…",speaking:"Vyn উত্তর দিচ্ছে…",next:"পরের প্রশ্নের জন্য মাইক্রোফোন চালু হচ্ছে…",
 unavailable:"এই ব্রাউজারে মাইক্রোফোন বা স্পিচ রিকগনিশন কাজ করছে না। লিখিত চ্যাট বা ইমেইল ব্যবহার করুন।",
 error:"ভয়েস শোনা যায়নি। মাইক্রোফোনের অনুমতি পরীক্ষা করে আবার চেষ্টা করুন।",
 silent:"এই ডিভাইসে বাংলা ভয়েস পাওয়া যায়নি। নিচে উত্তর পড়ুন।",
 privacy:"অনুগ্রহ করে ব্যক্তিগত তথ্য বলবেন না। সাধারণ প্রশ্ন করুন।",
 answers:{
 credit:"CIBIL স্কোর হল ঋণ পরিশোধের ইতিহাসের একটি সূচক। VORVAN এখন শিক্ষামূলক তথ্য দেয়, আসল ক্রেডিট রিপোর্ট বা স্কোর দেয় না।",
 education:"এডুকেশন লোন পড়াশোনার খরচ মেটাতে সাহায্য করতে পারে। VORVAN-এ এখন শুধু সাধারণ তথ্য পাওয়া যায়, ঋণের আবেদন বা অনুমোদন চালু নেই।",
 loan:"ব্যক্তিগত, ব্যবসায়িক ও শিক্ষা ঋণ সম্পর্কে সাধারণ তথ্য আমাদের ওয়েবসাইটে আছে। VORVAN ঋণদাতা নয়; আবেদন, সুদের অফার ও অনুমোদন চালু নেই।",
 login:"অ্যাপ্লিক্যান্ট লগইন পেজে ইমেইলে পাওয়া ছয় অঙ্কের কোডটি লিখুন। কোনো OTP বা ব্যক্তিগত তথ্য এখানে বলবেন না।",
 partner:"ব্যাংক ও এনবিএফসি পার্টনারশিপের জন্য ওয়েবসাইটের Partner With Us পেজ দেখুন। কোনো সক্রিয় ঋণদাতা সংযোগের দাবি করা হচ্ছে না।",
 support:"ওয়েবসাইটের সহায়তা বা অভিযোগের জন্য Contact পেজের সাপোর্ট ইমেইল ব্যবহার করুন। এখানে কোনো অভিযোগ নথিভুক্ত করা হয় না।",
 company:"VORVAN একটি নিবন্ধিত কোম্পানি, ডিজিটাল ক্রেডিট তথ্য প্রযুক্তি নিয়ে কাজ করছে। এটি ব্যাংক বা ঋণদাতা নয়।",
 hello:"নমস্কার, আমি Vyn। ক্রেডিট স্কোর, লোনের সাধারণ তথ্য, লগইন বা সাপোর্ট সম্পর্কে প্রশ্ন করুন।",
 unknown:"দুঃখিত, এই প্রশ্নের উত্তর আমার সাধারণ তথ্যভাণ্ডারে নেই। Contact পেজ থেকে সাপোর্ট টিমকে ইমেইল করুন।"
 }},
 "hi-IN":{
 ready:"अपना सवाल बोलें।",listening:"सुन रही हूँ…",speaking:"Vyn जवाब दे रही है…",next:"अगले सवाल के लिए माइक्रोफ़ोन शुरू हो रहा है…",
 unavailable:"इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है। लिखित चैट या ईमेल का उपयोग करें।",
 error:"आवाज़ नहीं सुनी गई। माइक्रोफ़ोन अनुमति जाँचें और फिर कोशिश करें।",
 silent:"इस डिवाइस पर हिंदी आवाज़ उपलब्ध नहीं है। नीचे जवाब पढ़ें।",
 privacy:"कृपया निजी जानकारी न बोलें। केवल सामान्य सवाल पूछें।",
 answers:{
 credit:"CIBIL स्कोर ऋण चुकाने के इतिहास का संकेत है। VORVAN अभी केवल शैक्षिक जानकारी देता है, वास्तविक क्रेडिट रिपोर्ट या स्कोर नहीं।",
 education:"शिक्षा ऋण पढ़ाई का खर्च पूरा करने में मदद कर सकता है। VORVAN पर अभी केवल सामान्य जानकारी है, ऋण आवेदन या स्वीकृति चालू नहीं है।",
 loan:"व्यक्तिगत, व्यवसाय और शिक्षा ऋण की सामान्य जानकारी वेबसाइट पर है। VORVAN ऋणदाता नहीं है; ऋण आवेदन, ब्याज ऑफर और स्वीकृति चालू नहीं हैं।",
 login:"आवेदक लॉगिन पेज पर ईमेल से मिला छह अंकों का कोड डालें। यहाँ OTP या निजी जानकारी न बोलें।",
 partner:"बैंक और एनबीएफसी साझेदारी के लिए Partner With Us पेज देखें। किसी सक्रिय ऋणदाता कनेक्शन का दावा नहीं किया जाता है।",
 support:"वेबसाइट सहायता या शिकायत के लिए Contact पेज पर सहायता ईमेल का उपयोग करें। यहाँ शिकायत दर्ज नहीं होती।",
 company:"VORVAN एक पंजीकृत कंपनी है जो डिजिटल क्रेडिट सूचना तकनीक विकसित कर रही है। यह बैंक या ऋणदाता नहीं है।",
 hello:"नमस्कार, मैं Vyn हूँ। क्रेडिट स्कोर, ऋण की सामान्य जानकारी, लॉगिन या सहायता के बारे में पूछें।",
 unknown:"माफ़ कीजिए, इस सवाल का जवाब मेरे सामान्य जानकारी संग्रह में नहीं है। Contact पेज से सहायता टीम को ईमेल करें।"
 }},
 "en-IN":{
 ready:"Please ask your question.",listening:"Listening…",speaking:"Vyn is speaking…",next:"Getting ready for your next question…",
 unavailable:"Speech recognition is unavailable in this browser. Use written chat or email support.",
 error:"Speech could not be recognised. Check microphone permission and try again.",
 silent:"No matching voice is available on this device. Read the reply below.",
 privacy:"Please do not speak personal details. Ask a general question only.",
 answers:{
 credit:"A CIBIL score is an indicator of credit repayment history. VORVAN currently offers educational information, not actual credit reports or scores.",
 education:"Education loans can help fund studies. VORVAN currently provides general information only. Loan applications and approvals are not live.",
 loan:"General information about personal, business and education loans is on our website. VORVAN is not a lender. Applications, rate offers and approvals are not live.",
 login:"Enter the six-digit code from your email on the Applicant Login page. Please do not share your OTP or personal details here.",
 partner:"For bank and NBFC partnership discussions, visit Partner With Us. No active lender connectivity is claimed.",
 support:"For website assistance or complaints, use the support email on the Contact page. This voice guide does not register complaints.",
 company:"VORVAN is a registered company developing digital credit information technology. It is not a bank or lender.",
 hello:"Hello, I am Vyn. Ask me about credit scores, general loan information, login or support.",
 unknown:"Sorry, that question is outside my public FAQ guide. Please email the support team from the Contact page."
 }}
};
const initial=(navigator.language||"en").slice(0,2);
language.value=initial==="bn"?"bn-IN":initial==="hi"?"hi-IN":"en-IN";
const local=()=>locales[language.value]||locales["en-IN"];
let active=false,recognition=null,epoch=0,timer=null,idle=0;
const MAX_IDLE_RETRIES=3;
function answer(message){
 const t=message.normalize("NFKC").toLowerCase();
 const l=local();
 if(/[\p{Nd}][\s-]*(?:[\p{Nd}][\s-]*){3,}|@|\b[a-z]{5}\d{4}[a-z]\b/u.test(t)||t.length>240)return l.privacy;
 const rules=[
 ["education",/education|student loan|study loan|এডুকেশন|শিক্ষা|পড়াশোনা|पढ़ाई|शिक्षा|एजुकेशन/u],
 ["credit",/cibil|credit score|credit report|সিবিল|ক্রেডিট|স্কোর|सिबिल|क्रेडिट|स्कोर/u],
 ["login",/login|log in|otp|লগইন|ওটিপি|लॉगिन|ओटीपी/u],
 ["partner",/partner|nbfc|lsp|api|পার্টনার|এনবিএফসি|এপিআই|पार्टनर|साझेदारी|एनबीएफसी|एपीआई/u],
 ["support",/support|complaint|help|contact|email|সাপোর্ট|অভিযোগ|সাহায্য|যোগাযোগ|ইমেল|सहायता|शिकायत|संपर्क|ईमेल/u],
 ["loan",/loan|interest|ঋণ|লোন|সুদ|लोन|ऋण|ब्याज/u],
 ["company",/company|vorvan|কোম্পানি|ভোরভান|ভরভান|कंपनी|वोरवन/u],
 ["hello",/hello|hi\b|namaste|হ্যালো|নমস্কার|नमस्ते|हेलो/u]];
 return l.answers[(rules.find(([,re])=>re.test(t))||["unknown"])[0]];
}
function clear(){
 if(timer!==null){clearTimeout(timer);timer=null}
}
function stop(){
 ++epoch;clear();
 const old=recognition;recognition=null;
 if(old){try{old.abort()}catch{}}
 if(synth){try{synth.cancel()}catch{}}
 again.disabled=false;
}

function restart(token,delay=450,notice=local().next){
 if(!active||token!==epoch)return;
 clear();status.textContent=notice;again.disabled=true;
 timer=setTimeout(()=>{if(active&&token===epoch)listen()},delay);
}
function pause(token){
 if(!active||token!==epoch)return;
 stop();status.textContent=local().error;again.disabled=false;
}
function silence(token){
 if(!active||token!==epoch)return;
 if(++idle>MAX_IDLE_RETRIES){pause(token);return}
 restart(token,650,local().ready);
}
function say(text,token){
 if(!active||token!==epoch)return;
 reply.textContent=text;
 const l=local();
 if(!synth||!window.SpeechSynthesisUtterance){restart(token,2500,l.silent);return}
 const voices=synth.getVoices();
 const voice=voices.find(v=>v.lang.toLowerCase()===language.value.toLowerCase())||voices.find(v=>v.lang.slice(0,2).toLowerCase()===language.value.slice(0,2));
 if(!voice){restart(token,2500,l.silent);return}
 const u=new window.SpeechSynthesisUtterance(text);u.lang=language.value;u.voice=voice;
 let finished=false;
 const done=(failed=false)=>{
  if(finished||!active||token!==epoch)return;
  finished=true;restart(token,failed?2500:450,failed?l.silent:l.next);
 };
 u.onend=()=>done();u.onerror=()=>done(true);
 status.textContent=l.speaking;
 timer=setTimeout(()=>{if(active&&token===epoch){done(true);try{synth.cancel()}catch{}}},45000);
 try{synth.speak(u)}catch{done(true)}
}
function listen(){
 stop();const token=epoch;const l=local();
 if(!Recognizer){status.textContent=l.unavailable;again.disabled=true;return}
 let r;
 try{
 r=new Recognizer();recognition=r;r.lang=language.value;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
 }catch{pause(token);return}
 again.disabled=true;status.textContent=l.ready;
 let pending=null,settled=false;
 const valid=()=>active&&token===epoch&&!settled;
 const finish=()=>{
  if(!valid())return;
  settled=true;clear();recognition=null;
  if(pending!==null){idle=0;say(pending,token)}
  else silence(token);
 };
 r.onstart=()=>{if(valid())status.textContent=l.listening};
 r.onresult=e=>{
  if(!valid()||pending!==null)return;
  const message=e.results?.[0]?.[0]?.transcript;
  if(typeof message!=="string"||!message.trim())return;
  pending=answer(message);clear();
  // Wait for capture to finish before playing audio, avoiding self-recognition.
  timer=setTimeout(()=>{if(valid()){try{r.abort()}catch{}finish()}},1200);
  try{r.stop()}catch{try{r.abort()}catch{}finish()}
 };
 r.onerror=e=>{
  if(!valid())return;
  if(pending!==null){finish();return}
  if(e.error==="no-speech"){finish();return}
  settled=true;pause(token);
 };
 r.onend=finish;
 timer=setTimeout(()=>{if(valid()){try{r.abort()}catch{}finish()}},20000);
 try{r.start()}catch{settled=true;pause(token)}
}
function endCall(){active=false;idle=0;stop();panel.hidden=true;call.disabled=false;reply.textContent="";status.textContent="";call.focus()}
call.addEventListener("click",()=>{active=true;idle=0;reply.textContent="";panel.hidden=false;call.disabled=true;listen();end.focus()});
again.addEventListener("click",()=>{if(active){idle=0;listen()}});
end.addEventListener("click",endCall);
language.addEventListener("change",()=>{if(active){idle=0;reply.textContent="";listen()}});
window.addEventListener("pagehide",()=>{active=false;stop()});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&active)endCall()});
if(synth){try{synth.getVoices()}catch{}}
})();


/* Opt-in Vyn generative voice pilot; isolated from the existing FAQ voice guide. */
(()=>{
"use strict";
const root=document.querySelector("[data-vyn-ai-pilot]");if(!root)return;
const $=s=>root.querySelector(s);
const consent=$("[data-ai-consent]"),start=$("[data-ai-start]"),end=$("[data-ai-end]"),status=$("[data-ai-status]"),reply=$("[data-ai-reply]"),sources=$("[data-ai-sources]"),panel=$("[data-ai-panel]"),question=$("[data-ai-question]"),send=$("[data-ai-send]");
const endpoint="https://kukfpsqujlutlgwndplh.supabase.co/functions/v1/vyn-ai-pilot",publishable="sb_publishable_6KyGNqt8CGNlE8vCBdtalA_Ayhfo-Rj";
const locales={en:{listen:"Listening… Speak in English, Hindi or Bengali.",think:"Vyn is checking information…",speak:"Vyn is speaking…",stop:"Call ended.",quota:"Free pilot quota reached. Please try again later.",error:"AI service unavailable. Use the existing FAQ guide or try again.",permission:"Microphone unavailable. You can type a general question instead.",private:"Do not share private information.",noSpeech:"No speech detected. Start a new call."},bn:{listen:"শুনছি… বাংলা, হিন্দি বা ইংরেজিতে বলুন।",think:"Vyn তথ্য যাচাই করছে…",speak:"Vyn উত্তর দিচ্ছে…",stop:"কল শেষ।",quota:"ফ্রি AI ব্যবহারের সীমা শেষ। পরে চেষ্টা করুন।",error:"AI পরিষেবা এখন পাওয়া যাচ্ছে না। FAQ গাইড ব্যবহার করুন।",permission:"মাইক্রোফোন চালু হয়নি। সাধারণ প্রশ্ন লিখতে পারেন।",private:"ব্যক্তিগত তথ্য দেবেন না।",noSpeech:"কথা শোনা যায়নি। নতুন কল শুরু করুন।"},hi:{listen:"सुन रही हूँ… हिंदी, अंग्रेज़ी या बांग्ला में बोलें।",think:"Vyn जानकारी जाँच रही है…",speak:"Vyn जवाब दे रही है…",stop:"कॉल समाप्त।",quota:"मुफ़्त AI सीमा पूरी हुई। बाद में कोशिश करें।",error:"AI सेवा उपलब्ध नहीं है। FAQ गाइड इस्तेमाल करें।",permission:"माइक्रोफ़ोन उपलब्ध नहीं है। सामान्य सवाल लिखें।",private:"निजी जानकारी न दें।",noSpeech:"आवाज़ नहीं मिली। नई कॉल शुरू करें।"}};
let lang=(navigator.language||"en").slice(0,2);if(!locales[lang])lang="en";
const l=()=>locales[lang];
let token=0,mode="off",ctx=null,stream=null,processor=null,inputNode=null,player=null,controller=null,timeout=null,context="",turns=0,spoken=false,elapsed=0,quiet=0,voiceMs=0,frames=[],pre=[],speechWatch=null;
const sensitive=s=>/[\p{Nd}][\s-]*(?:[\p{Nd}][\s-]*){3,}|@|\b[A-Z]{5}\d{4}[A-Z]\b/iu.test(s.normalize("NFKC"));
function setTracks(on){if(stream)for(const track of stream.getAudioTracks())track.enabled=on}
function cancelTimer(){if(timeout!==null){clearTimeout(timeout);timeout=null}if(speechWatch!==null){clearTimeout(speechWatch);speechWatch=null}}
function stop(message=l().stop){
 ++token;mode="off";cancelTimer();controller?.abort();controller=null;
 if(player){try{player.stop()}catch{}player=null}
 if(window.speechSynthesis)window.speechSynthesis.cancel();
 if(processor){processor.onaudioprocess=null;try{processor.disconnect()}catch{}processor=null}
 if(inputNode){try{inputNode.disconnect()}catch{}inputNode=null}
 if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
 if(ctx){ctx.close().catch(()=>{});ctx=null}
 frames=[];pre=[];context="";turns=0;question.value="";start.disabled=!consent.checked;end.disabled=true;send.disabled=!consent.checked;status.textContent=message;
}
function listen(){
 if(!stream||!ctx||!consent.checked)return;
 if(turns>=6){stop(l().quota);return}
 mode="listen";frames=[];pre=[];spoken=false;elapsed=0;quiet=0;voiceMs=0;setTracks(true);status.textContent=l().listen;send.disabled=false;
}
function wavBase64(samples,rate){
 const size=samples.reduce((a,b)=>a+b.length,0),n=Math.floor(size*16000/rate),raw=new Float32Array(size);let off=0;for(const b of samples){raw.set(b,off);off+=b.length}
 const buffer=new ArrayBuffer(44+n*2),dv=new DataView(buffer);const str=(i,s)=>{for(let j=0;j<s.length;j++)dv.setUint8(i+j,s.charCodeAt(j))};
 str(0,"RIFF");dv.setUint32(4,36+n*2,true);str(8,"WAVE");str(12,"fmt ");dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,16000,true);dv.setUint32(28,32000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);str(36,"data");dv.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const p=i*rate/16000,a=Math.floor(p),v=Math.max(-1,Math.min(1,raw[a]*(1-(p-a))+(raw[Math.min(a+1,size-1)]||0)*(p-a)));dv.setInt16(44+i*2,v<0?v*32768:v*32767,true)}
 const bytes=new Uint8Array(buffer);let text="";for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);
}
function after(t){
 if(t!==token||mode==="off")return;cancelTimer();player=null;
 if(stream){mode="waiting";timeout=setTimeout(()=>{if(t===token)listen()},500)}
 else{mode="text";status.textContent=l().stop;send.disabled=!consent.checked}
}
async function speak(data,t){
 if(t!==token)return;mode="speaking";setTracks(false);status.textContent=l().speak;
 if(data.audio&&ctx){
  try{
   const raw=atob(data.audio),count=Math.floor(raw.length/2),buffer=ctx.createBuffer(1,count,24000),samples=buffer.getChannelData(0);
   for(let i=0;i<count;i++){let value=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);if(value>=32768)value-=65536;samples[i]=value/32768}
   player=ctx.createBufferSource();player.buffer=buffer;player.connect(ctx.destination);player.onended=()=>after(t);await ctx.resume();if(t!==token)return;player.start();speechWatch=setTimeout(()=>after(t),Math.min(60000,buffer.duration*1000+1000));return;
  }catch{/* fallback */}
 }
 if(window.speechSynthesis&&window.SpeechSynthesisUtterance){
  const voice=window.speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(lang));
  if(voice){const u=new SpeechSynthesisUtterance(data.reply);u.lang=voice.lang;u.voice=voice;u.onend=()=>after(t);u.onerror=()=>after(t);window.speechSynthesis.speak(u);speechWatch=setTimeout(()=>{window.speechSynthesis.cancel();after(t)},45000);return}
 }
 after(t);
}
async function ask(payload){
 if(!consent.checked||mode==="thinking"||mode==="speaking")return;
 if(turns>=6){stop(l().quota);return}
 const t=token;mode="thinking";setTracks(false);frames=[];pre=[];send.disabled=true;status.textContent=l().think;reply.textContent="";sources.replaceChildren();
 controller=new AbortController();timeout=setTimeout(()=>controller?.abort(),70000);turns++;
 try{
  const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json",apikey:publishable},credentials:"omit",cache:"no-store",body:JSON.stringify({...payload,context,consent:true}),signal:controller.signal});
  const data=await response.json();if(t!==token)return;cancelTimer();
  if(!response.ok){if(data.error==="no_speech"&&stream){listen();return}if(data.error==="private_information"){status.textContent=l().private;after(t);return}stop(data.error==="quota"?l().quota:l().error);return}
  if(typeof data.reply!=="string")throw Error("invalid");
  lang=locales[data.language]?data.language:lang;context=typeof data.context==="string"?data.context:"";reply.textContent=data.reply;
  if(Array.isArray(data.sources))for(const source of data.sources.slice(0,4)){try{const u=new URL(source.url);if(u.protocol!=="https:")continue;const a=document.createElement("a");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=String(source.title||u.hostname);const item=document.createElement("li");item.append(a);sources.append(item)}catch{}}
  await speak(data,t);
 }catch{if(t===token)stop(l().error)}finally{if(t===token)controller=null}
}
function capture(e){
 const output=e.outputBuffer.getChannelData(0);output.fill(0);
 if(mode!=="listen")return;
 const values=e.inputBuffer.getChannelData(0),sample=new Float32Array(values),ms=sample.length/ctx.sampleRate*1000;
 let sum=0;for(const x of sample)sum+=x*x;const loud=Math.sqrt(sum/sample.length)>0.012;
 elapsed+=ms;
 if(!spoken){
  pre.push(sample);while(pre.length>Math.ceil(350/ms))pre.shift();
  voiceMs=loud?voiceMs+ms:Math.max(0,voiceMs-ms);
  if(voiceMs>=120){spoken=true;frames=pre.slice();pre=[];elapsed=0;quiet=0}
  else if(elapsed>18000)stop(l().noSpeech);
  return
 }
 frames.push(sample);quiet=loud?0:quiet+ms;
 if((elapsed>=350&&quiet>1000)||elapsed>=10000){const audio=wavBase64(frames,ctx.sampleRate);ask({audio})}
}
start.addEventListener("click",async()=>{
 if(!consent.checked||mode!=="off")return;
 const t=++token;panel.hidden=false;start.disabled=true;end.disabled=false;send.disabled=true;mode="starting";context="";turns=0;reply.textContent="";sources.replaceChildren();
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio||!navigator.mediaDevices?.getUserMedia)throw Error("microphone");
  ctx=new Audio();await ctx.resume();const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(t!==token){media.getTracks().forEach(track=>track.stop());return}
  stream=media;inputNode=ctx.createMediaStreamSource(stream);processor=ctx.createScriptProcessor(2048,1,1);processor.onaudioprocess=capture;inputNode.connect(processor);processor.connect(ctx.destination);listen();
 }catch{if(t===token){stop(l().permission);panel.hidden=false}}
});
send.addEventListener("click",()=>{
 if(!consent.checked||mode==="thinking"||mode==="speaking"||mode==="starting")return;
 const value=question.value.trim();if(!value)return;
 if(sensitive(value)){status.textContent=l().private;question.value="";return}
 if(mode==="off"){++token;mode="text";turns=0;context="";end.disabled=false;start.disabled=true}
 question.value="";panel.hidden=false;ask({question:value});
});
end.addEventListener("click",()=>stop());
consent.addEventListener("change",()=>{if(!consent.checked)stop();else if(mode==="off"){start.disabled=false;send.disabled=false;panel.hidden=false}});
window.addEventListener("pagehide",()=>stop());
document.addEventListener("visibilitychange",()=>{if(document.hidden&&mode!=="off")stop()});
start.disabled=true;send.disabled=true;end.disabled=true;
})();
