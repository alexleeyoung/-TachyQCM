# Sub admin workspace – Part 1: Typing questions (exams, editor, cases, ownership fixes)

Needs: admin parts 4–6. Rules: @context/features/redaction-roadmap.md.

Today a sub admin opens `/redaction/oran` and sees three counts, a "Continuer la saisie" card and a disabled "Nouvelle question". This part lets them **find an exam and type its questions and clinical cases**, with the same editor as the admin, limited to their own work. It also closes two holes found while writing this roadmap.

## 0. Ownership fixes (must ship with this part, before the screens)

The case and ordering actions (`src/actions/admin/cases.ts`) only require `question.create`, which sub admins have, and cases have no author:

| Hole | Today | Fix |
| ---- | ----- | --- |
| Edit / delete a clinical case | Any sub admin of the faculty can edit or delete **any** case (`assertMayEdit` only checks `question.create`) | Migration: `clinical_cases.created_by_id` (nullable FK to `users`, `SetNull`, indexed), set on create (cases and imports). `canEditCase(actor, createdById)`: admins any; sub admins only their own. Existing cases: backfill from the case's `CREATE clinical_case` audit row, else leave `NULL` (= admin only) |
| Move blocks (`moveBlockAction`, `moveInCaseAction`) | A sub admin can reorder **other people's** questions and cases in the exam | Sub admins may only move **their own** standalone questions and **their own** cases (and questions inside their own case); a block owned by someone else is refused "Tu ne peux déplacer que tes questions." `moveQuestionToCase` already checks the question; it also checks the target case |
| Image upload | `uploadContentImageAction` lets a sub admin upload into any faculty they type in: fine (faculty checked). Nothing to change | – |

`script/check-redaction-1.ts` tests each refusal with a temporary sub admin.

## 1. Routes

| Route | Page |
| ----- | ---- |
| `/redaction/[faculty]/exams` | Exam picker (§2) |
| `/redaction/[faculty]/exams/[id]` | Exam page in workspace mode (§3) |
| `/redaction/[faculty]/exams/[id]/questions/new` | New standalone question (Part 5 editor) |
| `/redaction/[faculty]/exams/[id]/cases/new` | New clinical case |
| `/redaction/[faculty]/questions/[id]` | Edit a question (own: editable; someone else's: read-only preview) |
| `/redaction/[faculty]/cases/[id]` | Edit a case (same rule) |
| `/redaction/[faculty]/cases/[id]/questions/new` | New question inside a case |

Each page mounts the admin component with **workspace links** (`EditorPaths` / `ExamOutline` paths built with `editorFacultyPath`). A new `WorkPathsProvider` (`area`, `slug`) lets shared client components (`ExamOutline`, `CoursePicker`, breadcrumb) build links without importing `adminFacultyPath`. Admin pages pass `area: "admin"`, so nothing changes there.

Sidebar (`editorNav`): **Accueil**, **Examens** (new, `ready: true`), **Mes questions** (part 2, still "Bientôt"), **Signalements** (part 3, still "Bientôt"). "Nouvelle question" leaves the sidebar: a question always starts from an exam, so it becomes the home shortcut "Nouvelle question" → the exam picker.

## 2. Exam picker `/redaction/[faculty]/exams`

```
┌──────────────────────────────────────────────────────────────────────┐
│ Examens · Oran                                                       │
│ 24 examens · tu as saisi 63 questions                                │
├──────────────────────────────────────────────────────────────────────┤
│ 🔍 Rechercher…   [Niveau ▾] [Module ▾] [Type ▾] [Contenu ▾]  Trier ▾ │
├──────────────────────────────────────────────────────────────────────┤
│ Examen                    Type       Qst   Mes qst  Brouil.  Statut   │
│ Cardiologie 2024 · P2     Externat    18      12       3    ● Publié  │
│ Pneumologie 2023 · P1     Externat     0       0       0    ○ Vide    │
└──────────────────────────────────────────────────────────────────────┘
```

- The admin `ExamTable` + `TableToolbar` in read-only mode: no "Nouvel examen", no ⋮ edit / delete / publish. Same filters and URL state (`EXAM_TABLE`), one extra column **Mes qst** (this sub admin's live questions in the exam) and a filter "Mes examens" (exams where they typed at least one question).
- Row → the exam page in the workspace. "Vue Couverture" stays available (read-only grid: an empty cell shows "Aucun examen · demande-le à un admin", no "+").
- Empty faculty: "Aucun examen dans cette faculté. Un admin doit d'abord créer les examens."
- Service: `listExamsAdmin` (and the per-request row loader behind it) gains an optional `authorId` that adds the "Mes qst" count in the same query.

## 3. Exam page in workspace mode

The admin exam page (`ExamOutline`, `CourseCoverageCard`) with:

- **"+ Question"** and **"+ Cas"** active (they create drafts owned by the sub admin).
- Every question and case of the exam listed, **others' items read-only** (W2): no ↑ / ↓ / ⋮ on them, a small author chip ("Amine B.") instead, and their row opens a read-only preview (the editor's `StudentPreview`, no form) so the sub admin can check what is already typed and avoid duplicates.
- Their own items: ↑ / ↓ / "Déplacer en position…" / "Mettre dans un cas…" / delete, within the rules of §0.
- No "Publier les brouillons", no "Modifier l'examen", no "Supprimer", no export / import (admin ⋮ menu hidden). "Aperçu étudiant" stays (published questions only, as students see them).
- Header line: "Tu as saisi 12 questions sur 18 · 3 brouillons".

## 4. Editor in the workspace

The Part 5 / Part 6 editors, unchanged except where the role differs (most is already role-aware):

- Status switch hidden; the footer says "Brouillon · un admin le publiera" (sub admins always save drafts; the service already forces it).
- Course picker: the existing list only; no "+ Nouveau cours" (already admin only); when nothing matches: "Cours manquant ? Demande-le à un admin." (part 5 turns it into a request).
- On someone else's question or case: read-only (preview + "Créée par …"), no save / delete.
- On their own **published** question (published by an admin): editable (Part 5 rule `question.editOwn`), with the existing warning when the correction changes on an answered question; saving keeps it published. Decision W3 below.
- "Enregistrer et suivante", local drafts, Ctrl + Enter, paste of options, images, similar-question warning: unchanged.
- After saving, every link stays in `/redaction/[faculty]/…`.

## 5. Home

- "Brouillons" card → `/redaction/[faculty]/exams?mine=1` until part 2 adds "Mes questions".
- "Continuer la saisie" active: opens the last exam they typed in (already computed by `getEditorHomeData`), with "+ Question" one click away.
- Shortcut "Nouvelle question" → the exam picker. "Bientôt" stays on "Signalements" until part 3.
- Fix: the "Continuer" line still reads `sourceName` (faculty spaces removed sources): use `examLabel` ("Cardiologie 2024 · P2 · Externat").

## Architecture

- Migration `…_case_author` (`clinical_cases.created_by_id` + index + backfill from audit rows), written by hand, `migrate deploy` on the dev branch.
- `canEditCase` in `src/lib/permissions.ts`; checks in `src/server/admin/cases.ts` and `src/server/admin/ordering.ts` (block owner = the standalone question's or the case's author).
- `WorkPathsProvider` / `useWorkPaths` in `src/components/work/`; `editorExamPaths(slug, examId)` next to the admin one.
- Pages in `src/app/(editor)/redaction/[faculty]/…`; services reused with the actor (`listExamsAdmin`, `getExamOutline`, the question and case editors), no new service file except the `authorId` count.
- Tests: `canEditCase`, block ownership rules, workspace paths, link scan for `/redaction`. `script/check-redaction-1.ts`: a temporary sub admin in Oran creates a question and a case in an Oran exam (drafts, owned), is refused on an Alger exam, on another author's case (edit, delete, move), on publishing, and on reordering someone else's block; admin rows unchanged; cleanup.

## Acceptance checks

- [ ] A sub admin assigned to Oran types a full exam (standalone questions + one clinical case with an image) from `/redaction/oran` without ever landing on an `/admin` URL.
- [ ] Everything they create is a draft owned by them; nothing changes for students until an admin publishes.
- [ ] They can't edit, delete or move another person's question or case (UI hides it, the service refuses it).
- [ ] Another faculty's exam id in the URL → 404 / refused, also by action.
- [ ] Desktop and 375px usable; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| W1 | Ownership fixes: case author column + checks, block moves own only (§0) | small | **yes (required)** |
| W2 | Exam picker + exam page in workspace mode, others' items read-only with author chip (§2, §3) | medium | **yes** |
| W3 | Sub admins may edit their own questions **after** publication (today's rule) — or lock published questions to admins only | – | keep editing (already the rule), with the correction warning |
| W4 | Editor and case editor under `/redaction` with workspace links (§4) | small | **yes** |
| W5 | Home: real links, "Continuer la saisie", label fix (§5) | small | **yes** |
| W6 | Read-only preview of others' questions (instead of hiding them entirely) | small | **yes** (avoids duplicates) |
| W7 | Staff "Modifier" button in the student player (own questions for sub admins; L3 of admin-1) | small | optional |
