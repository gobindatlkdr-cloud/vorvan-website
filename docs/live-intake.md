# VORVAN live intake and report review

Use the [score routing and guide release](score-guide.md) after this baseline. The guide release adds a readable score requirement, guide access rules, PDF deletion and a disabled checkout.

## Supabase setup

The target is `vorvan-dev-india` in Mumbai. The [complete SQL](../backend/migrations/20261226182857_live_intake_credit_reports.sql) is a one-time transactional migration for that existing project. It includes the private bucket, Storage object policies, grants, enquiry checks, report ledger, quota functions and private Realtime notifications. Run the [read-only verification](../backend/security/check_live_intake.sql) first. If the migration is already applied, all checks return true. Do not reapply it or run the synthetic fixtures in this project.

A separate project needs the existing VORVAN contact and mobile profile migrations, enabled owner ACL, email authentication, Storage, Realtime, and the existing [Vyn usage function](../backend/vyn-ai-pilot/quota.sql) first. Check for overlapping permissive policies on Storage and Realtime. Keep `vorvan_authz` and `private` outside the exposed Data API schemas.

1. For an existing installation missing this release, run the complete SQL once in the SQL Editor. Keep Auth email OTP length at six. Keep both the new-account and returning-user templates configured for inline codes.
2. Deploy [customer-operations](../backend/customer-operations/index.ts) and [vyn-credit-review](../backend/vyn-credit-review/index.ts) with JWT verification enabled. The latter includes [handler.ts](../backend/vyn-credit-review/handler.ts) and [review.ts](../backend/vyn-credit-review/review.ts). Both verify identity through Auth. Only the existing public FAQ and voice functions retain their public configuration.
3. Keep the existing `GEMINI_API_KEY` in Edge secrets. The review uses the existing Vyn model by default, with an optional `VYN_REVIEW_MODEL` override. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in its server runtime. No private key goes into the site. No billing provider or subscription configuration is required.
4. Publish the matching static files through the repository's main branch. Run the verification SQL. On a controlled account, check a real six-digit sign-in and use a synthetic text PDF. Confirm the original can only be downloaded with the right session. Check the owner queue after MFA and verify that a second applicant cannot open the first applicant’s report. Never use real customer records as test data.

## Product flow

The catalog uses `customer.html?product=` followed by `personal`, `business`, `education`, `short_term` or `credit_card`. The applicant must have a verified email, active session and matching profile. The product survives OTP and first-time intake. Within the same tab a short-lived access token is rechecked with Auth to reopen the dashboard. Signing out clears this handoff. No refresh token is persisted or passed in a URL.

All five products use `public.vorvan_customer_enquiries`. Amounts are whole rupees. For cards, `loan_amount` is the requested limit. A zero income is allowed, including for students. Old rows remain readable. Consent for manual review is recorded as `manual_review_v1` with the server submission timestamp. Collect separate confirmation before any partner disclosure. No lender API receives data automatically.

The owner opens **Customer Profiles & Enquiries** after MFA. The newest 80 enquiries include the relevant profile and the submitted financial fields. Status and reply updates retain the existing revision check and private audit trigger. A private Realtime broadcast sends an empty refresh signal. The panel fetches fresh data through the owner endpoint, with polling while disconnected and a manual refresh. Reports have a separate list with authenticated downloads. No customer or report values appear in the signal.

## Private PDF review

- Use `customer.html?view=guide` or **CIBIL Guide**. The PDF has a separate adult consent step. Only text-based unlocked reports up to 5 MiB and 80 pages are supported. Layouts vary. Scans, locked files, attachments and reports with no clearly labelled current score are rejected. Never ask for a PDF password.
- The Edge Function reads the PDF in memory with pinned unpdf. It looks for repayment, utilisation, overdue and DPD markers. Ambiguous or missing values remain unknown. Only fixed, coarse categories reach Gemini. The file, extracted text, identity, balances, exact scores and IDs stay out of Gemini, public Vyn chat and web search. The user sees a clearly labelled rules-based explanation when the model or its existing shared budget is unavailable. Neither output is a bureau pull or an eligibility decision.
- The database allows ten reservations per applicant per calendar week from Monday 00:00 Asia/Kolkata. A unique slot prevents simultaneous requests exceeding ten. A readable report reserves a slot before storage. A subsequent storage or processing failure may consume it. Unreadable files do not reserve a slot. The global Vyn budget remains separate from this limit.
- The server chooses the UUID and uses the applicant JWT to upload `credit-reports/<user_id>/<report_id>.pdf`. The private object is readable only after completion, via authenticated download by its verified applicant or an enabled owner with an active AAL2 session. No public or signed links, listing, file overwrite or client deletion. The ledger holds consent, status, timestamps and the review.
- There is no automatic deletion job. Process verified privacy requests through the designated owner. Check applicable retention obligations, remove files through the Storage API before deleting metadata or Auth accounts, and include failed or abandoned reservations in reconciliation. Keep current-week slots for quota accounting where permissible. Do not delete Storage metadata directly with SQL.

## Regression checks

The static workflow runs security and Deno tests plus the isolated Postgres scripts in dependency order. For the intercepted applicant and owner tests, use `npm ci --ignore-scripts` then `CHROME_BIN=/path/to/chromium npm test` from `scripts/applicant-auth`. No real sign-in or Gemini calls are used in these tests.
