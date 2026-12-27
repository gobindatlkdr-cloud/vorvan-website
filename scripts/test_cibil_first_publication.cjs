/** VORVAN CIBIL-first website release and real customer contact enquiry safety.
 * No PII fixtures or actual customer accounts in tests.
 */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const read=path=>fs.readFileSync(path,"utf8");
const home=read("index.html"),customer=read("customer.html"),js=read("assets/customer-portal.js");
const engine=read("assets/customer-journey-engine.js"),admin=read("assets/admin.js");
const sql=read("backend/migrations/20261111_customer_contact_enquiry_rls.sql");
const queue=read("assets/customer-admin-queue.js"),edge=read("backend/customer-operations/index.ts");
const css=read("assets/refresh.css"),customerCss=read("assets/customer-portal.css");
assert.match(home,/href="customer\.html" class="vv-customer-cta"/,"Prominent customer login must be separate from partner button");
assert.match(home,/href="partners\.html" class="vv-nav-cta"/,"Partner With Us must remain available");
assert.match(home,/id="vv-flow-title"/);
assert.match(home,/id="cibil-guide"/);
assert.match(home,/See a problem/);
assert.match(home,/id="vv-loans-title"/);
for(const text of ["CIBIL Guide","7-day","Unknown account","Education Loan","Personal Loan","Business Loan","Short-Term / Instant Micro Loan"]){
 // The explicit unknown account issue lives in the customer journey; homepage markets it without capturing private records.
 if(text==="Unknown account")assert.match(home,/Unknown account/i);
 else assert.ok(home.includes(text),"missing homepage "+text);
}
assert.match(home,/Instant Email Verification Live/);
assert.doesNotMatch(home,/Customer login and live bureau access remain disabled/);
assert.match(customer,/id="customer-portal"/);
assert.match(customer,/assets\/customer-portal\.js\?v=20261227-partners/);
assert.match(customer,/connect-src https:\/\/kukfpsqujlutlgwndplh\.supabase\.co/);
assert.match(customer,/script-src 'self'/);
assert.match(customer,/noindex,follow/);
assert.match(js,/supabase\.auth\.signInWithOtp/);
assert.match(js,/supabase\.auth\.verifyOtp/);
assert.match(js,/supabase\.auth\.getUser/);
assert.match(js,/email_confirmed_at/);
assert.match(js,/\/rest\/v1\/vorvan_customer_intake_profiles/);
assert.match(js,/\/rest\/v1\/vorvan_customer_enquiries/);
assert.doesNotMatch(js,/ensureDemo|score_viewed|DEMO_PASSCODE|chooseCategory/);
for(const field of ["loan_amount","monthly_income","employment_type","city","pin_code","enquiry_consent"]){
 for(const source of [js,queue,edge])assert.ok(source.includes(field),field);
}
assert.match(js,/vyn-credit-review/);assert.match(js,/vorvan_report_quota/);
assert.match(js,/sessionStorage\.removeItem/);
assert.match(js,/getUser\(saved.token\)/);
assert.doesNotMatch(js,/innerHTML|api\.phonepe|PHONEPE_SALT|PHONEPE_CLIENT|razorpay/i);
assert.match(js,/phonepe-checkout/);
assert.match(js,/vorvan_my_guide/);
assert.match(js,/vorvan_partner_destination/);
assert.match(js,/Continue to Lender Application ↗/);
assert.match(js,/referrerPolicy="no-referrer"/);
assert.match(js,/vorvan_my_partner_history/);
assert.match(admin,/Partner Product Links/);
assert.match(read("admin.html"),/id="product-links-tab" hidden/);
assert.match(read("solutions.html"),/support@vorvan.co.in/);
assert.doesNotMatch(js,/rest\/v1\/vorvan_credit_reports/);
assert.match(queue,/vorvan_owner_guide_test/);
assert.match(customer,/refund-policy\.html/);
assert.match(read("refund-policy.html"),/5–7 business days/);
assert.match(queue,/vorvan-owner-intake/);
assert.match(engine,/real_bureau_requests:0/);
assert.match(engine,/real_loan_offers:0/);
assert.match(engine,/real_applications:0/);
assert.match(engine,/real_subscriptions:0/);
assert.doesNotMatch(js,/localStorage|refresh_token|service_role|sb_secret_/);
assert.doesNotMatch(js,/\/rest\/v1\/loan_applications/);
assert.match(sql,/alter table public\.vorvan_customer_intake_profiles enable row level security/);
assert.match(sql,/alter table public\.vorvan_customer_enquiries enable row level security/);
assert.match(sql,/coalesce\(\(auth\.jwt\(\)->>'is_anonymous'\)::boolean,false\)=false/);
assert.match(sql,/grant insert\(user_id,full_name,email,phone,work_category,work_details,consent_version\)/);
assert.match(sql,/grant insert\(user_id,loan_category,enquiry_topic,message\)/);
assert.match(sql,/revoke all on public\.vorvan_customer_enquiries from public, anon, authenticated/);
assert.match(admin,/if\(area==="customers"\)/);
assert.match(admin,/state\.role!=="owner"/);
assert.match(edge,/claims\.aal!=="aal2"/);
assert.match(edge,/rows\[0\]\?\.admin_role!=="owner"/);
assert.match(edge,/owner_only:true/);
assert.match(edge,/real_credit_scores:0/);
assert.match(edge,/loan_approved:false/);
assert.match(queue,/owner AAL2|OWNER AAL2|Owner \/ AAL2 MFA/);
assert.match(queue,/Applicant Profiles & Loan Enquiries/);
assert.match(css,/\.vv-credit-help/);
assert.match(css,/\.vv-help-grid/);
assert.match(css,/\.vv-help-illustration/);
assert.match(customerCss,/\.cp-scenario-switch/);
assert.match(customerCss,/\.cp-example-outcome/);
assert.match(read("privacy.html"),/27 December 2026/);
assert.match(read("terms.html"),/27 December 2026/);
assert.doesNotMatch(home,/href="admin\.html"/,"private admin must not appear in public navigation");
assert.doesNotMatch(home,/Apply Now\s*<\/a>/i,"no loan application CTA");
console.log("PASS: CIBIL-first marketing and email OTP-gated applicant profile, owner inbox and live enquiries and credit report guide");
