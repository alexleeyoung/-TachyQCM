# Direct publish: no more drafts, no more requests

## Overview

Make typing exams faster. Today a question can be a draft ("Brouillon"), wait in a review queue, be sent back, then be published by an admin, and a sub admin has to ask an admin to create a missing exam.

After this feature:

1. **A saved question is published.** There is no draft, no review queue and no "Renvoyée", for admins and sub admins alike.
2. **A sub admin creates exams directly** in their assigned faculties, and their questions and imports are live at once. No "demande", no waiting for an admin.

This replaces the draft / review rules of `admin-7-spec.md`, `redaction-2-spec.md`, `redaction-4-spec.md` and the requests (T3) of `redaction-5-spec.md`.

## Decisions (recommended choice first)

| # | Question | Recommended |
|---|----------|-------------|
| D1 | What happens to the drafts that exist today? | **Publish them.** Except the sent-back ones ("Renvoyées"), which an admin marked as wrong: they go to the Corbeille. Fix them before the deploy if you want to keep them. |
| D2 | Can a sub admin create a missing **course** too? | **Yes**, in an existing module. Otherwise they would still have to ask an admin in the middle of typing. Renaming, merging and deleting courses, and everything about modules, stay admin only. |
| D3 | Which exams can a sub admin edit or delete? | **Only the exams they created**; admins all of them. Deleting still works only on an empty exam (existing rule). |
| D4 | Can a sub admin tick "Échantillon gratuit"? | **No.** It gives an exam away for free, so it stays admin only. |
| D5 | Can a sub admin edit other people's questions? | **No**, unchanged: their own only. |
| D6 | How do we hide a wrong published question? | **Supprimer**, then **Restaurer** from the Corbeille. This replaces "Repasser en brouillon". |
| D7 | Delete the files that become useless (list in "Files to delete")? | **Yes.** Starting this spec with D7 unchanged is the permission to delete them. |

Optional, not built unless asked:

- **O1**: on the admin faculty home, replace the "brouillons à relire" card with "n questions ajoutées cette semaine", linking to the question bank. An easy way to check the team's work after it is published.

## What changes for students

With drafts gone, students see work in progress:

- An exam appears in the catalog as soon as its **first** question is saved, and grows as questions are added. An exam without questions stays invisible (existing rule).
- A session keeps the questions it was created with, so one started on a half-typed exam stays incomplete.
- A clinical case being typed can be served with only its first questions.
- A mistake is live until someone fixes it. Safety nets that stay: form validation, the look-alike warning, the correction-change warning, student reports, the Suspectes tab, the audit log.

**Tip for the team:** prepare the whole exam in Excel and use Import. All its questions go live at the same moment.

## Permissions (`src/lib/permissions.ts`)

| Permission | Change |
|------------|--------|
| `question.publish` | Removed |
| `exam.manage` (new) | Admins and sub admins: create an exam; edit / delete through `canEditExam` |
| `course.create` (new) | Admins and sub admins (D2) |
| `structure.manage` | Admin only, unchanged (years, modules, other course actions, assignments, `/admin` pages) |
| `question.import`, `question.importOwn` | Kept. Both now publish; the first still means "every import, no daily limit, undo anyone's" |

- New `canEditExam(user, createdById)`: same rule as `canEditCase`. An exam with no known author is admin only.
- The faculty check stays in `facultyAction`: a sub admin is refused outside their assigned faculties.

## Step 1: behavior and data

### Migration `<date>_direct_publish`

```sql
-- D1: sent-back drafts to the trash, every other draft published
UPDATE questions SET deleted_at = now() AT TIME ZONE 'UTC'
WHERE status = 'DRAFT' AND review_note IS NOT NULL AND deleted_at IS NULL;

UPDATE questions SET status = 'PUBLISHED' WHERE status = 'DRAFT';

UPDATE exams e SET published_at = now() AT TIME ZONE 'UTC'
WHERE e.published_at IS NULL
  AND EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id AND q.deleted_at IS NULL);

ALTER TABLE questions ALTER COLUMN status SET DEFAULT 'PUBLISHED';

-- D3: who created the exam
ALTER TABLE exams ADD COLUMN created_by_id TEXT; -- + FK to users ON DELETE SET NULL, + index
-- backfill from the earliest "CREATE exam" audit row whose actor still exists
-- (same method as 20261209100000_case_author)
```

Columns and tables are **not** dropped yet: the migration runs during the Vercel build, while the old code is still serving the site. Step 2 drops them.

Before running it on production, count the drafts and sent-back drafts (read only) and show the numbers to the owner: they go live with the deploy.

### Questions

- `createQuestion` and `updateQuestion` (`src/server/admin/questions.ts`): always `PUBLISHED`. Remove `sendToReview`, `readyForReviewAt`, `reviewNote`, `wasSentBack`, `publishAudit` and `readyAudit`. Every create calls `markExamPublished`.
- Every successful save, delete or restore calls `contentChanged(facultyId)`.
- Zod (`validations/admin/question.ts`): no `status`, no `sendToReview`.
- Editor footer: the Brouillon / Publié select and "Enregistrer et envoyer en relecture" disappear.
  - New question: **"Publier"** and **"Publier et suivante"**.
  - Existing question: **"Enregistrer"** and **"Enregistrer et suivante"**.
  - `Ctrl + S` and `Ctrl + Enter` unchanged. "Publiée · n réponses d'étudiants" stays.
- The browser autosave stays, because it saves typing after a closed tab, but is renamed **"Saisie non enregistrée restaurée · Ignorer"**. An autosave written before this change (with a `status` field) must still load.
- Remove the sent-back banner and `MixedCaseWarning`.

### Question bank and "Mes questions"

- Admin tabs: **Toutes · Corbeille**. Workspace tabs: **Toutes · Corbeille**. An old `?tab=review` or `?tab=sentBack` link opens Toutes.
- Remove the Statut filter and column, the "Brouillons de plus de 7 jours" view, and the bulk actions Publier, Repasser en brouillon and Envoyer en relecture. Changer de cours and Supprimer stay.
- **Restaurer** always brings the question back published. When its clinical case was deleted meanwhile, restore **the case with it**, at the end of the exam (the case is only soft-deleted while deleted questions point to it). Today the question returns alone as a draft, which would now show students a case question without its case. A sub admin can do this only if the case is theirs too; otherwise: "Son cas clinique a été supprimé : demande à un admin de la restaurer."

### Exams in the workspace (`/redaction/[faculty]/exams`)

- "Demander un examen" becomes **"Nouvel examen"**. It opens the existing `ExamFormSheet` (year, module, type, exam year, period, live "Cet examen existe déjà" check), then lands on `/redaction/<slug>/exams/<id>`, ready for "+ Question".
- An empty cell of the coverage grid opens the same form, pre-filled.
- Exam page: "Modifier" and "Supprimer" on the sub admin's own exams.
- The "Échantillon gratuit" switch is hidden for sub admins, and the service ignores the value they send: `false` on create, unchanged on edit (D4).
- `createExam`, `updateExam` and `deleteExam` take the actor (id + role). Create sets `createdById`; edit and delete check `canEditExam`: "Tu ne peux modifier que les examens que tu as créés."
- `createExamAction`, `updateExamAction`, `deleteExamAction` and `findExamAction` use `exam.manage`.
- `ExamFormSheet` and the delete dialog build their links with `useWorkPaths`, so they never send a sub admin to `/admin`.
- Remove "Publier les n brouillons" (`publishExamDrafts`). Exam content filter: **Vide / Avec questions**.

### Courses (D2)

- The course picker shows **"+ Nouveau cours « … »"** to sub admins too, and so does the import's unknown-course row ("Créer le cours"). `createCoursesAction` uses `course.create`.
- The accent- and case-insensitive duplicate check stays.

### Import

- One final button for everyone: **"Publier n questions"**, with the existing confirmation. `commitImport` loses `publish` and `sendToReview`.
- Sub admins get "Nouvel examen" in the wizard's first step.
- Unchanged: 10 saved imports per day for a sub admin, own history only, 24 h undo refused once a student answered.
- Update the "Lisez-moi" sheet of the template, which says questions arrive as drafts.

### Requests removed

- Admin: the "Demandes" tab of `/admin/<slug>/team`, the home card, the "Équipe" badge and its share of the view switcher badge.
- Workspace: "Mes demandes" on the home, the request dialogs.
- Server: the request functions of `src/server/admin/team.ts`, their actions and schemas, and the counts in `src/server/staff.ts`.

### Numbers and homes

- Remove draft and sent-back counts from: `/admin` faculty cards, faculty home, `/redaction` cards and home, exam tables and pages, coverage grid, structure tab, team card and table, content health table, sidebar badges.
- Team table keeps À saisir, this week, this month, published, open reports, last activity. "Taux accepté" goes, since there is no review.
- `RoleDialog` text: "Il pourra créer des examens et publier des questions dans …".

### Kept as it is

- Exam assignments ("À saisir", "Terminé") and the "quelqu'un d'autre saisit cet examen" warning.
- **"Demander à un admin" on a student report**: it asks for advice on a wrong answer, it does not block publishing.
- Old audit rows and their sentences ("a repassé … en brouillon", "a refusé la demande …"). The log is history, so it is the only place where the word "brouillon" can still appear.

## Step 2: clean the database (second deploy)

Once step 1 is live, so that no running code reads these columns:

- Run the step 1 `UPDATE`s again for any draft saved during the deploy.
- Drop `questions.status`, `review_note`, `ready_for_review_at`, `reviewed_by_id`, `reviewed_at`, the `QuestionStatus` enum, and `imports.published`.
- Drop `content_requests` and its two enums.
- Replace the index `(course_id, question_type, status)` with `(course_id, question_type)`.
- Remove the `status = 'PUBLISHED'` filters from the code. `deleted_at IS NULL` must stay everywhere; most student queries share the `PUBLISHED` constant in `src/server/session-questions.ts`, the others are found with a search.

This step changes nothing on screen. It must be its own commit and deploy, never merged together with step 1.

## Files to delete (D7)

- `src/components/admin/questions/ReviewQueue.tsx`
- `src/components/admin/questions/SentBackList.tsx`
- `src/components/admin/cases/MixedCaseWarning.tsx`
- `src/components/admin/team/RequestsInbox.tsx`
- `src/components/work/requests/MyRequestsList.tsx`
- `src/components/work/requests/RequestDialogs.tsx`
- `script/check-redaction-2.ts` and its `package.json` line (it only tests the draft / review loop; move its "own questions only" checks to `redaction-1:check`)

## Docs and seed

- `context/medecine-overview.md`: roles table (create exams, publish), Features C and E, Business Rules 4 and 7, schema copy.
- `context/features/redaction-roadmap.md`: a line at the top pointing here.
- Demo seed: no more drafts. Dev branch only, never on production.

## Tests

- `tests/admin/question-bank.test.ts`, `team.test.ts`, `redaction.test.ts`, permission and navigation tests: remove the draft / review / request cases, add `canEditExam` and the new permissions.
- New `tests/actions/admin-exams.test.ts`: a sub admin creates an exam, a student is refused, an unassigned faculty is refused, a duplicate returns the existing exam.
- Autosave: an old one with `status` still loads.

## Check scripts (Neon dev branch)

- New `npm run direct-publish:check`, with temporary accounts and cleanup:
  - an Oran sub admin creates an exam, a course and a question; a student of that year gets the question at once; `publishedAt` is set;
  - refused: an exam in Alger, editing or deleting someone else's exam; a "gratuit" value sent by a sub admin is ignored;
  - a sub admin import is live at once, and undo works;
  - deleting hides the question from new sessions, restoring brings it back; a question of a deleted case comes back with its case.
- Update and run: `admin-exams`, `admin-questions`, `admin-question-bank`, `admin-import`, `admin-cases`, `admin-stats`, `admin-modules`, `admin-faculties`, `redaction-1`, `redaction-4`, `redaction-5`, `sessions`, `exam-sessions`.

## Browser check

- Desktop, sub admin: Nouvel examen → "+ Question" → "Publier et suivante" → the exam shows in the student catalog.
- 375px, sub admin: exam list and the new exam form, no overflow.

## Done when

- A sub admin goes from "this exam doesn't exist" to "students can play it" without any admin action.
- Searching `src/` for "brouillon", "relecture" and "Renvoyée" finds only the audit log sentences.
- `npm test`, lint and build pass.

## Out of scope

Deleting or editing other people's questions (D5), sub admins managing modules, years or prices, a "publish later" date, notifying admins of each new question.
