# Faculty Spaces Part 4: Admin per faculty

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs parts 1–3.

## Overview

`/admin` opens on faculty cards. Picking one opens that faculty's panel, `/admin/alger/…`, where structure, modules, courses and exams are that faculty's only. A few sections stay global: faculties, levels, payments, and later users and audit. The admin can create faculties, open levels in them with a price, and copy a structure from another faculty.

## Decisions to confirm at the start

| # | Question | Recommended |
|---|---|---|
| A1 | Global or per faculty | **Global:** Facultés (+ Niveaux tab), Paiements (receipt queue, with a faculty filter), later Utilisateurs and Journal d'audit. **Per faculty:** Accueil, Structure (years of the faculty, modules and courses), Examens, later Questions, Import, Codes and Signalements. |
| A2 | What the copy tool copies | **Modules and courses only** (names and order) for the chosen levels. Never exams or questions. Existing names are skipped, never overwritten. |
| A3 | Deleting a faculty | Only when it has no faculty year with content, subscriptions, codes or payments. Otherwise "Masquer" (inactive) is the way out. |
| A4 | Remember the admin's faculty | `tq_admin_faculty` cookie. `/admin` still shows the cards, with "Continuer avec Alger" on top, like the student picker. |

## Routes

```
src/app/(admin)/admin/page.tsx                     → faculty cards + global sections
src/app/(admin)/admin/faculties/…                  → global: faculties list, faculty page, Niveaux tab
src/app/(admin)/admin/payments/…                   → global (existing, + faculty filter and column)
src/app/(admin)/admin/[faculty]/layout.tsx         → resolves the faculty (inactive allowed for admins)
src/app/(admin)/admin/[faculty]/page.tsx           → faculty home (today's admin home, scoped)
src/app/(admin)/admin/[faculty]/structure/…        → "Années" tab (faculty years) + "Modules et cours" tab
src/app/(admin)/admin/[faculty]/exams/…            → list, coverage, exam page, preview (moved)
```

- Static admin routes (`faculties`, `payments`) win over `[faculty]`. Both are in `RESERVED_SLUGS`.
- `src/lib/work-navigation.ts`: the sidebar shows the faculty block (name plus a "Changer" link to `/admin`) above the per-faculty items, and the global items in their own section ("Toutes les facultés").
- Breadcrumb: "Alger › Contenu › Examens".
- `ViewSwitcher` / `lastPathFor` accept the new admin paths. Switching from the student view in `/oran/…` opens `/admin/oran` when the admin was last there, else `/admin`.

## `/admin`: faculty cards

- One card per faculty, inactive ones included with a "Masquée" badge. Each shows:
  - the monogram chip in the faculty color (I1)
  - open levels
  - published questions and drafts
  - active subscribers
  - pending receipts, in red when > 0
  - for a faculty with no open year: "12 personnes intéressées" (I7)
- "Nouvelle faculté" button; "Continuer avec Alger" on top (A4).
- Global block: Facultés, Paiements (pending badge), Niveaux; "Bientôt" items for Utilisateurs and Journal d'audit.
- The counts come from one grouped query per page, not one per card.

## Faculties (global)

- **List** (admin kit `DataTable`): order (↑ / ↓), name, slug, full name, open levels, subscribers, status Active / Masquée.
- **Create / edit** in a `FormSheet`:
  - name
  - slug, suggested from the name and editable only while the faculty is empty: checked against `RESERVED_SLUGS` and uniqueness, lowercase a–z and dashes
  - full name
  - **code** (I1, I4): 3 uppercase letters, suggested from the name, unique. Editable only while no approval code uses it, because printed codes carry it.
  - **color** (I1): swatches of the palette with a live preview of the emblem and the logo line, in light and dark
  - **regional emblem** (I1): upload, replace or remove an image of the region (a landmark, a symbol of the city)
    - PNG or WebP only, square, ≤ 300 KB. No SVG, which can carry scripts. The server checks the magic bytes, like receipts, and resizes to 256×256 in the browser before upload.
    - stored in a **public** R2 bucket (`R2_PUBLIC_BUCKET`, `R2_PUBLIC_URL`, new in `.env.example`; admin part 6 reuses it for question images) under `faculties/<id>/<hash>.webp`; the old file is deleted on replace
    - a note under the field: "N'utilise pas le logo officiel de l'université sans son accord écrit."
    - a live preview at the 3 sizes, light and dark; "Retirer" brings the monogram back
  - active
- **Hide:** a confirmation that tells how many active subscribers keep access (their subscriptions stay valid, and they can still open the faculty through their dashboard link).
- **Delete:** A3, with `BlockedDelete` explaining the counts.
- **Interested people (I7)**, on the faculty page:
  - the count and the latest emails (masked: `a***@gmail.com`), plus a CSV export for the admin
  - **"Prévenir les 12 personnes"**, enabled once the faculty is active with at least one open year:
    - a confirmation shows the email text
    - sends one email each through Resend ("La faculté d'Oran est ouverte sur TachyQCM", link to `/oran`)
    - sets `notifiedAt`; people already notified are never emailed again
    - without a Resend key, dev prints the emails like the auth emails do
  - audit `faculty` UPDATE `{ interestsNotified: n }`
- **Niveaux tab:** the global levels (name, slug, order, "Débloque toutes les années"). This is the existing study-years table without price and active, which moved to faculty years.

## Faculty structure: "Années" tab

- One row per level:
  - **open:** price, active subscribers, modules, Active / Masquée, edit sheet with the price warning from admin part 2
  - **launch price (I6)** in the same sheet: a "Prix de lancement" switch with the price and an end date. Zod checks the price is below the regular price and the date is in the future. The row shows a "Lancement · jusqu'au 31/01" badge while it runs.
  - **not open:** an "Ouvrir" button that creates the `FacultyYear` with a price
- Résidanat row note: "Débloque les 6 années d'Alger" (F3).
- Closing an opened year = hiding it (same rules as hiding a study year today). Deleting a faculty year is allowed only when it is empty.

## Faculty structure: "Modules et cours" tab

- Admin part 3's editor, unchanged, but the year chips are this faculty's open levels and every query and mutation is scoped to the faculty year.
- **"Copier depuis une autre faculté…"** (A2), a dialog:
  1. Choose the source faculty and its levels.
  2. Preview per level: "Cardiologie (12 cours) – nouveau", "Pneumologie – existe déjà, 3 cours ajoutés".
  3. Confirm.
  - Then one transaction per level, with one audit row per faculty year (`{ copiedFrom, modules, courses }`).

## Exams (moved under the faculty)

- List, coverage, exam page and preview from admin part 4, scoped to the faculty.
- "Source" filter / column / form select → **"Type"** (Externat / Résidanat chips).
- Coverage grid: the "source" select becomes a "type" select.
- `findExamByKey` and the duplicate check use `(moduleId, kind, examYear, period)`.
- `publishExamDrafts` sets `Exam.publishedAt` when it is still null, so the exam shows in the students' "Nouveau à …" banner (I3). Publishing more questions later doesn't change it. The question editor's publish (admin parts 5–7) must follow the same rule.
- Old links `/admin/exams?source=…` (from the removed Sources tab) are dropped. `/admin/exams` redirects to `/admin/<last faculty>/exams`.

## Payments (global)

- Receipt queue: "Faculté" column and filter, and the year label "3A · Oran".
- Approve grants the receipt's faculty year (unchanged flow).

## Server

- `src/server/admin/faculties.ts` (new): list with counts, create, update (with `expected` values like the other admin forms), hide, delete (A3), open / update / hide faculty years, `copyStructure` (A2).
- `src/server/admin/structure.ts`, `modules.ts`, `exams.ts`: take `facultyId` / `facultyYearId`, and check every received id belongs to it.
- Actions call `updateTag(structureTag(facultyId))`, plus `updateTag("faculties")` for faculty and faculty-year changes.
- Permissions: `faculties.manage` (admin only) in `src/lib/permissions.ts`.
- Audit entity types: `faculty`, `faculty_year`.

## Tests

- Vitest:
  - slug suggestion and validation
  - copy-structure planning (new / exists / added courses)
  - the faculty-card count shaping
- New `npm run admin-faculties:check` (dev branch only, cleans up after itself):
  - create, edit, hide, refused delete
  - open a faculty year
  - copy a structure, then copy it again and confirm nothing is duplicated
  - an exam id from another faculty is refused by every exam action
  - a faculty code can't change once an approval code uses it
  - emblem upload (a PDF and a file > 300 KB refused, replace deletes the old object)
  - a launch price above the regular price is refused
  - "Prévenir" emails only people not yet notified, and a second click sends nothing
  - `publishedAt` is set once
- `admin-structure:check`, `admin-modules:check`, `admin-exams:check` updated for faculty years.
- Browser: `/admin` cards → Oran → Examens → create an exam; copy Alger's 3A structure into Constantine; 375px.

## Out of scope

Sub admin assignment and the `/redaction` workspace (part 5); the admin parts 5–14 themselves.
