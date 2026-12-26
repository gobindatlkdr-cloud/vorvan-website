/** Email OTP Applicant Login, personal-data minimisation and release layout. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const read=p=>fs.readFileSync(p,"utf8");
const page=read("customer.html"),client=read("assets/customer-portal.js");
const db=read("backend/migrations/20261112_applicant_mobile_otp_profile.sql");
const edge=read("backend/customer-operations/index.ts");
const admin=read("assets/customer-admin-queue.js"),css=read("assets/customer-portal.css");
const home=read("index.html"),privacy=read("privacy.html");
assert.match(page,/Applicant Login/);assert.match(page,/Instant Email Verification Live/);
assert.match(page,/script-src 'self'/);assert.match(page,/noindex,follow/);
assert.match(page,/assets\/customer-portal\.js\?v=20261226-email-otp/);
assert.match(home,/Instant Email Verification Live/);
for(const source of [page,client,home,privacy]){
 assert.doesNotMatch(source,/SMS_PROVIDER_READY|SMS provider activation pending|mobile OTP|SMS OTP/i);
}
assert.match(client,/supabase\.auth\.signInWithOtp\(\{email\}\)/);
assert.match(client,/supabase\.auth\.verifyOtp\(\{email,token,type:'email'\}\)/);
assert.match(client,/supabase\.auth\.getUser\(\)/);
assert.match(client,/!user\.email_confirmed_at/);
assert.match(client,/user\.is_anonymous/);
assert.match(client,/detectSessionInUrl:false/);
assert.match(client,/persistSession:false/);
assert.doesNotMatch(client,/emailRedirectTo|location\.hash|type:"sms"|user\.phone/);
assert.match(client,/autocomplete="one-time-code"/);
assert.match(client,/phone\.required=true/);
assert.match(client,/phone\.readOnly=Boolean\(state\.profile\)/);
assert.match(client,/phone:phoneDigits,email:state\.user\.email,consent_version:CONSENT/);
assert.match(client,/const CONSENT="contact_enquiry_v1_2026_11_11"/);
assert.match(db,/consent_version='contact_enquiry_v1_2026_11_11'/);
assert.match(db,/auth\.jwt\(\)->>'email'/);
assert.match(db,/lower\(email\)=lower/);
assert.match(client,/if\(!state\.user\)return/);
assert.match(client,/state\.phase=state\.profile\?"dashboard":"profile"/);
assert.match(client,/Applicant Details Form/);
for(const field of ["father_name","address_line","locality","district","state_name","postal_code",
 "employment_subtype","employer_name","department_name","designation","business_type","business_name"]){
 assert.ok(client.includes(field),"missing applicant JS field "+field);
 assert.ok(db.includes(field),"missing database field "+field);
 assert.ok(edge.includes(field),"missing Owner allowlist "+field);
 assert.ok(admin.includes(field),"missing Owner UI field "+field);
}
assert.match(client,/central_government/);assert.match(client,/state_government/);
assert.match(client,/private_company/);assert.match(client,/public_sector/);
assert.match(client,/manufacturing/);assert.match(client,/retail/);
assert.match(db,/alter column email drop not null/);
assert.match(db,/consent_version='applicant_mobile_v1_2026_11_12'/);
assert.match(db,/auth\.jwt\(\)->>'phone'/);
assert.match(db,/revoke update\(phone\)/);
assert.match(db,/father_name is not null/);
assert.match(db,/postal_code is not null/);
assert.match(db,/vorvan_applicant_mobile_form_complete/);
assert.match(db,/vorvan_intake_customer_own_insert/);
assert.match(db,/vorvan_intake_customer_own_update/);
assert.match(css,/\.cp-gateway-visual/);assert.match(css,/\.cp-dynamic-work/);
assert.match(css,/\.cp-authenticated/);
assert.match(admin,/Applicant profiles · verified contact intake/);
assert.match(edge,/claims\.aal!=="aal2"/);
assert.match(edge,/rows\[0\]\?\.admin_role!=="owner"/);
assert.match(edge,/real_credit_scores:0/);
assert.doesNotMatch(client,/localStorage|sessionStorage|service_role|sb_secret_/);
assert.doesNotMatch(client,/\/rest\/v1\/loan_applications/);
assert.match(privacy,/father's name/);
assert.match(home,/href="customer\.html" class="vv-customer-cta"/);
assert.match(home,/href="partners\.html" class="vv-nav-cta"/);
console.log("PASS: OTP-gated Applicant Login, mandatory conditional profile fields, owner-only PII and email verification and contact-only mobile");
