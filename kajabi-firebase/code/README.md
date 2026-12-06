# Kajabi to Firebase access bridge (draft, not deployed)

Customers buy a course on Kajabi, click **Open my reports** on the course page, and land in a
Firebase app on your own subdomain (for example `app.[your-domain].com`) where they see only their
own reports. Rough draft by Tosco for review. Nothing here has been deployed or run against a
live Kajabi or Firebase account.

## The one rule

Never trust an email (or any id) that arrives in a URL or from page JavaScript. Anyone can type
`?email=someone@else.com`. Here, **identity** comes from Firebase (the customer proves they own
the inbox) and **entitlement** comes from Kajabi (purchase webhook and, on Pro, the Public API).
The app and the Firestore rules only look at **custom claims**, which only the server can set.

## What is in this folder

| Path | What it does |
| --- | --- |
| `functions/src/index.ts` | Cloud Functions (2nd gen, TypeScript): `kajabiWebhook`, `refreshAccess`, `requestAccessLink`, `redeemAccessLink`, `kajabiNightlySync` |
| `functions/src/payload.ts` | Reads both documented Kajabi purchase payload styles |
| `functions/src/kajabi.ts` | Tiny Kajabi Public API client (token, find customer, list offers) |
| `firestore.rules` | `users/{uid}/reports/*` readable only by the owner with `kajabi_access == true` |
| `client/kajabi-lesson-block.html` | Button for a Kajabi Custom Code block. Passes no identity on purpose |
| `client/app-signin.js` | App-side sign-in (email link or single-use link) and the claim gate |
| `firebase.json`, `functions/.env.example` | Project config and the settings you need to fill in |

## Requirements (from the vendors' docs, check your plan)

- Kajabi webhooks: Growth or Pro plan. Public API: current Pro plan (legacy Pro: paid add-on).
- Code editor (Liquid templates): Pro plan. Custom code blocks: all plans.
- Firebase Cloud Functions: Blaze (pay-as-you-go) plan to deploy. Emulators work on any plan.
- Approach B emails via the "Trigger Email from Firestore" extension and an SMTP provider.
  Google says Firebase Extensions shut down on March 31, 2027, so plan a replacement sender.

## Setup order

1. `cd functions && npm install && npm run typecheck`
2. Secrets: `firebase functions:secrets:set KAJABI_WEBHOOK_SECRET` (32+ random characters).
   If you have the Pro plan API: also `KAJABI_CLIENT_ID` and `KAJABI_CLIENT_SECRET`
   (Kajabi: Settings > Public API > Create User API Key). Otherwise set both to `unused`.
3. Copy `functions/.env.example` to `functions/.env` and fill `ALLOWED_OFFER_IDS`, `APP_ORIGIN`.
4. Firebase console: Authentication > Sign-in method > enable Email/Password and Email link.
   Authentication > Settings > Authorized domains > add `app.[your-domain].com`.
5. Hosting: Hosting > Add custom domain > add the TXT and A records it shows at your DNS host.
   SSL is issued automatically (Google says within 24 hours of the A records).
6. If you use Approach B on 2nd gen functions, give the default Compute Engine service account
   the **Service Account Token Creator** role (needed by `createCustomToken`).
7. Deploy (owner does this, not part of this draft): `firebase deploy --only functions,firestore,hosting`.
8. Kajabi: Sales > Offers > your offer > ... > Webhooks > Purchase Webhook URL:
   `https://[region]-[project-id].cloudfunctions.net/kajabiWebhook?key=[KAJABI_WEBHOOK_SECRET]`
9. Kajabi: Products > Courses > your course > lesson > add the block from `client/kajabi-lesson-block.html`.
10. Make one real test purchase and read the function log. Adjust `payload.ts` if the shape differs.

## Approaches

- **A (recommended): webhook + Firebase email link + custom claims.** Free email sending by
  Firebase, least code. Refunds need the nightly sync (Pro API) or manual removal.
- **B: single-use link + custom token.** Only buyers ever get an email; you control the email and
  expiry (15 min, single use). Needs an email provider and more code.
- **C: live Kajabi API check at every sign-in** (`KAJABI_API_ENABLED=true`). Kajabi is the
  source of truth, so refunds and removed offers apply at next sign-in. Needs Pro and adds API
  latency; Kajabi does not publish rate limits.

## What we could not confirm from public docs

- Kajabi does not document a signature on outbound webhooks, so the shared secret in the URL (or a
  Zapier header) is the gate. Treat the URL as a password. On Pro, the API re-check removes the
  need to trust the body at all.
- The exact JSON nesting of the per-offer Purchase webhook is not shown in Kajabi's help article.
- Kajabi documents no refund or cancellation webhook. The Public API exposes `deactivated_at`
  on purchases and a customer's offers list, which the sync uses.
- Kajabi's theme docs do not list a Liquid object for the signed-in member. Even if one exists,
  a value printed into the page is still client data and must not be trusted as proof.
- The Public API token request encoding and `expires_in`; handled defensively in `kajabi.ts`.

## Type check

`tsc --noEmit` passed with TypeScript 5.9.3, firebase-functions 7.4.0, firebase-admin 14.5.1
(checked in a scratch copy on 2026-12-06). `client/app-signin.js` passed `node --check`.
`firestore.rules` was not run through the emulator; test with `firebase emulators:start` before use.
