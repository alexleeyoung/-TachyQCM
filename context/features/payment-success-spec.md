# Subscription activated: success popup and notification

To build **before the free trial** (@context/features/free-trial-roadmap.md), which will reuse the popup host and the notification kinds made here.

## Goal

Each time a student gets a paid access period, whatever the payment method, they get:

1. **A success popup** (a celebration dialog) the next time they look at the app, on whichever device: "Abonnement activé !", the level, the end date, and a button to start studying.
2. **A notification** in the bell, kept in the list like the comment notifications.

Activation paths today and later:

| Path | Who triggers it | When the student learns it today | Source |
|---|---|---|---|
| Approval code | the student (`redeemCode`) | inline green line + toast on the subscription page | `CODE` |
| Payment receipt | an admin approves (`approvePaymentProof`) | email only (no Resend domain yet, so often nothing) | `RECEIPT` |
| Online payment (Chargily, not built) | the webhook | – | `PAYMENT` |
| Admin grant (users page) | an admin (`grantYear` in `src/server/admin/users.ts`) | nothing | `ADMIN_GRANT` |
| Transfer to another faculty | an admin (`transferSubscription`) | email | `ADMIN_GRANT` (new row) |

The receipt is the main reason for this feature: the student uploads a photo, waits hours, and today has no in-app sign that it was approved.

Example: Amine uploads his BaridiMob receipt for 3A Alger at 10:00 and closes the app. At 15:20 an admin approves it. At 21:00 Amine opens TachyQCM on his phone: a popup with a check animation says "Paiement confirmé ! Ton abonnement 3ème année · Alger est actif jusqu'au 17 déc. 2027", with "Commencer à réviser". The bell shows 1: "Ton reçu a été validé : 3ème année · Alger est active jusqu'au 17 déc. 2027". He opens the app on his laptop the next day: no popup (already seen), the notification is still in the bell list (read).

## Owner decisions (recommended answers, to confirm before `start`)

| # | Question | Recommended |
|---|---|---|
| P1 | Which paths? | **All five above.** Trials (`TRIAL`, free-trial part 1) are **not** a paid plan: no popup or notification from this feature (the trial has its own start screen). |
| P2 | Popup seen where? | **Once per activation, on the first device that shows it**, stored in the database (`popup_seen_at`), so a receipt approved while offline still pops on the next visit and never twice on two devices. (Unlike the trial popup, which is per browser tab.) |
| P3 | Several activations waiting (e.g. two receipts approved) | **One popup** listing them (up to 3 rows, then "+ n autres"), one notification each. |
| P4 | Code redeemed by the student themself | The **same popup opens at once** from the code card (replaces today's toast; the inline green line stays). Its notification is created **already read and seen** (it is in the bell history, no red count for something they just did). |
| P5 | Renewal (the new period starts at the current expiry) | Same popup, wording "Abonnement prolongé" + "Ta nouvelle période commence le 12 sept. 2027 et va jusqu'au 12 sept. 2028". |
| P6 | Rejected receipt | **Also a notification** (no popup, no celebration): "Ton reçu pour 3ème année · Alger a été refusé : {raison}" → subscription page `#requests`. Same pipe, one more kind. Owner may drop it. |
| P7 | Can the student turn these off? | **No.** Account and payment notifications are not in `/settings/notifications` (the settings page only lists comment kinds). |
| P8 | Bell visibility | **The bell shows for every student**, not only when comments are open (`commentsEnabled`). Today it is hidden for students without comment access, which would hide every payment notification in production. With comments closed the settings link in the bell is hidden. |
| P9 | Admin grant: show the reason? | **No**, the reason is internal (audit row). Text: "L'équipe TachyQCM t'a offert 1 mois de 3ème année · Alger". |
| P10 | Live delivery while the app is open | The existing session tick (`GET /api/session/status`, every 60 s while visible and on focus) also says "an activation is waiting"; the popup then opens within a minute without reload. No new polling. |

## Data (one migration)

`notifications` today is built for comments: `comment_id` and `question_id` are required. Migration `…_subscription_notifications`:

- `NotificationKind` gets `SUBSCRIPTION_ACTIVATED` (code, receipt, online payment), `SUBSCRIPTION_GIFTED` (admin grant), `SUBSCRIPTION_TRANSFERRED`, `RECEIPT_REJECTED` (P6).
- `notifications.comment_id` and `question_id` become **nullable**.
- New columns: `subscription_id` (FK → `subscriptions`, Cascade), `payment_proof_id` (FK → `payment_proofs`, SetNull, for `RECEIPT_REJECTED`), `popup_seen_at` (nullable), `data jsonb` (small snapshot for texts that can't be read back later: transfer origin faculty name, rejection reason).
- CHECK `notifications_target_check`: comment kinds have `comment_id` and `question_id`; `SUBSCRIPTION_*` have `subscription_id`; `RECEIPT_REJECTED` has `payment_proof_id`.
- Partial unique index `notifications_one_per_subscription (subscription_id, kind) WHERE subscription_id IS NOT NULL`: one notification per period, so a retried approval or a webhook delivered twice never makes two.
- Index `(user_id, popup_seen_at) WHERE popup_seen_at IS NULL AND kind IN (SUBSCRIPTION_*)` for the shell read.
- The existing merge index `(user_id, kind, comment_id) WHERE read_at IS NULL` is unchanged (nulls never conflict).
- `actor_id`: the admin for receipt / grant / transfer (shown as "L'équipe TachyQCM", like team comment kinds), null for code and online payment. `faculty_id`: the subscription's faculty.

Overview schema copy, deletion rules and Feature D / A updated.

## Server

`src/server/subscription-notifications.ts` (no Next import, so check scripts load it):

- `notifyActivation(tx, { userId, subscriptionId, kind, actorId, facultyId, data?, seen? })`: one `INSERT … ON CONFLICT DO NOTHING` in the **caller's transaction**, right after `grantYear`, so the subscription and its notification commit together. `seen: true` sets `read_at` and `popup_seen_at` to now (P4).
- Called from: `redeemCode` (`seen: true`), `approvePaymentProof` (inside `approveProofWith`'s transaction, new `notify` dependency so `approveProofWith` stays pure and testable), admin grant in `src/server/admin/users.ts`, `transferSubscription` (`data.fromFaculty`), and the future Chargily webhook (rule written in the overview's Business Rule 3: "on `checkout.paid`, `grantYear` + `notifyActivation` in the same transaction").
- `notifyReceiptRejected(tx, …)` from `rejectPaymentProof` (P6).
- `getPendingActivations(userId)`: unread-popup activations (`popup_seen_at IS NULL`), newest first, max 3 + total, each with level, faculty (name, slug, color), level slug, kind, source, `startsAt`, `expiresAt`, `renewal` (`startsAt > createdAt + 1 min`), `unlocksAllYears`, and the number of other visible faculties where the level opens by visit (`visitsOpenedBy` from cross-faculty part 3). One query + the cached faculty list. Never for staff.
- `markActivationsSeen(userId, ids)`: sets `popup_seen_at` (and `read_at`) for the user's own rows only, compare-and-set on `popup_seen_at IS NULL` (two devices at once: the second gets 0 rows and closes quietly).
- `listNotifications` / `toView`: handle rows without a comment (new branch per kind: text, icon, link). Links: activation / gift / transfer → `/<faculty>/dashboard?year=<level>`; rejected → `/<faculty>/subscription#requests`.

Pure `src/lib/notifications/subscription.ts`: `activationTitle(kind, renewal, source)` ("Paiement confirmé !", "Code activé !", "Abonnement prolongé !", "Un cadeau de l'équipe !", "Abonnement transféré"), `activationText(...)` for the bell, `activationDates(...)` ("Actif jusqu'au 17 déc. 2027" / renewal sentence), `pendingSummary(list, total)` ("+ 2 autres"), `isSubscriptionKind(kind)`. `NOTIFICATION_KINDS` keeps only the comment kinds for the settings page (P7); a new `ACCOUNT_KINDS` list.

Shell: `getShellData` gets `pendingActivations: number` (one indexed count, in its existing parallel batch, 0 for staff). `ShellUser.unreadNotifications` already counts the new rows. `/api/session/status` returns `{ ok, watch, unread, activation: boolean }`.

## Actions (`src/actions/subscription-notifications.ts`)

- `pendingActivationsAction()`: `requireActiveUser`, returns the popup data (`getPendingActivations`).
- `dismissActivationsAction(ids)`: Zod (1–20 cuid), `requireActiveUser`, `markActivationsSeen`, returns the unread count left (the bell updates through the existing `tq:unread` event).
- `redeemCodeAction` result gets `activation` (the same popup data for the new period), so the code card opens the popup without a second request.

## Popup (`src/components/subscription/activation/`)

- `ActivationPopupHost`, mounted in the student layout inside the shell provider (next to `SessionWatch`): opens when `pendingActivations > 0` on load or when the session tick reports `activation: true`; then loads the data with `pendingActivationsAction`.
- Waits, like the trial popup will: never in the player (`/<faculty>/sessions/<id>`: shown on the next page), never on `/login/confirm`, `/verify-email/*`, staff areas; never over the "Tu as été déconnecté" dialog, the intro splash or the faculty travel splash (starts after they close). Allowed on the subscription page.
- Priority for the free trial later: an activation popup wins; the trial popup is skipped for that visit.
- `ActivationDialog`: shadcn `Dialog` centered from 768px, vaul `Drawer` below.
  - Top: big check in a `success-soft` circle with the `pop-in` animation and a few CSS sparkles (`motion-safe:` only; still check with reduced motion). Optional: the logo cat badge next to it.
  - Title from `activationTitle`; level chip "3ème année · Alger" in the faculty color dot.
  - Dates line; Résidanat line "Inclut aussi les 6 années d'Alger"; visit line "Ouvre aussi la 3ème année dans 2 autres facultés" (when > 0).
  - Source line, muted: "Activé avec le code TQ-ALG-7K2P-9XWD" / "Reçu vérifié par l'équipe" / "Paiement CIB confirmé" / "Offert par l'équipe TachyQCM" / "Transféré depuis Oran".
  - Several activations (P3): one row each (chip + dates), up to 3, "+ n autres", title "Tes abonnements sont actifs !".
  - Primary **"Commencer à réviser"** → `/<faculty>/dashboard?year=<level>` of the first activation (router push + `refresh()`, so the sidebar year card shows the new year). Secondary **"Fermer"**. Both, ×, Escape and outside click call `dismissActivationsAction` (optimistic: closes at once; a failure is silent and the popup may show again next visit).
  - When the activation is in another faculty than the page: the button reads "Aller à Oran".
- `CodeRedeemCard`: on success opens `ActivationDialog` with `redeemCodeAction`'s data (no host round trip), toast removed, inline line kept.

## Bell

- `NotificationBell` shown to every student (P8); list rows for the new kinds: icon tile instead of an avatar (`BadgeCheck` success for activated, `Gift` for gifted, `ArrowRightLeft` for transfer, `ReceiptText` danger for rejected), text from `activationText`, relative time, unread dot.
- Bell texts:
  - Code: "Code activé : 3ème année · Alger est active jusqu'au 17 déc. 2027"
  - Receipt: "Ton reçu a été validé : 3ème année · Alger est active jusqu'au 17 déc. 2027"
  - Online: "Paiement confirmé : 3ème année · Alger est active jusqu'au …"
  - Renewal: "… prolongée jusqu'au …"
  - Gift: "L'équipe TachyQCM t'a offert 3ème année · Alger jusqu'au …"
  - Transfer: "Ton abonnement 3ème année a été transféré d'Oran à Alger, jusqu'au …"
  - Rejected: "Ton reçu pour 3ème année · Alger a été refusé : {raison}"
- Opening the bell marks them read as today; it does **not** mark the popup seen (the popup is its own thing): a student who read the bell first still gets the popup once. Clicking a bell row that still has its popup pending marks both.

## Tests

- `tests/notifications/subscription.test.ts`: titles and texts per kind and source, renewal detection, dates, `pendingSummary`, `isSubscriptionKind`, settings list without account kinds.
- `tests/subscription/redeem.test.ts` / receipt approve tests: `approveProofWith` calls `notify` once, not when the claim fails.
- `tests/actions/subscription-notifications.test.ts`: invalid ids refused before the service, replaced session signed out, generic error.
- New `npm run payment-success:check` (dev branch, temporary students and a temporary admin): code → one notification read and seen; receipt approved → one unread, popup pending, shell count 1; approving twice → still one; rejected → `RECEIPT_REJECTED` with the reason, no popup; admin grant and transfer → gifted / transferred kinds with the team as actor; renewal flagged; dismiss from two "devices" → second updates 0 rows; another user's id not dismissed; staff get nothing pending; deleting the student deletes the notifications; CHECK refuses a subscription kind without `subscription_id`. Cleaned up. `comments-4:check` still passes (comment notifications unchanged).

## Browser check (keep it short)

Dev branch, a temporary student:
- 375px: upload a receipt, approve it from an admin session (curl or second browser), back on the student tab → popup within 60 s, "Commencer à réviser" → dashboard with the year card; bell shows the row.
- Desktop: redeem a temporary code → popup at once, bell row already read; open a second browser → no popup.
- Temporary student, receipts and code deleted afterwards.

## Out of scope

Push / email changes (the receipt emails stay as they are), a notification when a subscription is about to expire or expired (a good next feature: same pipe, `SUBSCRIPTION_EXPIRING`), admin "Terminer" notification, Chargily itself, a confetti library (CSS only).
