# Faculty Spaces Part 5: Sub admins per faculty and doc updates

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs parts 1–4.

## Overview

Sub admins work only on the faculties assigned to them (F4). Their workspace `/redaction` opens on their faculty cards, like `/admin`. The admin can also move a student's subscription to another faculty (I5). This part also brings the project docs and the admin specs 5–14 in line with faculties, so the admin panel can continue right after.

## Owner decisions (approved 2026-12-04)

E1–E4 below are approved **as recommended**. Not started yet: the owner starts this part later.

After this part comes admin part 5 (question editor, `admin-5-spec.md`), with the recommended items **Q1–Q6 and Q10**:

| # | Item |
|---|---|
| Q1 | Editor with rules and student preview |
| Q2 | Fast entry: save and next, shortcuts, paste options, local autosave |
| Q3 | Editing published questions without regrading past answers |
| Q4 | `**gras**` / `_italique_` formatting |
| Q5 | Duplicate warning with `pg_trgm` |
| Q6 | Soft delete |
| Q10 | `audit_logs.faculty_id` + `writeAudit({ facultyId })` (migration) |

Not chosen for now: Q7 (regrade), Q8 (typing progress), Q9 (exam scan beside the form).

## Decisions

| # | Question | Approved (recommended) |
|---|---|---|
| E1 | Where assignments are managed | On the faculty page in the admin ("Équipe" section): add a sub admin by email, remove one. Admin part 11 (Utilisateurs) will later show the same assignments on the user's page. |
| E2 | A sub admin with one faculty | Goes straight to `/redaction/<slug>`, with no cards page. |
| E3 | A sub admin with no faculty | `/redaction` shows "Aucune faculté ne t'a été attribuée. Contacte un administrateur." No content access. |
| E4 | Removing an assignment | Takes effect on the next request. Their questions stay theirs (`createdById`), and an admin can still edit them. |

## Assignments

- In the faculty page (part 4), the **Équipe** section:
  - lists the sub admins assigned to this faculty, with their drafts and published counts
  - "Ajouter" takes an email; it must be an existing `SUB_ADMIN`, else the error is "Cet utilisateur n'est pas sous-admin"
  - "Retirer" asks for confirmation
- Audit `faculty` UPDATE `{ staffAdded | staffRemoved }`.
- `src/server/admin/faculties.ts`: `assignStaff`, `unassignStaff`.

## Permissions

- `src/server/auth.ts`:
  - `getStaffFacultyIds(user)`: all faculties for admins, `StaffFaculty` rows for sub admins (React `cache` per request)
  - `requireFacultyAccess(permission, facultySlug)`: checks the role permission **and** the faculty; a refused user goes to `/redaction` (sub admin) or `/admin`
- Every admin and editor service that takes a `facultyId` checks it against `getStaffFacultyIds` in the service, never only in the route (admin roadmap rule).
- `getAccessibleFacultyYearIds` (part 1) already gives sub admins their faculties' years for student previews; make sure it reads the same assignments.
- Staff badge counts (`getStaffCounts`): sub admin open reports only on their own questions **in their faculties**.

## Workspace (`/redaction`)

```
src/app/(editor)/redaction/page.tsx               → assigned faculty cards (E2, E3)
src/app/(editor)/redaction/[faculty]/layout.tsx   → requireFacultyAccess("editor.access", slug)
src/app/(editor)/redaction/[faculty]/page.tsx     → today's workspace home, scoped to the faculty
```

- Cards show the sub admin's own drafts, published questions and open reports per faculty.
- The workspace sidebar shows the faculty name and "Changer" when they have several.
- `ViewSwitcher` / `lastPathFor`: "Questions" opens the last `/redaction/<slug>` page.

## Faculty transfer (I5)

A student changed university: the admin moves their subscription to the same level in another faculty, and the days left are kept.

- **Entry point:** "Transférer un abonnement" in the global block of `/admin` opens a dialog. Admin part 11 (Utilisateurs) will later reuse it on the user's page.
  1. Search the student by email.
  2. Pick one of their subscriptions in a faculty, active or starting later (a renewal), e.g. "3A · Alger, expire le 12/09/2027".
  3. Pick the target faculty. The same level must be open there, else: "La 3ème année n'est pas ouverte à Oran".
  4. Confirm: "Le compte gardera 283 jours en 3A · Oran. L'accès à 3A · Alger s'arrête maintenant."
- **Service** `transferSubscription(adminId, subscriptionId, targetFacultyId, expected)` in `src/server/admin/subscriptions.ts`, in one transaction with the advisory lock of `grantYear`:
  - the old period ends now (`expiresAt = now`, or for a period that hasn't started yet, it is moved instead of ended)
  - the new period on the target faculty year has source `ADMIN_GRANT` and `grantedById` = the admin; it starts now (or at the target year's current expiry when it is still active, like a renewal) and keeps the same number of days left
  - nothing is deleted: the history stays readable, and the code, payment or receipt stays attached to the old row
  - audit `subscription` UPDATE with before / after (`{ transferredTo }`)
- The student's sessions in the old faculty become locked like any expired year, with stats and answers kept. An email tells them: "Ton abonnement 3A a été transféré vers Oran".
- **Permission:** `subscriptions.transfer` (admin only).
- **Tests:**
  - Vitest on the day computation: an active period, a period that hasn't started, a target year already active
  - `admin-faculties:check`: a transfer, a refused transfer to a level that isn't open, and the source CHECK constraint holds

## Docs to update (done in this part)

1. **`context/medecine-overview.md`:**
   - Problem / Solution and Features A: per-faculty spaces, offers per faculty year
   - Roles table: sub admin "assigned faculties only"
   - ER diagrams and the Prisma schema copy (Faculty, FacultyYear, StaffFaculty, Exam.kind, no Source / SessionSource)
   - Business Rules 1, 2, 4
   - UI layouts: the logo with the faculty, the faculty picker
   - Project structure: `[faculty]` routes
2. ✅ **Done 2026-12-04** – **`context/features/admin-roadmap.md`:** the shared rules get "every content page is under `/admin/[faculty]`, and services take a `facultyId`", plus the cache tag rule `structureTag(facultyId)`.
3. ✅ **Done 2026-12-04** (each spec now has a "Faculty scope" section, plus the public R2 bucket reuse in admin-6 and `audit_logs.faculty_id` in admin-5 / 13) – **Admin specs 5–14**, one short "Faculty scope" section each:

| Spec | Change |
|---|---|
| admin-5, 6 (question editor, cases, images) | Under `/admin/[faculty]/…`; course and exam pickers list this faculty only; sub admins only in their faculties. |
| admin-7 (question bank, review, trash) | Per faculty; filters by level and module of the faculty; "Source" filter → "Type". |
| admin-8 (bulk import) | The import targets an exam of the faculty; the CSV has no source column (the type comes from the exam). |
| admin-9 (approval codes) | Codes are generated for a **faculty year** in the `TQ-ALG-XXXX-XXXX` format (I4, `formatCode`); batch labels include the faculty; the CSV export shows "3A · Oran". |
| admin-10 (payments history) | Global with a faculty filter and column. |
| admin-11 (users) | Subscriptions show the faculty; grants pick a faculty year; "Transférer" on each subscription opens the I5 dialog; sub admins show and edit their assigned faculties (E1). |
| admin-12 (reports inbox) | Per faculty; the global count is on the `/admin` cards. |
| admin-13 (audit log) | Global with a faculty filter (from the entity's faculty). |
| admin-14 (dashboard numbers) | A global total plus a per-faculty breakdown; revenue per faculty. |

4. **Memory:** the multi-wilaya note becomes "faculty spaces built" (done by Claude at the end).

## Tests

- Vitest: `getStaffFacultyIds` shaping, `requireFacultyAccess` decisions (admin, assigned sub admin, unassigned sub admin, student).
- `npm run admin-faculties:check` extended:
  - assign and unassign
  - an unassigned sub admin is refused by an exam / module action of that faculty
  - a sub admin's badge count only covers their faculties
- Browser: the Oran sub admin from the demo seed opens `/redaction` and lands on `/redaction/oran` (E2). Opening `/redaction/alger` sends them back. `/admin` stays refused.

## Out of scope

The sub admin question editor screens themselves (they come with admin parts 5–7, role-aware).
