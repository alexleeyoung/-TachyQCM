# Faculty Spaces – Roadmap and shared rules

## Goal

TachyQCM becomes **one site per faculty**. The student first picks a faculty (Alger, Oran, Constantine…). From then on, they are "inside" that faculty's site:

- the logo reads **TachyQCM** with **Alger** under it
- the offers are that faculty's years ("3ème année · Alger") with its own prices
- modules, courses, exams and questions are that faculty's only
- every query fetches only that faculty's data

Admins and sub admins also pick a faculty first, then work inside it.

This replaces the "multi-wilaya later" note: sources are no longer cities. An exam is only **Externat** or **Résidanat**, and the city is the faculty it belongs to.

Do these parts **before** admin parts 5–14 (`admin-roadmap.md`), because every one of those touches data that becomes faculty-scoped.

## Owner decisions (approved 2026-12-03)

| # | Decision |
|---|---|
| F1 | **Modules and courses are per faculty.** Each faculty has its own structure. The admin can copy a structure from another faculty instead of retyping it (part 4.2). |
| F2 | **The faculty is in the path**: `tachyqcm.com/alger/dashboard`. One account and one login for all faculties. A subdomain (`alger.tachyqcm.com`) can be added later as a rewrite on top of the same routes. |
| F3 | **Résidanat is per faculty.** Résidanat Alger holds Alger's résidanat content and unlocks Alger's 6 years only. |
| F4 | **Sub admins are assigned to faculties.** They see and edit only their faculties; admins see all. |

## Vocabulary (used in every part)

| Word | Model | Example |
|---|---|---|
| **Faculté** | `Faculty` (new) | Alger, slug `alger` |
| **Niveau** (level) | `StudyYear` (kept, global) | 3ème année, slug `3a`; Résidanat |
| **Année de la faculté** (what is sold, the student's "space") | `FacultyYear` (new) | 3ème année · Alger, 2 500 DA, active |
| **Type d'examen** | `SourceKind` on `Exam` | Externat, Résidanat |

Everything that today points to `StudyYear` (modules, subscriptions, codes, payments, receipts, sessions) points to `FacultyYear` instead. `StudyYear` stays as the list of levels (name, order, "unlocks all years").

## Parts

| # | Spec | What | Needs |
|---|---|---|---|
| 1 | `faculty-space-1-spec.md` | Data model, migration, seed, access rules. The app keeps working on a default faculty. | – |
| 2 | `faculty-space-2-spec.md` | Routing: faculty picker, faculty landing page, `/[faculty]/…` student routes, branding, faculty switcher, old URL redirects | 1 |
| 3 | `faculty-space-3-spec.md` | Student data per faculty: shell, dashboard, subscription page, codes and receipts, session builders, player, per-faculty caches, speed fixes | 2 |
| 4.1 | `faculty-space-4-1-spec.md` | Admin inside a faculty: faculty cards on `/admin`, `/admin/[faculty]/…` (structure, years per faculty with launch prices, exams), `publishedAt` on publish, global Niveaux and payments with a faculty filter | 3 |
| 4.2 | `faculty-space-4-2-spec.md` | Managing faculties: faculty CRUD, color and emblem upload (public R2), hide / delete, interested people and "Prévenir", copy structure | 4.1 |
| 5 | `faculty-space-5-spec.md` | Sub admin faculty assignment, `/redaction/[faculty]`, updates to admin specs 5–14 and the overview | 4.2 |

Each part ends with lint, type-check, build, Vitest and the existing `*:check` scripts passing, like every feature.

## Shared rules

- **The faculty always comes from the URL** (`params.faculty`), is resolved on the server (`resolveFaculty(slug)`, cached), and is never trusted from the client body. Every service that reads content takes a `facultyId` or a `facultyYearId` and checks that the ids it receives belong to it.
- **One helper builds every link**: `facultyPath(slug, "/dashboard")` (`src/lib/faculty/paths.ts`). No hard-coded `/dashboard` or `/sessions/...` links remain after part 2.
- **Caches are per faculty**: tag `structure:<facultyId>` (plus `faculties` for the faculty list). An admin change in Oran never empties Alger's cache (part 3).
- **Access**: a student opens a faculty year when they have an active subscription to it, or to that faculty's Résidanat, or by a visit (the same level subscribed in another faculty: rules and decisions in @context/features/cross-faculty-roadmap.md). Admins open everything; sub admins open their assigned faculties (part 5).
- **Never seed production.** The only data written to production is the part 1 migration that attaches existing rows to a default faculty.
- Audit rows for faculty and faculty-year changes, like the rest of the admin.

## Speed: why this helps

- Smaller queries: each page reads one faculty year's modules and exams instead of a whole level across cities.
- Per-faculty cache tags: a content edit only invalidates that faculty's cache.
- The faculty picker and faculty landing pages are public and identical for everyone, so they are cached and served instantly.
- Part 3 also fixes the query waterfalls `perf-doctor` found (dashboard sessions and type groups, login device check).
- The hosting move to Frankfurt (`region-move-spec.md`, end of project) is still the biggest win for Algeria.

## Extra features (all approved by the owner, 2026-12-03)

| # | Feature | Schema (part 1) | Built in |
|---|---|---|---|
| I1 | **Faculty identity**: each faculty has its own color and its own **regional emblem**, an image the admin uploads (e.g. a simple drawing of a landmark: Maqam Echahid for Alger, Santa Cruz for Oran, the bridges for Constantine). Until an emblem is uploaded, a monogram (the 3-letter code in a colored chip, e.g. "ALG") stands in. **Never the university's official logo or seal** (unless the faculty gives written permission): the site must not look like the faculty's official site. | `Faculty.code`, `Faculty.color`, `Faculty.emblemKey` | Part 2 (picker, landing, logo line, shell accent); part 4.2 (admin edits and upload) |
| I2 | **Public faculty pages for Google**: `/alger` lists levels, modules and exam counts ("QCM médecine Alger – 3ème année"), with metadata, a sitemap and robots rules. Questions stay private. | – | Part 2 |
| I3 | **"Nouveau à Alger"** banner on the dashboard when exams were published in the student's faculty since their last visit. | `Exam.publishedAt`, `FacultyVisit` | Part 3 (banner); part 4.1 (`publishedAt` set on publish) |
| I4 | **Codes that show their faculty**: `TQ-ALG-7K2P-9XWD` instead of `TQ-7K2P-9XWD`. Old codes still work. | `Faculty.code` | Part 1 (format, demo seed); part 3 (code input); admin part 9 (generation) |
| I5 | **Faculty transfer**: an admin moves a student's subscription to the same level in another faculty, keeping the remaining days. | – | Part 5 |
| I6 | **Launch prices per faculty**: a temporary price with an end date on a faculty year. | `FacultyYear.promoPriceDzd`, `promoEndsAt` | Part 3 (shown to students); part 4.1 (admin edits) |
| I7 | **"Bientôt" faculties collect interest**: on a faculty with no open year, anyone can leave their email and is told when it opens. | `FacultyInterest` | Part 2 (form); part 4.1 (count on the admin cards); part 4.2 (list, CSV, "Prévenir" button) |
