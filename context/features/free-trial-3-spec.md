# Free trial Part 3: Admin and docs

Roadmap, decisions T1–T15 and shared rules: @context/features/free-trial-roadmap.md. Parts 1–2: `free-trial-1-spec.md`, `free-trial-2-spec.md`.

## Overview

Small part. The admin can see who is in a trial and end one; the docs describe the feature. Trials still never count as subscribers or revenue (T9, part 1). No conversion numbers and no "offer a new trial" (owner, 2026-12-17). No migration.

## Users list (`/admin/users`)

- New status **"En essai"** (blue `inReview`-like badge, new `STATUS_META.trial`) when the user's only running period is a trial, with the level chip "3A · Alger · essai" and the time left in the tooltip. "Essai terminé" (muted) when the trial is over and nothing was bought.
- Status filter gets **"En essai"** and **"Essai terminé"** (`users.ts` query: `source = 'TRIAL'` running / ended, no running paid period).
- Summary line: "N utilisateurs · N abonnés actifs · N en essai" (trials never added to "abonnés actifs").

## User page (`/admin/users/[id]`)

- `SubscriptionTimeline`: the trial period shows with the origin **"Essai gratuit"**, its start, end and "Ouvre aussi : 3A · Oran…" like any period. A paid period starting at the trial's end reads "Après l'essai" (T7).
- ⋮ on a running trial: **"Terminer l'essai"** (existing `EndPeriodDialog` / `planEnd`, "now" only for a trial: no later day) with the reason field; audit `UPDATE subscription { ended, source: "TRIAL", reason }`. The student keeps their data; their popup becomes "Ton essai est terminé".
- ⋮ "Transférer" hidden on a trial (part 1 refuses it anyway).
- Header: "Essai gratuit utilisé le 15 déc." under the role line once a trial exists (support: tells why the student can't start another one).

## Admin grant after a trial

Unchanged: an admin "Offrir" (`GrantYearSheet`) still works for any student; it is how support handles a student who picked the wrong level (the trial itself can't be restarted).

## Audit log

Sentences (`src/lib/admin/audit.ts`): "a commencé un essai gratuit de 3A · Alger (jusqu'au 18 déc. 14:05)" (actor = the student) and "a terminé l'essai gratuit de … « raison »" (admin).

## Docs

- Overview `context/medecine-overview.md`:
  - Features A: a fourth way to get access, **"Essai gratuit"** (3 days, one per account, confirmed email, one level, same access as a paying student including visits, popups on each visit, `FREE_TRIAL_DAYS`).
  - Business Rules: new short rule "Free trial" (eligibility, `subscriptions_one_trial`, renewal starts at the trial's end, never counted as subscribers or revenue).
  - Monetization table: "Essai gratuit · 3 jours · une année au choix".
  - Schema copy and constraints already updated in part 1 (check).
- `.env.example`: `FREE_TRIAL_DAYS=3` (part 1, check).

## Tests

- `tests/admin/users.test.ts`: status "En essai" / "Essai terminé" from period lists, filter URL values, summary counts.
- Audit summarizer cases for the two sentences.

## Check script

Extend `npm run free-trial:check`: users list status and filter for a running and an ended trial, summary counts, "Terminer l'essai" ends it now and audits it, the student's `trialState` becomes `ended`, transfer action hidden / refused. Re-run `admin-users:check`, `admin-audit:check`.

## Browser check

Desktop users list with the "En essai" filter and the user page "Terminer l'essai"; 375px user page without overflow.

## Out of scope

Conversion numbers, "offer a new trial", emails, discounts, referral (owner said no).
