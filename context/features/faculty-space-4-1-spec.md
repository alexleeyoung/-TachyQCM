# Faculty Spaces Part 4.1: Admin inside a faculty

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs parts 1–3. Followed by @context/features/faculty-space-4-2-spec.md.

## Overview

`/admin` opens on faculty cards. Picking one opens that faculty's panel, `/admin/alger/…`. Structure (the faculty's years, modules and courses) and exams there belong to that faculty only. The global sections stay at `/admin/…`: Paiements and the Niveaux tab, plus Utilisateurs and Journal d'audit later. After this part, `getAdminFaculty()` and every `TODO(faculty-4)` are gone, and the faculty always comes from the admin URL.

Creating, editing and deleting faculties, the emblem upload, interested people and the structure copy come in part 4.2.

No migration: every column this part needs exists since part 1.

## Decisions to confirm at the start

| # | Question | Recommended |
|---|---|---|
| A1 | Global or per faculty | **Global:** Facultés (Niveaux tab in this part, the faculty list in 4.2), Paiements (receipt queue with a faculty filter), and later Utilisateurs and Journal d'audit. **Per faculty:** Accueil, Structure (the faculty's years, modules and courses), Examens, and later Questions, Import, Codes and Signalements. |
| A4 | Remember the admin's faculty | A `tq_admin_faculty` cookie. `/admin` still shows the cards, with "Continuer avec Alger" on top, like the student picker. |
| A5 | Old admin URLs | `/admin/structure` and `/admin/exams[/…]` redirect to the same page in the cookie's faculty, else Alger (the first active faculty by order), and keep the query. The old `?source=` links are dropped. |

## Routes

```
src/app/(admin)/admin/page.tsx                  → faculty cards + global block
src/app/(admin)/admin/faculties/page.tsx        → global: "Niveaux" tab ("Facultés" tab shows "Bientôt" until 4.2)
src/app/(admin)/admin/payments/…                → global (existing, + faculty filter and column)
src/app/(admin)/admin/[faculty]/layout.tsx      → resolves the faculty (inactive allowed for admins), 404 when unknown
src/app/(admin)/admin/[faculty]/page.tsx        → faculty home (today's admin home, scoped)
src/app/(admin)/admin/[faculty]/structure/…     → "Années" tab (faculty years) + "Modules et cours" tab
src/app/(admin)/admin/[faculty]/exams/…         → list, coverage, exam page, preview (moved)
src/app/(admin)/admin/structure, exams/…        → redirects only (A5)
```

- Static admin routes (`faculties`, `payments`, `structure`, `exams`) win over `[faculty]`. Add them to `RESERVED_SLUGS`, and extend the existing test that checks top-level route folders so it also covers `src/app/(admin)/admin/*`.
- New pure helper `adminFacultyPath(slug, "/exams")` in `src/lib/faculty/paths.ts`. Every per-faculty admin link goes through it, and the existing Vitest scan also rejects hard-coded `"/admin/exams"` and `"/admin/structure"` links.
- `src/lib/work-navigation.ts`: the sidebar shows the faculty block (emblem, name, and a "Changer" link to `/admin`) above the per-faculty items. The global items go in their own section, "Toutes les facultés". On `/admin` and the global pages there is no faculty block.
- Breadcrumb: "Alger › Contenu › Examens".
- `ViewSwitcher` / `lastPathFor` accept the new admin paths. Switching from the student view in `/oran/…` opens `/admin/oran` when the admin was last there, else `/admin`.
- Visiting `/admin/<slug>/…` sets `tq_admin_faculty` (same pattern as `RememberFaculty`, cookie only, no DB column).

## `/admin`: faculty cards

- One card per faculty, inactive ones included with a "Masquée" badge, in `sortOrder`. Each card shows:
  - the emblem or the monogram chip in the faculty color (I1, `FacultyEmblem`)
  - the open levels ("1A–6A, Résidanat", `yearRange` / `levelsSummary`)
  - published questions and drafts
  - active subscribers (distinct users, started and not expired)
  - pending receipts, in red when > 0
  - for a faculty with no open year: "12 personnes intéressées" (I7, count only; the list and "Prévenir" come in 4.2)
- "Continuer avec Alger" on top when `tq_admin_faculty` points to a faculty (A4).
- Global block: Facultés, Paiements (pending badge) and Niveaux, plus "Bientôt" items for Utilisateurs and Journal d'audit.
- The counts come from one grouped `$queryRaw` per page, never one query per card. The shaping into card data is a pure function (`src/lib/admin/faculty-cards.ts`), tested.
- "Nouvelle faculté" is **not** here yet (4.2).

## Faculty home `/admin/[faculty]`

Today's admin home (receipts, open reports, drafts cards and the "Bientôt" shortcuts), scoped to the faculty. The receipt count is this faculty's pending receipts, with a link to `/admin/payments?faculty=<slug>`.

## Faculty structure: "Années" tab

- One row per level (all global levels, in order):
  - **open:** price, active subscribers, modules, Active / Masquée, and the edit sheet with the price warning from admin part 2.
  - **launch price (I6)** in the same sheet: a "Prix de lancement" switch with a price and an end date. Zod checks that the price is below the regular price and that the date is in the future; the database check `faculty_years_promo_check` is the safety net (its error is mapped to a French message). Turning the switch off clears both fields. While it runs, the row shows a "Lancement · jusqu'au 31/01" badge (`launchPriceLabel`).
  - **not open:** an "Ouvrir" button, then a small sheet with the price (and an optional launch price) that creates the `FacultyYear`. A second click or a concurrent open fails cleanly on the `(facultyId, studyYearId)` unique key ("Cette année est déjà ouverte").
- Résidanat row note: "Débloque les 6 années d'Alger" (F3).
- Closing an open year means hiding it (same rules and confirmation as hiding a study year today).
- **Delete** an opened year only when it is empty: no modules, subscriptions, codes, payments, receipts or sessions. Otherwise `BlockedDelete` lists the counts.
- Concurrency: forms send the values they loaded (`expected`), like the other admin forms.

## Faculty structure: "Modules et cours" tab

Admin part 3's editor, unchanged, except that the year chips are this faculty's open levels (hidden ones included), and every query and mutation is scoped to the faculty year. A faculty with no open year shows "Aucune année ouverte" with a link to the Années tab.

## Exams (moved under the faculty)

- List, coverage, exam page and preview from admin part 4, scoped to the faculty. The "Type d'examen" filter, column and form select already exist (part 1).
- Every exam action checks that the exam, module and faculty year belong to the faculty in the URL. The action receives the faculty slug as an argument, resolves it on the server and refuses any id outside it ("Introuvable dans cette faculté").
- `findExamByKey` and the duplicate check stay on `(moduleId, kind, examYear, period)`; the module must belong to the faculty.
- `publishExamDrafts` sets `Exam.publishedAt` when it is still null, in the same transaction, so the exam shows in the students' "Nouveau à …" banner (I3). Publishing more questions later doesn't change it. Note this rule in `admin-roadmap.md` for the question editor (admin parts 5–7).
- The "catalogue étudiant" link and the preview use the faculty from the URL.

## Niveaux (global)

`/admin/faculties?tab=levels`: the global levels table (order ↑ / ↓, name, slug, "Débloque toutes les années" tag, number of faculties where it is open). Edit name and slug in a `FormSheet`; reorder. There is no create or delete (the 7 levels are fixed). The "Facultés" tab shows "Bientôt" until 4.2.

## Payments (global)

- Receipt queue: a "Faculté" column and filter (`?faculty=<slug>`), and the year label "3A · Oran".
- Approval grants the receipt's faculty year (flow unchanged).

## Server

- `src/server/admin/faculties.ts` (new): `getFacultyCards()` (one grouped query), `resolveAdminFaculty(slug)` (inactive allowed, React `cache`), `listFacultyYearsAdmin(facultyId)`, `openFacultyYear`, `updateFacultyYear` (price, launch price, active, with `expected`), `deleteFacultyYear` (empty only), and levels `updateStudyYear` / `moveStudyYear`.
- `src/server/admin/structure.ts`, `modules.ts`, `exams.ts`: take `facultyId` / `facultyYearId` from the resolved URL faculty and check that every received id belongs to it.
- `src/actions/admin/revalidate.ts`: `contentChanged(facultyId)` takes the faculty instead of `getAdminFaculty()`. Faculty-year and level changes also call `updateTag(FACULTIES_CACHE_TAG)` (picker and landings show levels and prices).
- `getAdminFaculty` / `getAdminFacultyUncached` removed; check scripts pass the faculty explicitly.
- Permissions: new `faculties.manage` (admin only) in `src/lib/permissions.ts`, used by the cards' global block and the Niveaux tab. Faculty years stay under `structure.manage`.
- Audit entity types: `faculty_year` (open, update, hide, delete) and `study_year` (levels, existing).

## Tests

- Vitest:
  - `adminFacultyPath` and the old-URL redirect helper (A5)
  - the faculty-card count shaping
  - launch-price validation (below the price, date in the future, both or neither)
  - route-folder / reserved-slug test extended to the admin folder
  - the link scan rejects hard-coded per-faculty admin links
- New `npm run admin-faculties:check` (dev branch only via `assertDemoSeedAllowed`, cleans up after itself):
  - open a faculty year in Constantine, a second open refused, edit its price, a launch price above the price refused, delete it while empty
  - delete refused on a faculty year with modules or subscriptions
  - an exam / module / course id from another faculty is refused by every exam and structure action
  - `publishedAt` is set by the first publish and unchanged by a second one
  - the card counts match direct counts for every faculty
- `admin-structure:check`, `admin-modules:check` and `admin-exams:check` updated for faculty years and run.
- Browser: `/admin` cards → Oran → Examens → create an exam → publish → the student sees "Nouveau à Oran"; open a year in Constantine with a launch price; `/admin/exams` bookmark redirects; 375px.

## Out of scope

Faculty create / edit / hide / delete, emblem upload, interested people and "Prévenir", copy structure (part 4.2). Sub admin assignment and `/redaction/[faculty]` (part 5).
