# Visiting other faculties (same level) – Roadmap and shared rules

## Goal

A student who buys a level in **one** faculty can also study that **same level in every other faculty**.

Example: Amine buys **3ème année · Alger**. In the top bar he finds **"Autres facultés"**, which lists:

- 3ème année · Alger (his faculty, where he bought it)
- 3ème année · Oran
- 3ème année · Constantine (once its 3A is open)

He opens Oran 3A and can build QCM and exam sessions from Oran's modules, courses and past exams, exactly as an Oran subscriber can. He gets **only 3A** there: Oran's 1A, 2A, 4A… stay locked unless he buys them.

Today (faculty spaces F3) a subscription opens one faculty only. This roadmap changes that rule and the screens that depend on it.

## Vocabulary

| Word | Meaning |
|---|---|
| **Faculté principale** (home faculty) | The faculty of the student's **first** subscription ever (owner, 2026-12-15). In every other faculty they are a **visiteur**, and their comments there carry the tag "Visiteur · Alger". |
| **Visite** (visit) | Access to the same level in another faculty, given by a running subscription elsewhere. Not stored: computed from the subscriptions, like session locking. |
| **Accès direct** | A subscription in this faculty (today's rule, unchanged). |

## Owner decisions (approved 2026-12-15)

The owner asked to **keep it simple**: V1–V8 as recommended, V9 simplified (no visitor numbers), and none of the extra ideas X1–X10 for now.

| # | Question | Approved |
|---|---|---|
| V1 | Which subscriptions give visits? | **All sources** (code, Chargily payment, receipt, admin grant). A student shouldn't care how they paid. |
| V2 | Résidanat | **Résidanat in Alger opens Résidanat in every faculty** (same level = same rule), but its "unlocks the 6 years" bonus stays in its **own faculty only** (F3 unchanged). So a Résidanat Alger student visits Résidanat Oran, not Oran 3A. |
| V3 | Hidden faculties and hidden years | **No visits** to a hidden faculty (`Faculty.isActive = false`) or a hidden level (`FacultyYear.isActive = false`) of another faculty. A student keeps their own hidden year (today's rule). |
| V4 | Price difference between faculties (**important, money**): with this rule, buying the cheapest faculty (e.g. Oran's launch price) gives the same level everywhere, so students will buy where it is cheapest. | **Approved by the owner (2026-12-15): one price per level in every faculty.** Part 3 adds a warning in the admin when the same level has different prices in two faculties. |
| V5 | Offers in a visited faculty | A level the student already has through a visit shows **"Inclus avec ton abonnement 3A · Alger"** instead of "Acheter". Other levels of that faculty can still be bought normally. |
| V6 | Where "Autres facultés" lives | Top bar faculty switcher on desktop (always shown once the student can open 2 faculties), with two groups "Ma faculté" / "Visiter"; on phones the same list in the user menu and a sidebar item. |
| V7 | After login, which faculty opens? | **Unchanged**: the last faculty opened (`tq_faculty` cookie / `User.lastFacultyId`). A visit to Oran makes Oran the last faculty. |
| V8 | Visitors in comments | **Allowed** (they were corrected on the question, so no spoiler). They carry the tag **"Visiteur · Alger"** (their home faculty) so locals know they come from another faculty (owner, 2026-12-15). |
| V9 | Admin numbers | **Unchanged**: "Abonnés actifs" of a faculty keeps counting real subscribers only. No visitor numbers (simple). |

## Parts

| # | Spec | What | Needs |
|---|---|---|---|
| 1 | `cross-faculty-1-spec.md` | Access rule: same level in every faculty. Pure rule, `getAccessibleFacultyYearIds` with the reason (direct / Résidanat / visit / staff), every place that reads subscriptions checked, tests, check script. No migration. | – |
| 2 | `cross-faculty-2-spec.md` | Student screens: "Autres facultés" switcher, picker badges, shell and year switcher for a visited faculty, subscription page and landing "Inclus", "En visite" chip, comments level tag, dashboard banner. | 1 |
| 3 | `cross-faculty-3-spec.md` | Admin and docs: price-difference warning, user page shows visits, overview update. Small. | 2 |

Each part ends with lint, type-check, build, `npm test` and the existing `*:check` scripts passing.

## Shared rules

- **One function decides access**: `getAccessibleFacultyYearIds(userId, facultyId)` (`src/server/access.ts`) with its pure rules in `src/lib/faculty/access.ts`. Every page, Server Action and service already goes through it (builders, player, answers, favorites, comments, discussion, profiles, session locking). Nothing may read `subscriptions` directly to decide access after part 1.
- **A visit is never stored.** No row is written when a student opens Oran. It starts and ends with the subscription it comes from (renewal, expiry, transfer, admin "Terminer" all apply at once).
- **Content stays per faculty.** Oran's modules, courses, exams, stats (`UserCourseStat` is per course, so per faculty), sessions and comments stay Oran's. A visit only opens them.
- **Sessions are per faculty year (unchanged, owner decision 2026-12-15).** To play Oran's questions the student goes to Oran: Oran's builders, Oran's sessions, Oran's stats. A session never mixes faculties: the point of the feature is that students **visit** faculties, and a mixed session would remove the reason to visit. A session created in Oran 3A belongs to Oran 3A; it is locked when the student loses the visit and unlocked when they renew, like today.
- **The faculty still comes from the URL**, never from the client body.
- **Never seed production.** The demo seed may get one visiting student (dev branch only).

## More ideas (not built for now: owner asked to keep it simple)

| # | Idea | Why | Size |
|---|---|---|---|
| X1 | **"Ce cours existe aussi à Oran (42 questions)"** in the QCM course picker and on weak courses: courses matched by name (`nameKey`) across faculties of the same level. The link **sends the student to Oran's builder** with that course already ticked (`/oran/sessions/new/qcm?year=3a&course=…`); it never adds Oran's questions to the current session. | Pushes students to visit, where they already work. | S |
| X2 | ~~Session multi-facultés~~ **Dropped (owner, 2026-12-15)**: mixing faculties in one session would make visiting pointless. Sessions stay per faculty. | – | – |
| X3 | **"Examens de 3A dans toutes les facultés"**: one catalog page listing the exams of the level everywhere, with filters by faculty. | Students like to try other faculties' exams before their own. | M |
| X4 | **Stats compared by faculty**: "Cardiologie: Alger 62 %, Oran 48 %" on the statistics page. | Tells the student which faculty's exams are harder for them. | M |
| X5 | **"Nouveau ailleurs"**: the dashboard banner also tells "3 nouveaux examens 3A à Oran". | Brings students back to visited faculties. | S |
| X6 | **"Tous mes favoris"**: one favorites page across faculties (today per faculty). | Favorites from visits aren't lost in another space. | S |
| X7 | **Two products**: "Pass faculté" (cheaper, one faculty) and "Pass national" (all faculties of the level). Needs a `scope` on the subscription (migration) and changes to codes, receipts and Chargily. | Fixes V4 if price differences become a problem; more revenue from serious students. | L |
| X8 | **Visitor analytics for the admin**: which faculties are visited most, by students of which faculty. | Shows where to add content first. | S (in part 3) |
| X9 | **Same question in two faculties**: pg_trgm look-alike check across faculties of the same level, shown to the content team. | Faculties often reuse questions; avoids typing twice and shows "Aussi tombée à Oran 2023" to students. | M |
| X10 | **"Faculté d'origine" choice**: the student picks which faculty is home (used by `/continue`, dashboard greeting, profile). | Useful once a student has subscriptions in two faculties. | S |
