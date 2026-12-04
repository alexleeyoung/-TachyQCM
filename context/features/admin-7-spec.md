# Admin Panel – Part 7: Question bank, review and trash

Needs Part 6. Rules: @context/features/admin-roadmap.md.

With thousands of questions, the admin needs to **find** any question, **review** what the content team wrote before students see it, and **undo** deletions. This part makes the sidebar item "Questions" real.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- The bank, the review queue and the trash are **per faculty**: `/admin/[faculty]/questions` (sidebar "Questions" in the faculty's Contenu section). The sub admin workspace later shows the same list at `/redaction/[faculty]/questions`, filtered to their own questions.
- Filters use this faculty only: **Niveau** (its open faculty years), module, course, exam, **Type d'examen** (Externat / Résidanat) instead of a source.
- `listQuestionsAdmin(facultyId, state)`: one SQL joined through exam → module → faculty year, with `faculty_id = $1` first.
- Bulk actions check that every id belongs to the faculty (one `count` against the ids, refused as a whole otherwise).
- **Bulk publish sets `Exam.publishedAt`** (when null) for every exam touched, in the same transaction (roadmap rule).
- The faculty home card "brouillons à relire" (`/admin/[faculty]`) links to `?tab=review`; the `/admin` faculty cards already show drafts per faculty.
- Caches: `contentChanged(facultyId)` after publish / unpublish / delete / restore.

## 1. Question bank `/admin/[faculty]/questions`

Tabs: **Toutes** · **À relire** (count) · **Corbeille**.

- `DataTable` columns: statement (2 lines), type badge, course › module, exam, status, author, updated, warnings icons (no explanation, image, open reports, similar question).
- Search: full text on statement and options (accent-insensitive, `pg_trgm` index already exists), plus "#id" to jump to one question.
- Filters: niveau, module, course, exam, type d'examen, question type (QCM / QCS / QROC / dans un cas), status, author, **Sans explication**, **Avec image**, **Signalée**, created / updated date range.
- Row click opens the editor (Part 5). Bulk actions with checkboxes: **Publier**, **Repasser en brouillon**, **Changer de cours** (same module only), **Supprimer**.
- Saved views: common filter sets as one-click chips ("Sans explication", "Brouillons de plus de 7 jours", "Signalées").

## 2. Review queue "À relire"

Drafts written by sub admins (and by admins who chose "Brouillon"), oldest first.

```
┌───────────────────────────────┬───────────────────────────────────────┐
│ À relire (23)                 │ QCM · Cardiologie 2024 P2 · Q7         │
│ ● Q7  Cardio 2024 P2  Yasmine │ Par Yasmine · il y a 2 h               │
│ ○ Q8  Cardio 2024 P2  Yasmine │ [student preview with correction]     │
│ ○ Q2  Pneumo 2023 P1  Karim   │                                       │
│                               │ Commentaire (si renvoi)               │
│                               │ [                                   ] │
│                               │ [ Renvoyer ]  [ Modifier ]  [ Publier ⏎]│
└───────────────────────────────┴───────────────────────────────────────┘
```

- Master / detail: list on the left, the question as a student sees it **with its correction** on the right (below 1024px: list, then detail page).
- **Publier** (Enter) → next question automatically. **Renvoyer** with a required comment → the question goes back to its author with the comment (the sub admin workspace shows it later). **Modifier** opens the editor and comes back to the queue.
- Keyboard: `J` / `K` next / previous, `Enter` publish, `R` send back.
- Progress line: "12 relues aujourd'hui · 23 restantes".

Schema (decision R1, recommended): keep `DRAFT` / `PUBLISHED` and add on `Question`: `reviewNote` (text, nullable), `reviewedById`, `reviewedAt`; a sent-back question is a draft with a `reviewNote`. One migration. The alternative is a new `IN_REVIEW` status where sub admins submit explicitly (decision R2, sub admin specs).

## 3. Trash "Corbeille"

- Soft-deleted questions, newest first, with who deleted them (audit) and when.
- **Restaurer** (back to its exam at the end, as a draft if its case or course no longer exists) and, for admins, nothing permanent: questions in sessions are never hard-deleted.

## 4. Duplicates view

Filter "Doublons possibles": pairs of questions in the same module with `similarity > 0.6`, side by side, with actions "Garder les deux" (stored so the pair doesn't come back) and "Supprimer celle-ci". Decision R4 (needs a small `question_duplicate_dismissals` table).

## Architecture

- Services: `src/server/admin/question-bank.ts` (`listQuestionsAdmin` with one SQL for filters + count, `bulkPublish`, `bulkUnpublish`, `bulkChangeCourse`, `bulkDelete`, `restoreQuestion`, `getReviewQueue`, `sendBack`, `listDuplicatePairs`).
- Bulk actions run in one transaction, one audit row per question, capped at 200 per action.
- Pure: filter URL state, saved view definitions in `src/lib/admin/question-bank.ts`, with tests.
- Cache: publish / unpublish / delete / restore → `contentChanged(facultyId)`.
- Sidebar: "Questions" (faculty section) → `ready: true`; faculty home card "brouillons à relire" links to `?tab=review`.

## Acceptance checks

- [ ] Any question is found in under 3 interactions by text, exam or course.
- [ ] Review: publish / send back work from the keyboard; a sent-back question carries its comment.
- [ ] Bulk change of course refuses courses of another module.
- [ ] Ids from another faculty are refused; Oran's bank never lists Alger's questions.
- [ ] Restored questions reappear in their exam; students never see deleted ones.
- [ ] Lint, tests, build pass; `script/check-admin-question-bank.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| R1 | Bank with search, filters, bulk actions (§1) + `reviewNote` fields | large | **yes** |
| R2 | `IN_REVIEW` status (sub admin "submit") instead of drafts only | medium | decide with sub admin specs |
| R3 | Review queue with keyboard flow (§2) | medium | **yes** |
| R4 | Trash and restore (§3) | small | **yes** |
| R5 | Duplicates view (§4) | medium | optional |
| R6 | Saved views chips (§1) | small | yes |
| R7 | **Review across faculties**: on `/admin`, one "À relire" total per faculty card already exists; add a link "Tout relire" that walks the queues faculty by faculty, for an admin who reviews everything at night | small | optional |
