# Partner Product Links

## Set up a product

1. Sign in at /admin.html and complete the existing owner authenticator check.
2. Choose **Partner Product Links**. Each product starts unconfigured. Paste the lender-approved corporate HTTPS URL and check the domain displayed below the field.
3. Choose **Save link** and confirm the destination. Replace a link by saving a different URL, or choose **Remove** to withdraw it. Reload to see saved changes from another session. A stale edit cannot overwrite a newer version.
4. Use the official direct application page. Do not paste a private login URL, an individual customer's link, a token, a personal contact, a messaging link or an unverified short link. The site checks URL format and blocks common unsafe destinations. VORVAN must independently confirm the lender’s regulatory status, authorised domain, referral agreement and any downstream redirects.

## What applicants see

The five cards on solutions.html and index.html open customer.html with the selected product. The sign-in and report flow preserve the selection. The dashboard, CIBIL Guide and Loan enquiry view offer **Continue to Lender Application ↗** when a destination is configured and the existing latest readable score is at least 700. A missing or lower score keeps the existing manual-review contact. A missing link leaves the free VORVAN enquiry option in place for eligible applicants. A paid guide has no effect on routing.

The authenticated preview returns the domain and version. On a click, Supabase checks the live session, profile, latest score and same link revision again. The browser opens that corporate URL in the same tab without a referrer. No applicant parameters, PDF, score, form fields or auth tokens are appended. Any fixed campaign parameters are supplied by the owner. The lender operates the external page. Previously disclosed URLs may be copied, so only publish links the lender intends applicants to receive.

**My enquiries** records the latest link request per product with the destination domain and time. It cannot confirm a successful page load, application submission, decision or disbursement. There is no lender status API. Normal VORVAN enquiries, status transitions, the owner queue and staff audit remain separate. Contact applicants through My enquiries and support@vorvan.co.in only. The reply guard rejects phone numbers, external contact links and other email addresses. No automatic email notifications or messaging service are added.

## Deployment and checks

Use [partner product SQL](../backend/migrations/20261227153212_partner_product_links.sql) once after the [score and access migration](score-guide.md), then deploy the matching static files. The SQL requires the existing verified-applicant, score and owner AAL2 helpers. It does not alter passwords, MFA, Storage, pass pricing or lender integrations. Run [metadata checks](../backend/security/check_partner_product_links.sql) to verify flags and the number of configured destinations.

The [SQL fixtures](../backend/sandbox/partner_product_links_tests.sql) run only in an isolated test database. The browser scenarios in scripts/applicant-auth/test-partner-links.cjs intercept all network requests, including navigation to the lender. Run them with the other browser checks under scripts/applicant-auth using npm test and CHROME_BIN set to a local Chromium binary.
