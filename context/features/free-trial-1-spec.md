# Free trial Part 1: Data and rules

Roadmap, decisions T1–T15 and shared rules: @context/features/free-trial-roadmap.md.

## Overview

Store a trial as a `Subscription` with the new source `TRIAL`, decide who may start one, and let a student start it on one level of the URL's faculty. Access, visits to other faculties, session locking and expiry already follow running subscriptions, so a trial student can use everything right away. This part has **no screen** (part 2): it ends with a working Server Action, admin numbers that leave trials out, tests and a check script.

## Migration `<timestamp>_free_trial`

Written with `prisma migrate dev --create-only`, edited by hand, applied on the dev branch.

- `SubscriptionSource` gets `TRIAL` (`ALTER TYPE … ADD VALUE`, so later statements of the same migration compare `source::text`, like `20261202180000_subscription_receipts`).
- `subscriptions_source_check` is replaced: same 4 rows plus
  `(source::text = 'TRIAL' AND approval_code_id IS NULL AND payment_id IS NULL AND payment_proof_id IS NULL AND granted_by_id IS NULL)`.
- One trial per account (T3):
  `CREATE UNIQUE INDEX subscriptions_one_trial ON subscriptions (user_id) WHERE source::text = 'TRIAL';`
  (an index predicate can't use the new enum value as a literal in the same transaction: compare as text, or put the index in a second migration).
- Overview: schema copy (`SubscriptionSource`), constraints section (new CHECK and index).

No other column: the trial's start and end are `startsAt` / `expiresAt`.

## Config

- `FREE_TRIAL_DAYS` (T10) read once in `src/lib/subscriptions/trial.ts` through a small `trialDays(env)` helper: integer 1–30, anything else (unset, `0`, invalid) = feature off. `.env.example`: `FREE_TRIAL_DAYS=3`.

## Pure rules (`src/lib/subscriptions/trial.ts`)

```ts
type TrialState =
  | { kind: "off" }                                   // feature off, staff, unverified
  | { kind: "eligible" }                              // welcome popup / trial cards
  | { kind: "running"; subscriptionId: string; facultyYearId: string; expiresAt: Date }
  | { kind: "ended"; subscriptionId: string; facultyYearId: string; expiredAt: Date }
  | { kind: "none" };                                 // pays, or trial ended long ago
```

- `trialState({ role, emailVerified, days, subscriptions, now })`: `subscriptions` = every period of the user (source, startsAt, expiresAt). Rules:
  - `off` when `days` is 0, the role isn't `USER` or the email isn't confirmed.
  - `eligible` when there is no subscription at all.
  - `running` when the trial period covers now **and** no paid period (any other source) is running. A student who bought another level during the trial is `none`: they are a paying student now, no more trial popup.
  - `ended` when the trial is over, no paid period ever started after it, and it ended less than `TRIAL_ENDED_POPUP_DAYS` (7) days ago (T14).
  - `none` otherwise.
- `trialWindow(now, days)` → `{ startsAt: now, expiresAt: now + days × 24 h }` (T4, exact hours).
- `timeLeft(expiresAt, now)` → `{ days, hours, minutes, lastDay: boolean }` (never negative; `lastDay` when < 24 h, T15).
- `timeLeftText(left)` → "2 jours et 5 heures", "1 jour et 3 heures", "5 h 12 min", "moins d'une minute".
- `trialEndText(expiresAt)` → "jusqu'au vendredi 18 déc. à 14:05" (Algiers time, `formatLongDate` / `formatTime` style).
- `trialRefusal` codes and their French messages:

| Code | Message |
|---|---|
| `off` | "L'essai gratuit n'est pas disponible pour le moment." |
| `not-student` | "L'essai gratuit est réservé aux étudiants." |
| `unverified` | "Confirme d'abord ton adresse email." |
| `already-used` | "Tu as déjà utilisé ton essai gratuit." |
| `has-subscription` | "Ton compte a déjà un abonnement : l'essai gratuit est réservé aux nouveaux comptes." |
| `not-on-sale` | "Cette année n'est pas disponible dans cette faculté." |

## Server

### `src/server/trial.ts` (no Next import, so check scripts load it)

- `getTrialState(userId, now)` (React `cache` in a thin wrapper used by pages): one query, the user's role, `emailVerified` and all their subscription periods (`source`, `startsAt`, `expiresAt`, `facultyYearId`, `id`), then `trialState`. Staff return `off` without the subscription read.
- `getTrialOffers(facultyId)`: the levels on sale in this faculty (visible faculty, visible year, same filter as `getSubscriptionPageData`), with name, slug and `unlocksAllYears` (Résidanat line "inclut les 6 années d'Alger").
- `startTrial(userId, facultyId, facultyYearId, now)`:
  1. one transaction; `pg_advisory_xact_lock(hashtext('trial:' || userId))` so two clicks can't race;
  2. re-read the user (role, `emailVerified`) and `count` of their subscriptions: refuse with `not-student`, `unverified`, `already-used` (a `TRIAL` row exists), `has-subscription` (any other row);
  3. check the faculty year belongs to `facultyId` and is on sale (`not-on-sale`);
  4. `grantYear(tx, userId, facultyYearId, { source: "TRIAL" }, now, { kind: "until", end: trialWindow(now, days).expiresAt })` (`GrantReference` gets `{ source: "TRIAL" }`; the existing `until` length keeps the exact time as long as `grantWindow` doesn't round it to the end of a day: check, and add a `{ kind: "exact"; end }` length if it does). The trial is never a renewal: there is no earlier period;
  5. audit row `CREATE subscription { source: "TRIAL", facultyYearId, expiresAt }` with `facultyId`;
  6. a `P2002` on `subscriptions_one_trial` (double click across instances) maps to `already-used`.
  Returns `{ ok: true, expiresAt, facultySlug, levelSlug }` or `{ ok: false, code }`.

### Action (`src/actions/trial.ts`)

`startTrialAction({ facultySlug, facultyYearId })`: Zod (`src/lib/validations/trial.ts`), `requireActiveUser` (replaced device signed out, unverified redirected like every student action), rate limit bucket `trial` 10 / day per IP (T11) plus 5 / hour per user, faculty resolved from the slug, `startTrial`, refusal → French message, success → `refresh()` and `{ success: true, data: { dashboardHref } }` (`/<faculty>/dashboard?year=<level>`). The client navigates (part 2).

### Places that must ignore trials (T9)

Trials are real subscriptions for access, not for money or admin counts. Add `source <> 'TRIAL'` (raw SQL) / `source: { not: "TRIAL" }` (Prisma) to:

| File | Use |
|---|---|
| `src/server/admin/stats.ts` | "Abonnés actifs", "Nouveaux abonnés", per-faculty and per-level bars, faculty breakdown, expirations card |
| `src/server/admin/faculties.ts` | faculty cards "abonnés", hide-faculty warning, year subscribers |
| `src/server/admin/users.ts` | users list status Abonné / Expiré / Jamais abonné and the "abonnés actifs" summary (part 3 adds "En essai") |
| `src/server/admin/structure.ts` / study years | "abonnés actifs" columns |

Not filtered (trials count like any subscription): `src/server/access.ts`, `src/server/visits.ts` (`homeFacultyOf`, T8), `src/server/dashboard.ts` shell, `src/server/comments.ts` levels, session locking, account deletion (lists running access), delete-blocking checks (a faculty year with trial rows can't be deleted, like today).

### Other rules

- **Transfer (I5)**: `previewTransfer` / `transferSubscription` refuse a `TRIAL` period ("Un essai gratuit ne peut pas être transféré.").
- **Receipts and codes during a trial**: allowed (T7). `submitPaymentProof` refuses a level already open by a visit or a Résidanat (cross-faculty part 1): a **trial** must not count as "already open" for the receipt check of its own faculty year, otherwise the student can't pay for the level they are trying. Check `included` only looks at other faculties / Résidanat; add a test for "trial 3A Alger, receipt 3A Alger accepted".
- **`grantYear` after a trial** (same faculty year): starts at the trial's `expiresAt` (T7), nothing to change.
- **Source label** `SOURCE_LABELS.TRIAL = "Essai gratuit"` (subscription page, user page).

## Tests

- `tests/subscription/trial.test.ts`: `trialDays` (unset, 0, 3, 31, "abc"), every `trialState` branch (staff, unverified, eligible, running, running + paid elsewhere = none, ended 2 days ago, ended 8 days ago = none, ended then paid = none), `trialWindow` (72 h), `timeLeft` / `timeLeftText` (3 days, 25 h, 23 h 59, 1 min, past), `trialEndText` across midnight UTC.
- `tests/actions/trial.test.ts`: invalid input refused before any service call, active session and rate limit checked, each refusal code mapped to its message, thrown error → generic message, success returns the dashboard href.

## Check script

`npm run free-trial:check` (`script/check-free-trial.ts`, dev branch only via `assertDemoSeedAllowed`, temporary students cleaned up with their audit rows):

1. Unverified student refused; verified student starts a 3A Alger trial: one `TRIAL` row, 72 h, audit row with the faculty.
2. Second start (another level, another faculty) refused `already-used`; a direct insert of a second `TRIAL` row fails on the index; a `TRIAL` row with a code id fails the CHECK.
3. Student with an expired code subscription refused `has-subscription`.
4. Access: Alger 3A open (`direct`), Oran 3A open (`visit`), Alger 4A closed; QCM and exam sessions created in Alger 3A and Oran 3A; an answer graded.
5. Trial moved into the past: sessions locked, answers kept, `trialState` = `ended`; then 8 days later = `none`.
6. Résidanat trial: every active Alger year open, Oran Résidanat by visit, Oran 3A closed.
7. Buy during the trial (code for the same faculty year): paid period starts at the trial's end; `trialState` = `none`.
8. Receipt for the trial's own faculty year accepted; transfer of the trial refused.
9. Admin numbers: `getBusinessStats` / faculty cards / users summary unchanged by the trial rows.
10. Hidden year or hidden faculty refused `not-on-sale`; staff refused `not-student`; `FREE_TRIAL_DAYS=0` → `off`.

Re-run: `cross-faculty:check`, `admin-stats:check`, `admin-users:check`, `admin-faculties:check`, `sessions:check`.

## Out of scope

Every screen (part 2), admin views (part 3).
