# VORVAN single-payment guide and enquiry routing

## Deployment on vorvan-dev-india

The site uses GitHub Pages and the existing Supabase project in Mumbai. It has no live payment processor. Keep checkout disabled during testing.

1. Confirm the [live intake and private Storage baseline](live-intake.md) is installed. Run the [score and pass SQL](../backend/migrations/20261227032036_score_guide_passes.sql) once on the existing project using migrations or SQL Editor. Skip it if the score and pass release is already installed. It reuses the existing private credit-reports bucket and changes no existing profile data or owner ACL. The scripts under backend/sandbox are exclusively for a disposable local database.
2. Deploy [vyn-credit-review](../backend/vyn-credit-review/index.ts), [customer-operations](../backend/customer-operations/index.ts) and [phonepe-checkout](../backend/phonepe-checkout/index.ts) from the full function directories with JWT checks on. Keep GEMINI_API_KEY in Supabase Edge secrets. Keep the public FAQ and public Vyn chat on their existing independent authentication settings. Deploy their updated copy too. Publish the matching static pages and scripts. A pre-release client needs a reload to use the new report consent.
3. Run [metadata verification](../backend/security/check_score_guide.sql) and the [previous intake checks](../backend/security/check_live_intake.sql). All flags should be true. Keep OTP length at six, the existing owner MFA requirements, private Storage policies and authenticated Realtime queue. Do not restore direct browser access to the review column.
4. To pause new guide uploads, disable the review endpoint and display a maintenance message. Leave the score gate and column restrictions in place. Reverting to the old upload function or client alone is unsafe and incompatible with this schema. Preserve the payment ledger.

## How to test without charging anyone

1. Use a controlled applicant account with a verified email and a saved profile. Use only your own report in production. Use the isolated synthetic tests for boundary values. Do not send personal reports to public Vyn chat.
2. In a separate session open /admin.html, complete owner MFA, then open **Customer Profiles & Enquiries → 7-Day AI Guide · Owner test**. Select that applicant, check the email, then choose **Enable guide test**.
3. Open **CIBIL Guide → Refresh access** in the applicant session. For a report below 750, look for the test expiry, repayment, utilisation and overdue or DPD explanations and seven daily steps. The owner can revoke the grant in the same control. Refresh again to see the lock. Every new read checks the server. Content already read cannot be recalled.
4. Test access lasts up to 168 hours. It does not insert a purchase, reset the upload quota, change the score or unlock a loan enquiry. An enabled owner and an active AAL2 session are required on the server. Grants and revocations are recorded separately in private.vorvan_guide_previews.

## Routing and data

| Latest readable score | Enquiry form | New report guidance |
| --- | --- | --- |
| Missing, including earlier unscored uploads | Blocked, free manual review through support@vorvan.co.in | No purchase offer |
| 300–699 | Blocked for all five products, including cards | Factor headings and pass dialog |
| 700–749 | Open with a free skip option | Optional pass dialog |
| 750–900 | Open | Full report guide free, no checkout |

The score is a routing aid from an applicant-supplied file. It is unverified and cannot substitute for lender checks. The Vyn server reads explicit labels using deterministic PDF parsing. It rejects ambiguous, unsupported and missing scores without guessing. It cannot verify the document's authenticity. A failed attempt does not replace the last accepted score. A restrictive PostgreSQL policy enforces the same threshold independently of any guide purchase. The lender decides credit terms. No bureau is queried.

Only coarse factor categories reach Gemini. A labelled checklist replaces the AI output when the model fails, gives an unsafe response or hits the existing shared budget. The upload returns only the report ID. The signed-in guide RPC returns an applicant's own scores, headings and applicable details. Earlier free reviews stay free. A new report at 750+ is free on its own merits. Below that, the active guide covers detailed reviews of accepted re-uploads. The original upload and new score checks stay free so expired users can qualify without buying education. The ten per week cap resets Monday at 00:00 IST.

**Delete My Uploaded PDF** removes the original through Storage after server verification of ownership. The server checks the object is gone before marking deletion. Scores, factor summaries, guidance, access history, consent and weekly usage remain. Handle requests for broader erasure through legal@vorvan.co.in subject to retention obligations. Do not delete Storage metadata directly. Review abandoned reservations and failed uploads as described in the baseline.

## Payments remain disabled

The app sends an authenticated empty POST to the quote-only function. It rejects client pricing, order IDs, activation flags and target user IDs. No redirect, charge, recurring mandate, fake payment or purchase occurs. Orders can only be written by trusted server code. The database validates the first payment of ₹19 and later renewals of ₹29, including GST, and assigns 168 hours at activation. It prevents overlaps and duplicate gateway order IDs. A failed order or owner test is not a purchase. A previously activated and subsequently refunded starter remains part of purchase history.

Before any paid release,

- Confirm the merchant contract and the exact API generation with PhonePe. Keep legacy PHONEPE_MERCHANT_ID, PHONEPE_SALT_KEY and PHONEPE_SALT_INDEX separate from the current [Standard Checkout client credentials](https://github.com/PhonePe/phonepe-pg-sdk-node) PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET and PHONEPE_CLIENT_VERSION. Use only the set issued for the approved integration, in server secrets. Adding keys alone never enables payment.
- Build server-created random merchant orders, persist the authenticated owner and expected INR amount, verify callbacks and independently reconcile final status, merchant, order and paise amount (1900 or 2900) with PhonePe before any paid transition. A browser return or success query parameter proves nothing. Test failure, duplicate, reversal, late settlement, refunds and reconciliation in the merchant sandbox. Implement support and refund processing before activation.
- Review consent, retention, data residency, lender contracts, score messaging, GST and consumer rights with counsel and the lender compliance team. Keep education independent of applications, referrals and lender processing. Review the [RBI Digital Lending Directions](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12848&Mode=0), CICRA and applicable credit-information, privacy and consumer rules. A published refund page does not confer regulatory or gateway approval.

## Regression coverage

The static workflow runs isolated PostgreSQL migrations and [fixtures](../backend/sandbox/score_guide_tests.sql) in order. Run the browser tests as described in [live intake](live-intake.md). The [PDF tests](../backend/tests/vyn_credit_review.test.ts) and [checkout tests](../backend/tests/phonepe_checkout.test.ts) use synthetic records and mocked outbound requests.
