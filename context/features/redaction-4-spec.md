# Sub admin workspace – Part 4: Bulk import for sub admins (optional)

Needs: parts 1–2, admin part 8. Rules: @context/features/redaction-roadmap.md.

Admin part 8 lets an admin import a whole exam from a spreadsheet (I5 "import for sub admins" was not built). Many sub admins prepare exams in Excel or Word first; this part opens the **same import wizard** to them, with sub admin rules.

## 1. What changes for a sub admin

| | Admin (today) | Sub admin (this part) |
| - | ------------- | --------------------- |
| Where | `/admin/[faculty]/import` | `/redaction/[faculty]/import` (sidebar "Import") |
| Exam | Any exam, or "Nouvel examen" | Existing exams only (no exam creation) |
| Unknown course | "Créer le cours" | Row error "Cours inconnu dans ce module" + "Demande-le à un admin" (part 5 request if built) |
| Status | Draft or "Publier directement" | **Always drafts** (the option is hidden and refused by the service) |
| Exam already has questions | Appended after the last block | Same; others' questions untouched |
| Undo | Within 24 h, no student answer | Same, **own imports only** |
| History | Every import of the faculty | Their own imports |
| Export (.xlsx / .csv) of an exam | Yes | Yes, read-only (useful as a template with the real courses) |
| Limits | 500 rows, 2 MB | Same, plus 10 imports per sub admin per day (rate limit) |

Created questions and cases have the sub admin as author (`createdById`, and `clinical_cases.created_by_id` from part 1), so parts 1–3 rules apply to them.

## 2. Permission

- New permission `question.importOwn` (`ADMIN`, `SUB_ADMIN`); `question.import` stays admin only and keeps "publish" and exam creation.
- `commitImport` takes the actor: a sub admin's import forces `publish = false`; `undoImport` checks the import's author.

## Architecture

- Page `src/app/(editor)/redaction/[faculty]/import/page.tsx` mounting the admin wizard (`src/components/admin/import/*`) with an `allowPublish` / `allowNewExam` / `allowNewCourse` set from the role and workspace links.
- `src/server/admin/import.ts`: role rules in `commitImport`, `undoImport`, `listImports({ authorId })`.
- Rate limit bucket `import` in `rate-limit.ts`.
- `script/check-redaction-4.ts`: a sub admin imports the fixture into an Oran exam (all drafts, owned, cases owned), publish flag refused, undo of an admin's import refused, own undo works, Alger exam refused, history limited to their imports.

## Acceptance checks

- [ ] A sub admin imports a whole exam as drafts in their faculty, and an admin publishes it from the review queue.
- [ ] Nothing a sub admin imports is visible to students before an admin publishes it.
- [ ] Lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| I1 | Import wizard for sub admins, drafts only, own history and undo (§1, §2) | small | **yes** if the team prepares exams in spreadsheets |
| I2 | Exam export for sub admins (template with the real courses) | small | yes (with I1) |
| I3 | Word (.docx) import (I4 of admin part 8, for everyone) | large | later |
