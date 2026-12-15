# Visiting other faculties Part 1: Access rule (same level everywhere)

Roadmap, decisions V1–V9 and shared rules: @context/features/cross-faculty-roadmap.md.

## Overview

Change the access rule so that a running subscription to a level in one faculty also opens **that level in every other visible faculty**. This part is server and rules only: the student can already reach `/oran/dashboard` with an Alger 3A subscription and use Oran 3A, but the screens (switcher, "Inclus" offers…) come in part 2.

No migration: a visit is computed from the existing `subscriptions`, `faculty_years`, `faculties` and `study_years` rows.

## The new rule

For a **student** in faculty F (the URL's faculty), the accessible faculty years are:

1. **Direct**: the faculty years of F of their running subscriptions (`startsAt <= now < expiresAt`), even hidden ones. Unchanged.
2. **Résidanat of F**: when they hold a running Résidanat subscription **in F**, every active year of F. Unchanged (F3, V2).
3. **Visit (new)**: when F is visible (`Faculty.isActive`), every **active** faculty year of F whose **level** (`studyYearId`) is the level of one of their running subscriptions in **another** faculty (V1, V3). The Résidanat level matches the Résidanat level (V2); its "unlocks all years" bonus never crosses faculties.

Staff: unchanged (admins every active year, sub admins their assigned faculties). Free samples: unchanged.

Examples (now = 2026-12-15):

| Subscriptions | Faculty opened | Accessible |
|---|---|---|
| 3A Alger | Oran (3A open) | Oran 3A (visit) |
| 3A Alger | Oran (3A hidden) | nothing (V3) |
| 3A Alger | Constantine (faculty hidden) | nothing, and `canEnterFaculty` stays false (V3) |
| Résidanat Alger | Alger | every active Alger year (F3) |
| Résidanat Alger | Oran | Oran Résidanat only (V2) |
| 3A Alger + 5A Oran | Oran | Oran 5A (direct) + Oran 3A (visit) |
| 3A Alger, renewal not started yet, current period expired | Oran | nothing (a future period doesn't count, like today) |

## Pure rules (`src/lib/faculty/access.ts`)

- `AccessYear` gains `studyYearId`.
- `AccessInput` gains `facultyActive: boolean`; `subscribedYears` now holds the running subscriptions of **every** faculty (today: this faculty only).
- New `facultyAccess(input): FacultyYearAccess[]` with
  ```ts
  type AccessVia = "staff" | "direct" | "residanat" | "visit";
  interface FacultyYearAccess { id: string; via: AccessVia; fromFacultyYearIds: string[] }
  ```
  `fromFacultyYearIds` = the subscriptions giving a visit (empty otherwise), so part 2 can say "via 3A · Alger". When a year is reachable in two ways, the strongest wins: `staff` > `direct` > `residanat` > `visit`.
- `accessibleFacultyYearIds(input)` stays and returns `facultyAccess(input).map((a) => a.id)` (no caller changes).
- `isVisitOnly(access, facultyYearId)` helper for the UI.

## Server (`src/server/access.ts`)

- `getAccessibleFacultyYearIds(userId, facultyId)` keeps its signature (React `cache`). Its query changes:
  - user: role, staff faculties, running subscriptions **in every faculty**, each with `facultyYear { id, facultyId, isActive, studyYearId, studyYear.unlocksAllYears }`;
  - faculty years of F with `studyYearId`, plus `faculty.isActive` (one query, `include` the faculty or read it from `resolveFaculty`).
  Still 2 queries, run together.
- New `getFacultyAccess(userId, facultyId)` (same React `cache`, shares the loaded data) returns the detailed list; `getAccessibleFacultyYearIds` is built on it.
- `canEnterFaculty`: unchanged code; with V3 a hidden faculty gives no visit, so visitors stay out of hidden faculties.
- `canOpenFacultyYear`: unchanged (goes through the new rule).

## Places that read subscriptions directly (to check one by one)

Every one must either go through the access function or be explicitly about **real** subscriptions. List from `grep subscription.(findMany|findFirst|count)` and raw `FROM subscriptions`:

| File | Use | Change in part 1 |
|---|---|---|
| `src/server/dashboard.ts` `getActiveSubscriptions` | shell subscription list of this faculty | Keep real subscriptions. Visited years are added in part 2 (shown "via 3A · Alger"). `resolveYear` must accept a visited year: it reads the accessible ids, check it does. |
| `src/server/subscriptions.ts` (offers, `getOtherFacultySubscriptions`, `grantYear`) | buying, renewing | Unchanged here. "Inclus" in part 2. `grantYear` never looks at visits. |
| `src/server/payment-proofs.ts` (Résidanat already covers the year) | refuse a useless receipt | Add: a level already covered by a **visit** is refused the same way ("Tu as déjà accès à la 3ème année d'Oran avec ton abonnement d'Alger"). Same check for the Chargily checkout when it lands. Codes are **not** refused (a code can be a gift or a renewal of the home faculty). |
| `src/server/faculties.ts` (picker personal block, `getUserFacultyIds`) | "Abonné" badges, faculty switcher | Part 2. |
| `src/server/comments.ts` `authorLevels` | level tag next to a comment author | Part 2 (V8). |
| `src/server/profiles.ts` `canSeeProfiles` and every `correctedFor` | comment and profile access | Already through `getAccessibleFacultyYearIds`: verify with the check script. |
| `src/server/admin/*` (stats, users, faculty cards, transfer, delete checks) | admin numbers and actions about real rows | Unchanged (V9). |
| `src/server/account-deletion.ts` | running access lost on deletion | Unchanged (lists real subscriptions). |

## Things that must keep working

- **Session creation** (QCM, exam, mistakes, favorites): every course / exam / module is checked to belong to the chosen faculty year, and that year to be accessible. A visit year passes; another level of the visited faculty is refused.
- **Session lock**: an Oran 3A session is locked when the Alger 3A subscription expires and unlocked by its renewal, with answers and stats kept.
- **Player and answers**: `submitAnswer` / `submitCaseAnswers` check access per request through the same function.
- **Transfer (I5)** and admin "Terminer": the visits from the old period end at the same instant (nothing to do: computed).
- **Hidden faculty landing**: non-staff without a direct subscription still go to their dashboard (V3).

## Tests

- `tests/faculty/access.test.ts` (extend): every row of the examples table; strongest reason wins; visits ignore inactive years and inactive faculties; Résidanat bonus stays home; staff unchanged; `fromFacultyYearIds` lists both sources when a student has the level in two faculties.
- Action test if the receipt refusal goes through an action (`tests/actions/…`): the new refusal maps to its French message.

## Check script

New `npm run cross-faculty:check` (`script/check-cross-faculty.ts`, dev branch only via `assertDemoSeedAllowed`), temporary students, cleaned up:

1. Alger 3A student: Oran 3A accessible, Oran 5A not, hidden Oran year not, Constantine (hidden) not and `canEnterFaculty` false.
2. Creates a QCM session and an exam session in Oran 3A; refused with an Oran 5A course.
3. Answers a question in Oran: `UserCourseStat` on the Oran course, session counters right.
4. Ends the Alger subscription (admin "Terminer" service): the Oran session is locked and its answers kept; a renewal unlocks it.
5. Résidanat Alger: Oran Résidanat yes, Oran 3A no.
6. Comment access and profile access open on an Oran question after correction.
7. Receipt for Oran 3A refused while the visit runs.

Existing checks to re-run: `faculty:check` (its "Oran-only student sees no Alger content" becomes "sees only the same level"), `sessions:check`, `exam-sessions:check`, `player:check`, `comments-1:check`, `comments-6:check`, `favorites:check`.

## Docs

- Overview: Business Rule 1 (access) and Features A ("a subscription in Alger opens nothing in Oran" → new rule). The rest of the doc changes in part 3.

## Out of scope

UI (part 2), admin numbers (part 3), ideas X1–X10.
