# VORVAN — Official company website

**Public website:** https://vorvan.co.in/
**Source:** GitHub Pages, `main` branch, custom HTTPS domain.
**Business status:** **VORVAN PRIVATE LIMITED** is registered per the owner's confirmation of 10 November 2026. Homepage and all dynamic Readiness Passport language variants must consistently show this status. This repository does not publish or independently verify the COI/CIN/PAN. Registration does not imply any RBI lending licence, credit bureau access or lender/API agreement.

## Public navigation

- **Home:** five live enquiry products, free Vyn report guidance and applicant login.
- **Loan Categories:** `solutions.html` — product details and direct links to the selected loan or card enquiry.
- **Public educational demos:** homepage `#product-previews` links to `experience.html` (fictional credit awareness), `readiness-passport.html` (trilingual fixed-choice learning), and `vyn-coach-sandbox.html` (offline educational guidance). Those previews remain isolated from real enquiries and credit reports.
- **Partner With Us:** `partners.html` — formal direct LSP/lender API discussion for verified banks and NBFCs only, with its existing institutional enquiry form.
- **About / Contact:** general company information and website support.

**Contact routing:** company information → `info@vorvan.co.in`; support → `support@vorvan.co.in`; institutional page → `partnerships@vorvan.co.in`; legal documents → `legal@vorvan.co.in`. Private admin mailbox `admin@vorvan.co.in` must not appear on public pages. Secure staff login remains privately accessible at `/admin.html`, with server-approved ACL and MFA.

## Security and deployment

- CI in `.github/workflows/static-security.yml` tests local links, first-party scripts, MFA, protected Company Vault and public page consistency.
- Deployment: merge approved and tested changes into `main`; verify that the custom domain serves the latest HTML and CSS.
- Do not commit keys, passwords, secret project files, borrower data or OTPs to this public repository.
- Supabase project `vorvan-dev-india` hosts secured backend; never change the public information site into a live lending service just by enabling a UI control.
- Owner-authenticated vault upload/download and audit logging require real MFA smoke testing before upload of sensitive company files.

## Critical regulatory guardrails

VORVAN facilitates loan and card enquiries for manual team review. Only lenders can approve applications. Obtain separate applicant confirmation before any partner transfer. There is no automated referral, direct bureau pull, approval decision, KYC, disbursement, payment or subscription gateway.

The reference website for the November 2026 refresh was Credila, for navigation architecture and content hierarchy only; no third-party art, copy, styles, code or trademarks were reused.

## Operations

Public partnership queries use the separate bank/NBFC institutional route. Staff perform normal admin work through approved access controls. Before any regulated financial feature is activated, independently verify incorporation documents and obtain all applicable lender/API, privacy, security, legal and owner approvals through separately reviewed changes and testing.

## Live enquiries and score-based Vyn guides (27 December 2026)

[Partner Product Links, owner setup and disclosure](docs/partner-product-links.md) · [Partner link migration](backend/migrations/20261227153212_partner_product_links.sql)

[Score routing and pass SQL](backend/migrations/20261227032036_score_guide_passes.sql) · [Deployment and owner testing](docs/score-guide.md) · [Read-only verification](backend/security/check_score_guide.sql)

Earlier prerequisites — [SQL, Storage and deployment notes](docs/live-intake.md) · [Complete SQL](backend/migrations/20261226182857_live_intake_credit_reports.sql) · [Read-only verification](backend/security/check_live_intake.sql)

### Applicant email OTP and contact profiles

- `customer.html` uses the standalone Supabase Auth SDK with an in-memory session and a ten-minute, tab-scoped access-token handoff for catalog navigation. Refresh credentials stay in memory. The applicant enters their email and then the six-digit code on the same page. The client ignores URL sessions and checks the confirmed email through Auth before loading a profile.
- Configure Supabase Auth to send six-digit email codes through Custom SMTP. The email templates for new and returning applicants should include `{{ .Token }}`. Keep SMTP credentials in Supabase only.
- The existing `contact_enquiry_v1_2026_11_11` policy checks the authenticated user ID and email. New profiles use this version. The mobile-specific version is reserved for previously phone-verified data.
- On first submission the form requires explicit consent, a self-reported +91 mobile, name, father's name, address and occupation. The existing `public.vorvan_customer_intake_profiles.phone` stores ten national digits. Applicants can update permitted personal and work fields. The database denies changes to the mobile, identity and consent fields.
- The existing profile schema is retained. [Optional read-only SQL check](backend/security/check_applicant_email_otp.sql) shows the live constraints, policy and grants without reading applicant data. Run the synthetic fixtures under `backend/sandbox` only in an isolated database.
- Nonbinding enquiries remain in `public.vorvan_customer_enquiries`. The separate Owner queue requires the server-side ACL and AAL2 MFA. CIBIL Guide uses private uploaded PDFs only. The independent demo engine still uses fictional examples.
- The sample at `applicant-form-preview.html` remains a read-only design preview. The November SMS implementation notes are historical and do not apply to email login.

### Rebuild and verify

GitHub Pages serves the committed Auth module from the same origin. From `scripts/applicant-auth`, run `npm ci --ignore-scripts` and `npm run build` to rebuild it. Run `CHROME_BIN=/path/to/chrome npm test` with Chrome or Chromium installed. The browser suite intercepts all requests and exercises synthetic signup, profile editing, returning users and sign-out. It sends no emails.

For a live delivery check, use a controlled mailbox. Verify that both new and returning logins receive a six-digit code and that the browser stays on the applicant page. Never share a code or add a real applicant record to tests.

- Support & Complaints VOR-013 is a verified merged **synthetic Admin-only lifecycle sandbox**, not a live customer grievance intake or enforceable SLA. Real complaint audit, regulated escalation/retention and genuine role E2E still need independent approval and testing.
