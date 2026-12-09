# Sub admin workspace – Part 2: "Mes questions", sent-back drafts and "Prête à relire"

Needs: part 1, admin part 7. Rules: @context/features/redaction-roadmap.md.

Part 1 lets a sub admin type questions exam by exam. This part gives them **one list of everything they typed** in the faculty, and closes the review loop with the admin: they see which drafts were sent back and why, fix them, and (optionally) tell the admin when a draft is finished.

## 1. "Mes questions" `/redaction/[faculty]/questions`

The admin question bank (`QuestionBankTable`, `BankToolbar`, `BulkBar`, `TrashTable`) mounted with the author **forced to the current user** (service argument, never a URL filter the user could remove):

| Tab | Content |
| --- | ------- |
| **Toutes** | Their live questions of the faculty: statement, type, course › module, exam, status (Publiée / Brouillon / Renvoyée with the comment as tooltip), warnings, updated |
| **Renvoyées (n)** | Their drafts sent back by an admin, oldest first, the admin's comment in full under each row and "Corriger" → editor |
| **Corbeille** | Their own soft-deleted questions, "Restaurer" (same rules as admin part 7: appended to the exam, as a draft) |

- Filters: level, module, course, exam, exam kind, type, status, content flags, dates (as in part 7, without "Auteur"). Saved views: "Sans explication", "Brouillons de plus de 7 jours".
- Bulk (their own questions only, the service already checks `canEditQuestion`): **Changer de cours**, **Supprimer**. No Publier / Repasser en brouillon (admin only).
- Row → the workspace editor (`/redaction/[faculty]/questions/[id]`), back to the list after saving (`EditorPaths.back`).
- Sidebar "Mes questions" `ready: true`; the home "Brouillons" card links here.

## 2. Sent-back drafts

Today (admin part 7) a draft sent back keeps `reviewNote` until its author saves it again; nothing tells the author.

- **Home card** "Renvoyées (n)" in "Mes questions", red when n > 0, → the tab.
- **Editor banner** on a sent-back question: "Renvoyée par Sara K. il y a 2 j : « La réponse C est aussi juste selon le cours de 2023. »" with the date; saving clears it (existing rule) and the toast says "Corrigée · elle retourne dans la file de relecture".
- **Sidebar badge** on "Mes questions": number of sent-back drafts (added to `getStaffCounts` for sub admins, next to their reports).
- **Email** (optional, S4): one email per sending back, "Ta question a été renvoyée" with the comment and a link, rate-limited (5 per author per day, then one daily summary).

## 3. "Prête à relire" (optional, S3: the L6 idea of admin-1)

Today every draft that wasn't sent back sits in the admin's review queue, even a half-typed one. Option S3 lets the author say when it's finished:

- Migration: `questions.ready_for_review_at` (nullable timestamp). Not an enum value: `DRAFT` / `PUBLISHED` stay as they are, so no student query changes.
- Editor footer for a draft: **Enregistrer** (stays a working draft) and **Enregistrer et envoyer en relecture** (sets the date). "Mes questions" bulk: "Envoyer en relecture".
- Admin review queue (`isAwaitingReview`) shows only drafts with `ready_for_review_at`; drafts created by an **admin** count as ready (admins don't need the step). Sending back clears the date; editing a ready draft keeps it ready.
- Faculty home "brouillons à relire" counts only ready drafts; the admin question bank gets a status "En relecture".
- Without S3, nothing changes: every draft is in the queue, as today.

## Architecture

- Page `src/app/(editor)/redaction/[faculty]/questions/page.tsx` with `?tab=all|sentBack|trash` (`UrlTabs`).
- `src/server/admin/question-bank.ts`: `listBank(actor, facultyId, state, { authorId })` and `listTrash(..., { authorId })` (author forced when the actor is a sub admin, whatever the URL says); a `sentBack` count.
- Banner data from the latest `question` audit row with `after.reviewNote` (who and when), or a new `reviewedBy` read (already on the row: `reviewedById`, `reviewedAt`).
- S3: migration `…_ready_for_review`, `isAwaitingReview` rule updated in `src/lib/admin/question-bank.ts` with tests, actions `markReadyAction` (`question.editOwn`, own drafts only).
- `script/check-redaction-2.ts`: two sub admins and an admin in one faculty: each sees only their own list, URL `author=` ignored, bulk delete of another's question refused, send back → visible in "Renvoyées" with the comment → save clears it; with S3, a non-ready draft is absent from the admin queue.

## Acceptance checks

- [ ] A sub admin's list never shows another author's question, whatever the URL.
- [ ] A sent-back draft shows the admin's comment on the home, in the list and in the editor; fixing it puts it back in the review queue.
- [ ] Restoring from the trash works on their own questions only.
- [ ] 375px usable; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| S1 | "Mes questions" with Toutes / Corbeille, author forced, bulk change course / delete (§1) | small | **yes** |
| S2 | Sent-back loop: tab, home card, editor banner, sidebar badge (§2) | small | **yes** |
| S3 | "Prête à relire": drafts reach the admin queue only when the author says so (§3, migration) | medium | **yes** if several sub admins type at once; else later |
| S4 | Email to the author when a question is sent back | small | optional |
| S5 | Personal numbers on the home: questions typed this week / month, published share | small | optional |
