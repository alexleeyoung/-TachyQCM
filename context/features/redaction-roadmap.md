# Sub admin workspace (`/redaction`) – Roadmap and shared rules

> **Changed since:** drafts, the review queue and the requests described here are gone. Sub admins create exams and publish directly: @context/features/direct-publish-spec.md.

The admin panel is finished (parts 1–14, @context/features/admin-roadmap.md). Sub admins can log in and see `/redaction` (faculty cards) and `/redaction/[faculty]` (a home with counts), but **they can't type a single question yet**: every item of their sidebar is "Bientôt". This roadmap opens the question tools to them, in small parts, one spec each.

Most of the work is already done: the editor, cases, ordering, question bank, review and reports inbox were built **role-aware** (ownership checked in the services, `canEditQuestion`, `ownerId`, `assertStaffFaculty`). What is missing is routes under `/redaction/[faculty]/…`, links that point to the workspace instead of `/admin`, the sub admin's own view of their work, and two ownership holes (part 1).

## Order and why

| # | Part | Needs | Why here |
| - | ---- | ----- | -------- |
| 1 | `redaction-1-spec.md` Typing questions: exams, editor, cases, ownership fixes | – | The content team can't start before this; closes the case / ordering holes |
| 2 | `redaction-2-spec.md` "Mes questions", sent-back drafts, "Prête à relire" | 1 | Their own list and the review loop with the admin |
| 3 | `redaction-3-spec.md` Reports on their own questions | 1 | Fix what students flag on their work |
| 4 | `redaction-4-spec.md` Bulk import for sub admins | 1, 2 | Fast entry once the editor rules hold for them |
| 5 | `redaction-5-spec.md` Team follow-up on the admin side (assignments, progress, requests) | 1, 2 | Coordinates several sub admins in one faculty |

Part 1 is the only one needed to start typing content. Parts 2 and 3 are small and close the loop with the admin. Parts 4 and 5 are optional: build them when the team grows.

## What a sub admin can and can't do (overview → Roles & Permissions)

| Action | Sub admin |
| ------ | --------- |
| Work in a faculty | Only their assigned faculties (`StaffFaculty`), checked on every page (`requireFacultyAccess`) and every action (`facultyAction` → `assertStaffFaculty`) |
| See exams, modules, courses | ✅ read-only (they type into exams the admin created) |
| Create exams, modules, courses | ❌ (admin only; part 5 adds "Demander un examen / un cours") |
| Create questions and clinical cases | ✅ always `DRAFT` |
| Edit / delete / move a question | Their own only (`createdById`) |
| Edit / delete a clinical case | Their own only (part 1 adds `clinical_cases.created_by_id`) |
| Publish, send back, unpublish | ❌ (`question.publish`, admin only) |
| Handle reports | On their own questions only (`reports.handleOwn` + `ownerId`) |
| Import a file | ❌ until part 4 (`question.import`) |
| See other people's questions | Read-only in an exam's outline (to avoid typing the same question twice), never edit |

## Shared rules (all parts)

- **Routes**: `src/app/(editor)/redaction/[faculty]/…` under the existing layout (`requireFacultyAccess("editor.access", slug)`, faculty color, `instant = false`). Links go through `editorFacultyPath(slug, "/…")`, never hard-coded; the Vitest link scan gets `/redaction/questions`-style patterns.
- **One component, two areas**: pages under `/admin/[faculty]` and `/redaction/[faculty]` mount the same components. A component never builds an admin link itself: it receives its links (like `EditorPaths` today) or reads them from a small `WorkPaths` context (`area: "admin" | "editor"`, `slug`) added in part 1. A sub admin must never be sent to an `/admin/…` URL (the proxy would bounce them to `/redaction`, losing their place).
- **Permissions stay in services**: a page only hides what the role can't use (`can(role, …)`, `canEditQuestion`); the service refuses anyway. Every new service takes the actor and the faculty, like the admin ones.
- **Admins can open `/redaction` too** (A10): the same tools filtered to their own questions. The admin panel keeps showing everyone's questions.
- **Caches**: sub admins only create and edit drafts, so their actions call `refresh()`, never `contentChanged()` (no student-visible change). An admin editing a published question from `/redaction` follows the admin rule (`contentChanged(facultyId)`).
- **Audit**: unchanged; every write already goes through `writeAudit` with `facultyId`.
- **Design**: the workspace keeps its **teal** accent (`data-view="editor"`), the admin kit, French "tu", desktop-first and usable at 375px.
- **Checks**: one `script/check-redaction-<n>.ts` per part (dev branch only, cleans up), with a temporary sub admin assigned to one faculty: every refusal tested (other faculty, other author, publish), not only the happy path.
