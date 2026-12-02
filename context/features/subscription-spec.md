# Subscription Page Spec

## Overview

Build the student's **`/subscription`** page ("Abonnement"): see which study years are active and until when, and activate or renew a year. New accounts land here after registering, and every "Activer un code" / "Renouveler" link in the app already points here.

A year can be activated in **three ways**:

| # | Method | How it works | Status in this feature |
| - | ------ | ------------ | ---------------------- |
| 1 | **Code d'activation** | The student bought a printed code (faculty, bookshop, reseller). They type it, the year is activated instantly. | Built |
| 2 | **Paiement en ligne** (EDAHABIA / CIB via Chargily) | Online checkout. | **Disabled button "Bientôt"**: Chargily is its own feature later |
| 3 | **Reçu de paiement** (CCP / BaridiMob / Algérie Poste) | The student pays by CCP transfer or at the post office, then uploads a photo of the receipt. An admin checks it and approves or rejects. | Built (student upload + minimal admin review) |

> ⚠️ **Check the latest docs before coding** (Context7 or `node_modules/next/dist/docs`): Next 16 Server Actions (`refresh`, `updateTag`, `serverActions.bodySizeLimit`), Prisma 7 transactions and raw SQL, the AWS S3 SDK for Cloudflare R2 (presigned URLs). Do not rely on memory.

## Business rules

### 1. Renewal starts at the current expiry

Decided by the owner: renewing never loses days.

- When a year is activated for a user (any method), compute the window **in one place** (`grantYear`, see Architecture):
  - `coverageEnd` = latest `expiresAt` of the user's subscriptions **for that same study year** (`null` if none, or if it is already in the past).
  - `startsAt = coverageEnd ?? now`, `expiresAt = startsAt + 1 year`.
- A renewal therefore creates a **future** subscription (`startsAt` in the future). Consequences:
  - **Access** (`getAccessibleStudyYearIds`) must also require `startsAt <= now`. Today it only checks `expiresAt > now`, which would be wrong for a stacked subscription (harmless while the current one covers the gap, but wrong if the current one is ever revoked).
  - **Displays** (sidebar status block, dashboard "Mes abonnements", this page) show the **coverage end** per year (the latest `expiresAt`), so "Expire dans 12 jours" disappears right after a renewal. The upcoming period is shown as "Renouvelé jusqu'au …".
- Concurrency: two grants for the same user and year at the same moment (e.g. a code and an approved receipt) must not both read the same `coverageEnd`. Inside the grant transaction, take a Postgres advisory lock on `(userId, studyYearId)` (`pg_advisory_xact_lock(hashtext(userId || ':' || studyYearId))`) before reading `coverageEnd`.
- Résidanat stacks only with Résidanat. A 3A subscription and a Résidanat subscription are independent.

### 2. Approval code (Business Rule 2 of the overview, unchanged except the dates)

- Normalize: trim, uppercase, remove spaces, accept with or without dashes, then format as `XX-XXXX-XXXX` (seed codes are `TQ-XXXX-XXXX`). Validate with Zod before touching the database.
- One transaction: atomic claim `updateMany({ where: { code, usedAt: null, validUntil: { gt: now } }, data: { usedAt: now, usedById } })`; `count !== 1` → one **generic** error "Code invalide, déjà utilisé ou expiré." (never say which).
- Then `grantYear(tx, …, source: "CODE", approvalCodeId)` for **the code's own year**.
- `usedAt` is the "used" flag, never `usedById` (it becomes `NULL` when the user deletes their account).
- Requires a verified email. Rate-limited: new `redeem-code` bucket, 5 attempts per 15 min per user **and** per IP (a code-guessing guard).

### 3. Payment receipt (new)

**Student side**

- Choose the year → see the **amount** (`priceDzd`) and the **payment details** to pay to (CCP number + key, RIP for BaridiMob, account name), each with a copy button.
- Upload **one photo** of the receipt (or a BaridiMob screenshot), plus optional fields: transaction reference, payment date, a short note.
- Requires a verified email. Rate-limited (`payment-proof` bucket). At most **one pending receipt per user and year**: a second one is refused with "Tu as déjà un reçu en attente pour cette année."
- After upload, a "Mes demandes" card shows the status: **En attente** (with "Vérification sous 24 h" or similar), **Approuvé** (with the new expiry), or **Refusé** (with the admin's reason and a "Renvoyer un reçu" button).

**Admin side (minimal review queue, admins only)**

- `/admin/payments`: pending receipts, oldest first. Each row shows the student (name, email), year, amount expected, upload date, reference and note; clicking opens the image full size (zoomable) next to the details.
- **Approuver** → one transaction: claim the receipt (`updateMany` where `status = PENDING` → `APPROVED`, so a double click or two admins can't approve twice), then `grantYear(tx, …, source: "RECEIPT", paymentProofId)`, then an `AuditLog` row.
- **Refuser** → a reason is required (pick from a short list + free text: "Montant incorrect", "Reçu illisible", "Reçu déjà utilisé", "Autre"), status `REJECTED`, `AuditLog` row.
- The student gets an email in both cases (Resend, same helper as the auth emails).
- **Duplicate guard**: store the SHA-256 of the image file and the transaction reference. If either matches another receipt, the admin sees a red "Reçu possiblement déjà utilisé" warning with a link to the other one. (Not a hard block: the admin decides.)
- Sub admins **cannot** review receipts (the overview's roles table gives money-related actions to the admin only).

### 4. Online payment (Chargily)

- Shown as a disabled option: "Paiement en ligne (EDAHABIA / CIB)" with a "Bientôt" badge. No code, no API keys, no route in this feature.

## Data model changes (one migration)

```prisma
enum SubscriptionSource {
  CODE
  PAYMENT       // Chargily, later
  RECEIPT       // NEW: approved payment receipt
  ADMIN_GRANT
}

enum PaymentProofStatus {
  PENDING
  APPROVED
  REJECTED
}

model PaymentProof {
  id              String             @id @default(cuid())
  userId          String?            @map("user_id")       // SetNull: financial records outlive accounts
  studyYearId     String             @map("study_year_id")
  amountDzd       Int                @map("amount_dzd")    // price at upload time
  imageKey        String             @map("image_key")     // object key in the PRIVATE R2 bucket
  imageSha256     String             @map("image_sha256")
  reference       String?                                  // transaction number typed by the student
  paidOn          DateTime?          @map("paid_on")
  note            String?            @db.Text
  status          PaymentProofStatus @default(PENDING)
  rejectionReason String?            @map("rejection_reason") @db.Text
  reviewedById    String?            @map("reviewed_by_id")
  reviewedAt      DateTime?          @map("reviewed_at")
  createdAt       DateTime           @default(now()) @map("created_at")

  user         User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  studyYear    StudyYear     @relation(fields: [studyYearId], references: [id], onDelete: Restrict)
  reviewedBy   User?         @relation("ProofReviewedBy", fields: [reviewedById], references: [id], onDelete: SetNull)
  subscription Subscription?

  @@index([status, createdAt])
  @@index([userId, studyYearId, status])
  @@index([imageSha256])
  @@index([reference])
  @@map("payment_proofs")
}

// Subscription gets: paymentProofId String? @unique @map("payment_proof_id")
//   + relation to PaymentProof (onDelete: Restrict)
```

Hand-written SQL in the migration (`--create-only`, edit, apply):

- Replace `subscriptions_source_check` so each source has exactly its own reference: `RECEIPT` ⇔ `payment_proof_id IS NOT NULL` and the other two references `NULL`; the existing rules for `CODE`, `PAYMENT` and `ADMIN_GRANT` also require `payment_proof_id IS NULL`.
- Partial unique index: one pending receipt per user and year: `CREATE UNIQUE INDEX payment_proofs_one_pending ON payment_proofs (user_id, study_year_id) WHERE status = 'PENDING';`
- Update the overview's schema section and deletion-rules table to match.

> **Why a separate `PaymentProof` table instead of reusing `Payment`?** `Payment` is built around Chargily (`checkoutId` required and unique, webhook status). A receipt has a different life cycle (image, human review, rejection reason). Keeping them apart keeps both clean; the admin revenue numbers later sum approved receipts + paid Chargily payments.

## Storage (receipt images)

- **Cloudflare R2, private bucket** (the stack's planned storage). Receipts contain names and account numbers: they are **never public**. No `R2_PUBLIC_URL` for them.
- Upload through a Server Action (no direct client upload in v1): validate **size ≤ 5 MB** and the **real type from the file's first bytes** (JPEG, PNG, WebP; not just the extension or `File.type`), then `PutObject` with a random key `receipts/<yearSlug>/<cuid>.<ext>`. Set `serverActions.bodySizeLimit` accordingly.
- **Resize on the client before upload** (canvas → JPEG, max 1600 px, quality ~0.8): phone photos go from 4–8 MB to ~300 KB, which matters on Algerian mobile data. The server still re-checks everything.
- Admins view an image through a **short-lived presigned GET URL** (5 min) generated after `requireRole("ADMIN")`.
- New env vars (`.env.example`): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_RECEIPTS_BUCKET`. Without them in development, uploads fail with a clear French message ("Envoi de reçu indisponible pour le moment") and a server warning; the rest of the page works.
- Retention (suggestion): delete the image from R2 90 days after review (approved or rejected) and keep the database row. To decide (see Open questions).

## Page design

Mobile-first (375 px), French, light/dark, same card style and skeletons as the dashboard. Sections in this order:

1. **Header**: "Abonnement" + one-line summary ("2 années actives · prochaine expiration le 20 déc. 2026").
2. **Email banner** (existing `EmailVerificationBanner`) when unverified: the code form and the receipt upload are disabled with "Confirme ton email pour activer une année".
3. **"J'ai un code"** card, first because it is the most common way. One large input:
   - monospace, auto-uppercase, dashes inserted while typing, paste-friendly (`TQ7K2P9XWD` → `TQ-7K2P-9XWD`), `autocomplete="off"`, `autocapitalize="characters"`, `spellcheck=false`.
   - "Activer" button with the in-button spinner (`SubmitButton`).
   - Success: toast "3ème année activée jusqu'au 2 déc. 2027 🎉", the card shows the result, and the shell (year switcher, sidebar) refreshes via `refresh()`.
   - Anchor `#code`: the dashboard's "Activer un code" links go to `/subscription#code`.
4. **"Mes abonnements"**: one row per year the user has or had, coverage end first:
   - year name, badge **Actif** / **Expire bientôt** (< 30 days, same rule as the sidebar) / **Expiré**, "jusqu'au …", days left, a thin progress bar of the year elapsed, source label ("Code", "Reçu", "Offert"),
   - "Renouvelé jusqu'au …" when a future period exists,
   - Résidanat row says "Donne accès à toutes les années",
   - action "Renouveler" → scrolls to that year in section 5.
   - Empty state for a new account: "Tu n'as pas encore d'année active. Active un code ou choisis une année ci-dessous."
5. **"Acheter une année"**: a grid of year cards (1 column on mobile, 2 on tablet, 3 on desktop), sorted by `sortOrder`:
   - name, price ("4 500 DA"), what it unlocks, the user's status ("Active jusqu'au …" / "Non activée").
   - If the user has an active **Résidanat**, the other years show "Inclus dans ton Résidanat" and no buy button (avoid paying twice).
   - Clicking a card opens a **sheet** (bottom sheet on mobile, side sheet on desktop) with two options:
     - **Reçu CCP / BaridiMob**: amount, payment details with copy buttons, numbered steps (1. Paie le montant exact. 2. Prends le reçu en photo. 3. Envoie-le ici.), the upload field with a preview and a "Changer la photo" button, optional reference/date/note, "Envoyer le reçu".
     - **Paiement en ligne**: disabled, "Bientôt" badge.
   - For an active year the sheet says "Prolonge jusqu'au <current expiry + 1 an>" so the renewal rule is visible.
   - Empty state when there are no active study years (production currently has none): "Les abonnements seront bientôt disponibles."
6. **"Mes demandes"** (only when the user has receipts): status chips (En attente / Approuvé / Refusé), date, year, amount, rejection reason, "Renvoyer un reçu" on rejected ones.

Sidebar / dashboard links keep working; `SubscriptionStatus`'s `?year=` link scrolls to that year's card.

## Architecture

- `src/lib/subscriptions/` (pure, tested, no `server-only`):
  - `renewal.ts`: `computeGrantWindow(latestExpiresAt, now)` → `{ startsAt, expiresAt }`; `subscriptionStatus(expiresAt, now)` → active / expiring / expired.
  - `codes.ts`: `normalizeCode`, Zod `redeemCodeSchema`.
  - `receipts.ts`: Zod schema for the receipt form, `detectImageType(bytes)` (magic bytes), size limit constants.
- `src/server/subscriptions.ts`: `getSubscriptionPageData(userId)` (one query set, explicit `select`s), `grantYear(tx, …)` (advisory lock + window + create; the only place that creates subscriptions).
- `src/server/codes.ts`: `redeemCode(userId, rawCode)`.
- `src/server/payment-proofs.ts`: `submitPaymentProof`, `listPendingProofs`, `getProofImageUrl`, `approvePaymentProof`, `rejectPaymentProof`.
- `src/lib/r2.ts` (`server-only`): S3 client for R2, `putObject`, `presignedGetUrl`.
- `src/actions/subscription.ts` (student) and `src/actions/admin-payments.ts` (admin): Zod, `requireUser` / `requireRole("ADMIN")`, `{ error?, message?, fieldErrors? }` state like the auth actions, `refresh()` after a grant.
- `src/server/access.ts`: add `startsAt: { lte: now }`. `src/server/dashboard.ts`: subscriptions per year use the coverage end.
- Components in `src/components/subscription/` (`CodeRedeemCard`, `SubscriptionList`, `YearOffers`, `BuyYearSheet`, `ReceiptUploadForm`, `ProofRequests`) and `src/components/admin/payments/`.
- Payment details (CCP, RIP, account name) in one constant `src/lib/constants/payment.ts` for now; moved to the admin panel later.
- Admin route: `src/app/(admin)/admin/payments/page.tsx` with `requireRole("ADMIN")`. The proxy already protects `/admin/*`.

## Tests (Vitest)

- `computeGrantWindow`: no subscription, expired one, active one (starts at its expiry), several stacked.
- `normalizeCode` / schema: lowercase, spaces, missing dashes, wrong length, wrong characters.
- `redeemCode` with injected deps: valid, unknown, used, expired, claim count ≠ 1, unverified email.
- `detectImageType`: JPEG, PNG, WebP, a PDF renamed `.jpg`, an empty file.
- Proof approval: approving twice only grants once; rejecting needs a reason.
- Access: a future (stacked) subscription doesn't count before its `startsAt`.

## Recommendations beyond the request (to approve or drop)

1. **Show the coverage end everywhere** (sidebar, dashboard, this page) rather than the oldest row: otherwise a student who just renewed still sees "Expire dans 5 jours" and thinks the renewal failed.
2. **Hide "buy" for years included in an active Résidanat**: prevents paying for something they already have.
3. **Client-side image compression**: big difference in upload time and data cost on mobile networks.
4. **Duplicate-receipt warning** (image hash + reference): the most likely fraud is sending the same receipt twice, or a friend's receipt.
5. **Email the student when a receipt is approved or rejected**: otherwise they keep checking the page.
6. **An "en attente" count for the admin** (badge on "Panneau admin" in the user menu) so receipts don't wait for days.
7. **Later, not now**: WhatsApp/Telegram notification to the admin for new receipts; automatic expiry reminder emails 7 days before a year ends.

## Out of scope

- Chargily checkout, webhook and the `Payment` flow.
- Admin code generation (Next Steps item 9), admin user management, the admin dashboard numbers. The dev seed already has test codes.
- Refunds.

## Decisions (owner, 2026-12-02)

- All the recommendations above are accepted.
- **Review delay**: the page promises "Vérification sous 24 h".
- **Retention**: receipt images are deleted from R2 90 days after review (approved or rejected); the database row is kept. A daily Vercel cron (`/api/cron/purge-receipts`, protected by `CRON_SECRET`) does it.
- **Amount**: the admin sees the expected price next to the receipt and decides; approval is not blocked by a different amount.
- **Sub admins** don't review receipts (admin only).
- **Payment details** (CCP / RIP / account holder): shown in the sheet's "Où payer" block with copy buttons. For now they are obviously fake **example values** in `src/lib/constants/payment.ts` (`isExample: true`), replaced by the official ones later. While `isExample` is true the block shows an "Exemple" badge and is hidden in production, so no student copies a fake account number.

## Done when

- A verified student redeems a valid code and sees the year active for 1 year; a second code for the same year extends it from the current expiry; a used, unknown or expired code shows the generic error; an unverified student can't redeem.
- A verified student uploads a receipt, sees it "En attente"; an admin approves it and the student's year is active (or extended) with source "Reçu"; a rejected receipt shows the reason and can be re-sent; approving twice grants once.
- The year switcher and sidebar show a newly activated year without a manual reload.
- Receipt images are only reachable by admins, through presigned URLs.
- The Chargily option is visible and disabled with "Bientôt".
- `npm run build`, `npm run lint` and `npm test` pass; the migration applies on the dev branch.

## References

- @context/medecine-overview.md (Features A, Business Rules 1–2, roles table, R2 in the stack)
- @context/features/auth-spec.md (verified-email requirement, rate limiting, email helper)
- Next.js `refresh`: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/refresh.md`
- Next.js `serverActions.bodySizeLimit`: `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.md`
- Cloudflare R2 S3 API and presigned URLs: https://developers.cloudflare.com/r2
