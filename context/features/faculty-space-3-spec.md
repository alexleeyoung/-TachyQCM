# Faculty Spaces Part 3: Student data per faculty and speed

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs parts 1 and 2.

## Overview

Every student page reads only the current faculty's data: years, offers, modules, exams, sessions and subscriptions. Caches are split per faculty, and the query waterfalls found by `perf-doctor` are fixed while these files are open.

## Decisions to confirm at the start

| # | Question | Recommended |
|---|---|---|
| S1 | A code for Oran typed on Alger's subscription page | **Redeem it anyway** (the code says which year it is for), and the success message names the faculty, "3ème année · Oran activée", with a "Aller à Oran" link. The student never gets stuck. |
| S2 | Streak and "questions répondues" on the dashboard | **Streak stays global** (it's about the student's habit); the other numbers are for the current faculty year. |
| S3 | Subscriptions in other faculties | Shown at the bottom of the subscription page as a short "Tes autres facultés" list with links. |
| S4 | Fix the `perf-doctor` waterfalls here | **Yes**: dashboard sessions and their type groups in one query, the shell and page data started together, the login device check in fewer round trips. |

## Shell and year switcher

- `getShellData(userId, facultyId)`:
  - the faculty's active years that the user can open (`getAccessibleFacultyYearIds`)
  - their subscriptions in this faculty, the latest expiry per year (renewals), and a Résidanat fallback limited to this faculty
- `?year=3a` keeps using the level slug, resolved within the faculty (`resolveYear`).
- `findYearSubscription` (`src/lib/years.ts`) works on faculty years.
- The sidebar modules come from `getYearModules(facultyYearId)`.
- `NoActiveYearCard` says "Aucune année active à Alger", with links to the faculty's offers and to "Changer de faculté".

## Dashboard

- "Reprendre mes sessions": this faculty's sessions only. Locked sessions follow faculty-year access.
- Stats (S2), "Cours à retravailler" (courses of this faculty year), and "Mes abonnements" for this faculty.
- `getContinueSessions`: sessions and type groups in **one** `$queryRaw` (S4).

### "Nouveau à Alger" banner (I3)

- On top of the dashboard: "3 nouveaux examens à Alger depuis ta dernière visite" with the first two labels ("Cardiologie 2025 · P1", …) and a "Voir" button → the exam catalog with the `new=1` filter.
- It counts exams of the student's **accessible** years in this faculty with `publishedAt > FacultyVisit.lastSeenAt`. A first visit (no row) shows nothing.
- `FacultyVisit.lastSeenAt` is updated:
  - when the student closes the banner (×) or clicks "Voir"
  - otherwise at most once per hour when the dashboard loads, after the banner data is read, so the banner shows on the visit where the exams are new
- `getNewExamsSince` in `src/server/dashboard.ts`, inside its own `<Suspense>` with no skeleton (nothing shows while loading, so no layout shift).
- The exam catalog's "Nouveau" badge and `new=1` filter use `publishedAt` instead of `createdAt` (same 30-day window).

## Subscription page (`/alger/subscription`)

- The offers are the faculty's active `FacultyYear` rows with their prices and the faculty name ("3ème année · Alger").
- **Launch price (I6):** while it runs, the offer shows the regular price struck through, the launch price, a "Prix de lancement" badge and "jusqu'au 31 janvier" (or "plus que 3 jours" in the last 7 days). The payment drawer and the receipt use the same `currentPrice`. The server computes it again at upload time and never trusts a price sent by the client.
- The hero and the subscription cards use the faculty monogram and color (I1).
- Receipt upload: `PaymentProof.facultyYearId`; the bank details card is unchanged. The admin queue shows the faculty (part 4).
- Codes:
  - a code grants its own faculty year (S1)
  - the generic error message stays the same, so a code is never confirmed to exist in another faculty unless it is actually redeemed
  - **Code input (I4):** `CodeRedeemCard` accepts `TQ-ALG-XXXX-XXXX`. The `InputOTP` gets a 3-letter faculty group (2-3-4-4), pre-filled with the current faculty's code and still editable. The paste transformer and `normalizeCode` accept the new format and the old `TQ-XXXX-XXXX` (typed or pasted). Check that the slots still fit at 320px.
- "Tes autres facultés" (S3).
- The online payment ("Bientôt") will create `Payment.facultyYearId` when it's built.

## Session by QCM

- Builder data (`getBuilderData`): the faculty year's modules and courses, per-user question groups for that faculty year, and the exam years present.
- The "Source" filter becomes **"Type d'examen"**: Externat / Résidanat chips. They're shown only when the faculty year has both kinds.
- `createQcmSession`:
  - checks the faculty year is accessible and that every course belongs to it
  - stores `kindFilters` on the session; there are no `SessionSource` rows any more
- The URL state key `src=` becomes `kind=`; old links that still use `src` are ignored.
- `npm run sessions:check`: counter = created session for every combination, now within one faculty year.

## Session by exam

- Catalog (`getYearExams(facultyYearId)`): exam cards show the kind badge (Externat / Résidanat) instead of a city source. Search matches the kind label.
- The `src` filter becomes `kind`; the "Statut", "Nouveaux" and sort options are unchanged.
- `createExamSession` / `createExamMistakesSession`: every exam must belong to the faculty year.
- Exam labels everywhere (player header, tray, review): "Cardiologie 2024 · P2 · Externat".

## Player

- The header shows the kind instead of the source name.
- Favorites, notes, reports and option stats are unchanged: questions already belong to one faculty through their exam.
- Option statistics ("x % ont choisi B") stay per question, so they are naturally per faculty.

## Caches per faculty

| Cache | Key / tag |
|---|---|
| `getActiveFaculties`, `getFacultyBySlug` | tag `faculties` |
| `getYearModules(facultyYearId)`, `getYearExams(facultyYearId)`, `getYearCourseExamCounts(facultyYearId)`, faculty landing numbers | tag `structure:<facultyId>` |

- `STRUCTURE_CACHE_TAG` becomes `structureTag(facultyId)` (`src/server/structure.ts`). Admin actions call `updateTag(structureTag(facultyId))`: an edit in Oran doesn't empty Alger's caches (part 4 wires the admin side).
- Faculty or faculty-year changes call `updateTag("faculties")` too.

## Speed fixes (S4)

- `src/server/dashboard.ts`: the session list and the type groups in one query.
- `src/app/[faculty]/(student)/layout.tsx` and pages: start the faculty, access and shell promises together and pass promises into `<Suspense>` children instead of awaiting them one by one, where the data doesn't depend on each other.
- `src/lib/auth.ts` / `src/server/devices.ts`: the device count and the insert in one statement (`INSERT … SELECT … WHERE (SELECT count(*) …) < max_devices`), and the account lookup with its devices in one query.
- Indexes: every new `faculty_year_id` foreign key is indexed (part 1); check with `EXPLAIN` on the dev branch that the dashboard and builder queries use them.
- Measure before and after with `perf-doctor` on the same pages (`/alger/dashboard`, the QCM builder, the exam catalog).

## Tests

- Vitest:
  - `resolveYear` within a faculty
  - `findYearSubscription` with a Résidanat in the same faculty and in another faculty
  - kind filter parsing (`kind=` and the ignored `src=`)
  - `structureTag`
  - the banner count rule (first visit, new exams, exams of a year the student can't open)
  - the launch price labels ("jusqu'au …", "plus que n jours")
- `dashboard:check`, `sessions:check`, `exam-sessions:check` updated:
  - nothing from another faculty is ever counted or added
  - a session can't be created with a course or exam of another faculty
- `faculty:check`: a student subscribed only in Oran sees no Alger content on any service.
- Browser:
  - the 3 demo accounts (Oran only, Alger + Oran, none)
  - the "Nouveau à Alger" banner for `demo@`, closed, then gone on reload
  - Oran 3A's launch price on the offers and in the drawer
  - a `TQ-ORA-…` code redeemed from Alger's page (S1), and an old-format code
  - 375px / 320px and dark mode

## Out of scope

Admin screens (part 4), sub admin assignment (part 5), favorites / statistics pages (not built yet; they will take the faculty from the URL like the rest).
