# Faculty Spaces Part 4.2: Managing faculties

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs part 4.1 (admin routes per faculty, faculty cards, Années tab, `faculties.manage`).

## Overview

The admin creates and edits faculties from the global "Facultés" section: name, slug, code, color, regional emblem, active. Each faculty gets its own admin page with its interested people and a "Prévenir" button. A new faculty is filled quickly by copying the modules and courses of another one. Hiding and deleting follow strict rules so nothing a student paid for disappears.

No migration: `Faculty`, `FacultyInterest.notifiedAt` and the rest exist since part 1. New environment variables for the public R2 bucket.

## Decisions to confirm at the start

| # | Question | Recommended |
|---|---|---|
| A2 | What the copy tool copies | **Modules and courses only** (names and order) for the chosen levels. Never exams or questions. Existing names are skipped, never overwritten. The target faculty year must already be open. |
| A3 | Deleting a faculty | Only when none of its faculty years has content, subscriptions, codes, payments, receipts or sessions. Otherwise "Masquer" (inactive) is the way out. Its visits and interests are deleted with it (cascade). |
| A6 | Faculty page URL | `/admin/faculties/[id]` (by id: the slug can change while the faculty is empty). |
| A7 | Who gets "Prévenir" emails | Only people with `notifiedAt = null`, and only once the faculty is active with at least one open, active year. |
| A8 | Students of a hidden faculty | Today (part 2) an inactive faculty returns 404 to students, so hiding cuts paying subscribers off. **Recommended:** subscribers with an active subscription there keep their `/<slug>/…` pages (the `[faculty]` layout allows an inactive faculty when the user has access to one of its years); the picker, landing, sitemap and new purchases hide it. |

## Routes

```
src/app/(admin)/admin/faculties/page.tsx        → "Facultés" tab (list) + "Niveaux" tab (from 4.1)
src/app/(admin)/admin/faculties/[id]/page.tsx   → faculty page: identity, years summary, interested people
```

- The `/admin` cards get a "Nouvelle faculté" button, and each card a ⋮ menu with "Modifier" and "Page de la faculté".

## Faculties list

- Admin kit `DataTable`: order (↑ / ↓), emblem, name, slug, full name, open levels, subscribers, status Active / Masquée, and a ⋮ menu (Modifier, Masquer / Afficher, Supprimer, Page).
- Search on name / slug / code; filter Active / Masquée.

## Create / edit (`FormSheet`)

- **name** (unique, case-insensitive)
- **slug**: suggested from the name (accents removed, lowercase a–z and dashes), editable only while the faculty is empty (no faculty year with content, subscriptions or codes). It is checked against `RESERVED_SLUGS`, uniqueness and `isValidFacultySlug`, with a live "déjà pris" message.
- **full name** ("Faculté de médecine d'Oran")
- **code** (I1, I4): 3 uppercase letters, suggested from the name (first 3 letters, then the next free variant), unique, `faculties_code_check` as the safety net. Editable only while no approval code uses it, because printed codes carry it.
- **color** (I1): swatches of the 8 `--faculty-*` palette keys with a live preview of the emblem and the logo line, in light and dark.
- **regional emblem** (I1):
  - upload, replace or remove an image of the region (a landmark, a symbol of the city)
  - PNG or WebP only, square, ≤ 300 KB. No SVG, which can carry scripts. The browser resizes to 256×256 WebP before upload, and the server checks the magic bytes and the size, like receipts.
  - stored in a **public** R2 bucket (`R2_PUBLIC_BUCKET`, plus the existing `NEXT_PUBLIC_R2_PUBLIC_URL`; add them to `.env.example`; admin part 6 reuses this bucket for question images) under `faculties/<id>/<sha256>.webp`. The old object is deleted after the new key is saved.
  - a note under the field: "N'utilise pas le logo officiel de l'université sans son accord écrit."
  - a live preview at the 3 sizes (picker, landing, logo line), light and dark. "Retirer" brings the monogram back and deletes the object.
- **active**: a new faculty starts inactive (it shows "Bientôt" on the picker). Making it active warns when it has no open year.
- Concurrency: `expected` values like the other admin forms.
- Create lands on the faculty's Années tab (`/admin/<slug>/structure`) to open its first levels.

## Hide / delete

- **Hide**: a confirmation that tells how many active subscribers it affects (A8).
- **Delete**: A3, with `BlockedDelete` explaining the counts. Empty faculty years are deleted with the faculty in the same transaction.

## Faculty page `/admin/faculties/[id]`

- Identity card (emblem, color, code, slug, status) with "Modifier".
- Years summary (open levels, prices, subscribers) linking to the Années tab.
- **Interested people (I7)**:
  - the count (total and not yet notified) and the latest 20 emails, masked (`a***@gmail.com`)
  - "Exporter CSV" (admin only, full emails, date, notified date)
  - **"Prévenir les 12 personnes"** (A7):
    - disabled with its reason until the faculty is active with at least one open year
    - a confirmation shows the email text
    - sends one email each through Resend ("La faculté d'Oran est ouverte sur TachyQCM", link to `/oran`), in batches, setting `notifiedAt` per person right after their email is sent (a failure stops the loop; people already notified are never emailed again, so a retry continues where it stopped)
    - without a Resend key, dev prints the emails like the auth emails do
    - audit `faculty` UPDATE `{ interestsNotified: n }`
    - rate-limited per admin (one run at a time)

## Copy structure ("Modules et cours" tab)

**"Copier depuis une autre faculté…"** (A2), a dialog:

1. Choose the source faculty and its levels (only levels open in both faculties are selectable; the others are listed with "Ouvre d'abord cette année").
2. Preview per level, computed on the server: "Cardiologie (12 cours) – nouveau", "Pneumologie – existe déjà, 3 cours ajoutés", "Néphrologie – rien à ajouter". Names are compared with `nameKey` (accent- and case-insensitive).
3. Confirm.

- Then one transaction per level: new modules added after the existing ones in the source order, missing courses added to existing modules, one audit row per faculty year (`faculty_year` UPDATE `{ copiedFrom, modules, courses }`).
- Running the copy twice adds nothing the second time.
- The planning is a pure function (`src/lib/admin/copy-structure.ts`), tested.

## Server

- `src/server/admin/faculties.ts` (extended from 4.1): `listFacultiesAdmin`, `createFaculty`, `updateFaculty` (slug / code lock rules), `setFacultyActive`, `deleteFaculty` (A3), `setFacultyEmblem` / `removeFacultyEmblem`, `getFacultyInterests`, `exportFacultyInterests`, `notifyFacultyInterests`, `planCopyStructure`, `copyStructure`.
- `src/lib/r2.ts`: a public-bucket client next to the private one (`putPublicObject`, `deletePublicObject`).
- Pure helpers in `src/lib/admin/faculties.ts`: `suggestSlug`, `suggestCode`, `maskEmail`, emblem file checks.
- Zod in `src/lib/validations/admin/faculties.ts`.
- Actions in `src/actions/admin/faculties.ts` (`faculties.manage`): `updateTag(FACULTIES_CACHE_TAG)` for every faculty change, plus `structureTag(facultyId)` for copies, then `refresh()`.
- Audit entity type `faculty` (create, update, hide, delete, emblem, interests notified).

## Tests

- Vitest:
  - slug suggestion and validation (accents, reserved words, dashes)
  - code suggestion with collisions
  - `maskEmail`
  - copy-structure planning (new / exists / added courses / nothing to add)
- `npm run admin-faculties:check` (from 4.1) extended:
  - create, edit, hide, refused delete, delete of an empty faculty
  - slug locked once the faculty has content; code locked once an approval code uses it
  - emblem upload: a PDF and a file > 300 KB refused, replace deletes the old object, remove deletes it
  - copy a structure, then copy it again and confirm nothing is duplicated
  - "Prévenir" emails only people not yet notified, and a second run sends nothing
- Browser: create "Test" faculty → set color and emblem → open 3A → copy Alger's 3A structure → make active → picker shows it; "Prévenir" in dev prints the emails; 375px.

## Out of scope

Sub admin assignment, `/redaction/[faculty]` and faculty transfer (part 5). Admin parts 5–14.
