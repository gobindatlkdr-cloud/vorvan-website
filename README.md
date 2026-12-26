# VORVAN — Official company website

**Public website:** https://vorvan.co.in/
**Source:** GitHub Pages, `main` branch, custom HTTPS domain.
**Business status:** **VORVAN PRIVATE LIMITED** is registered per the owner's confirmation of 10 November 2026. Homepage and all dynamic Readiness Passport language variants must consistently show this status. This repository does not publish or independently verify the COI/CIN/PAN. Registration does not imply any RBI lending licence, credit bureau access or lender/API agreement.

## Public navigation

- **Home:** overview and four **planned** loan categories (personal, business, education and short-term).
- **Loan Categories:** `solutions.html` — separate anchored category descriptions and a clearly fictional product demo.
- **Public educational demos:** homepage `#product-previews` links to `experience.html` (fictional credit awareness), `readiness-passport.html` (trilingual fixed-choice learning), and `vyn-coach-sandbox.html` (offline educational guidance). These are live static pages only; no CIBIL, loan, KYC, billing or customer consent services are activated.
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

VORVAN is **not** a bank, NBFC, currently approved LSP, licensed credit bureau or lender. Customer account opening, bureau reports, KYC, loan applications, disbursement and payment processing are **not live**. No lender rates, eligibility decisions, approval claims or customer data collection is implied by the four educational categories.

The reference website for the November 2026 refresh was Credila, for navigation architecture and content hierarchy only; no third-party art, copy, styles, code or trademarks were reused.

## Operations

Public partnership queries use the separate bank/NBFC institutional route. Staff perform normal admin work through approved access controls. Before any regulated financial feature is activated, independently verify incorporation documents and obtain all applicable lender/API, privacy, security, legal and owner approvals through separately reviewed changes and testing.

## Applicant email OTP and contact profiles (26 December 2026)

- `customer.html` uses the standalone Supabase Auth SDK with an in-memory session. The applicant enters their email and then the six-digit code on the same page. The client ignores URL sessions and checks the confirmed email through Auth before loading a profile.
- Configure Supabase Auth to send six-digit email codes through Custom SMTP. The email templates for new and returning applicants should include `{{ .Token }}`. Keep SMTP credentials in Supabase only.
- The existing `contact_enquiry_v1_2026_11_11` policy checks the authenticated user ID and email. New profiles use this version. The mobile-specific version is reserved for previously phone-verified data.
- On first submission the form requires explicit consent, a self-reported +91 mobile, name, father's name, address and occupation. The existing `public.vorvan_customer_intake_profiles.phone` stores ten national digits. Applicants can update permitted personal and work fields. The database denies changes to the mobile, identity and consent fields.
- **No migration is required** on vorvan-dev-india. [Optional read-only SQL check](backend/security/check_applicant_email_otp.sql) shows the live constraints, policy and grants without reading applicant data. Run the synthetic fixtures under `backend/sandbox` only in an isolated database.
- Nonbinding enquiries remain in `public.vorvan_customer_enquiries`. The separate Owner queue requires the server-side ACL and AAL2 MFA. The credit guide uses fictional scores only.
- The sample at `applicant-form-preview.html` remains a read-only design preview. The November SMS implementation notes are historical and do not apply to email login.

### Rebuild and verify

GitHub Pages serves the committed Auth module from the same origin. From `scripts/applicant-auth`, run `npm ci --ignore-scripts` and `npm run build` to rebuild it. Run `CHROME_BIN=/path/to/chrome npm test` with Chrome or Chromium installed. The browser test intercepts all requests and exercises synthetic signup, profile editing, returning users and sign-out. It sends no emails.

For a live delivery check, use a controlled mailbox. Verify that both new and returning logins receive a six-digit code and that the browser stays on the applicant page. Never share a code or add a real applicant record to tests.

- Support & Complaints VOR-013 is a verified merged **synthetic Admin-only lifecycle sandbox**, not a live customer grievance intake or enforceable SLA. Real complaint audit, regulated escalation/retention and genuine role E2E still need independent approval and testing.
