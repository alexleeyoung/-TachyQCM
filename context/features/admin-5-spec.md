# Admin Panel – Part 5: Question editor (standalone questions)

Needs Part 4 (exam page). Rules: @context/features/admin-roadmap.md.

The most used screen of the panel: the content team types hundreds of questions. It must be **fast with the keyboard**, show exactly what students will see, and make wrong data impossible. This part covers standalone QCM / QCS / QROC; clinical cases and images come in Part 6.

The editor is built once in `src/components/questions/editor/` and is **role-aware** (admin: everything; sub admin: own questions, no publish), so the sub admin workspace reuses it later.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Editor layout

Routes: `/admin/exams/[id]/questions/new` and `/admin/questions/[id]` (edit).

```
┌─────────────────────────────────────────────┬──────────────────────────────┐
│ Cardiologie 2024 · P2 › Question 7          │ Aperçu étudiant              │
│                                             │ QCM · Externat Alger 2024 P2 │
│ Type  [ QCM | QCS | QROC ]                  │                              │
│ Cours [ Insuffisance cardiaque       ▾ ]    │ Concernant l'insuffisance    │
│                                             │ cardiaque gauche :           │
│ Énoncé                                      │ ☐ A. …                       │
│ ┌─────────────────────────────────────────┐ │ ☐ B. …                       │
│ │ Concernant l'insuffisance cardiaque…    │ │                              │
│ └─────────────────────────────────────────┘ │ Correction                   │
│ Propositions                    ✓ = juste   │ ✓ A  ✓ C                     │
│ A [ La dyspnée est le signe…        ] [✓]   │ Explication…                 │
│ B [ …                               ] [ ]   │                              │
│ C …  D …  E …          + Ajouter (max E)    │                              │
│ Explication (facultatif)                    │                              │
│ ┌─────────────────────────────────────────┐ │                              │
├─────────────────────────────────────────────┴──────────────────────────────┤
│ ⚠ 2 questions similaires   Brouillon ▾   [Enregistrer]  [Enregistrer et suivante ⏎]│
└────────────────────────────────────────────────────────────────────────────┘
```

- Left: the form. Right (from 1280px): **live student preview** using the player's own `QuestionCard` / option components, with the correction below. Below 1280px the preview is a tab ("Modifier / Aperçu").
- Sticky footer: duplicate warning, status (Brouillon / Publié for admins), **Enregistrer** and **Enregistrer et suivante**.

## 2. Fields and rules

| Field | Rule |
| ----- | ---- |
| Type | QCM (≥ 1 correct), QCS (exactly 1 correct), QROC (no options, model answer required) |
| Cours | Combobox (`command`) of the **exam's module** only, searchable, most used first; "+ Nouveau cours" creates one inline (Part 3 service) |
| Énoncé | Required, 10–4000 chars; line breaks kept |
| Propositions | 2 to 5, labels A–E in order, no empty one in the middle, no two identical (accent/case-insensitive) |
| Réponse modèle | QROC only, required |
| Explication | Optional; a warning badge "Sans explication" shows on the exam outline |
| Position | Appended at the end of the exam (reordering in Part 6) |

- One Zod schema shared by form and action (`src/lib/validations/admin/question.ts`), with French messages next to each field.
- Switching type keeps compatible data (QCM → QCS with 2 correct → asks which one to keep).
- **Text formatting**: plain text with line breaks, plus `**gras**` and `_italique_` rendered by a tiny safe renderer (no HTML). Decision Q4.

## 3. Fast entry

- **Enregistrer et suivante** (Ctrl + Enter): saves, then opens an empty form keeping **type and course**, focus on the statement.
- Keyboard: `Alt + A…E` toggles correct option, `Alt + ↓` adds an option, `Tab` order statement → options → explanation.
- **Paste options**: pasting a block "A. … B. … C. …" or one per line into option A splits it into A–E automatically (exams are often copied from PDFs).
- Autosave of the open form to `localStorage` (per exam), restored after a crash or a closed tab, with "Brouillon local restauré · Ignorer".
- Counter in the header: "Question 7 · 18 dans l'examen".

## 4. Editing a published question

- Warning in the footer: "Publiée · 312 réponses d'étudiants".
- Changing the **correct options** of an answered question asks for confirmation: past answers keep their grade (no regrade), new answers use the new correction. Decision Q3.
- The audit row stores the full before / after (statement, options, correction, explanation).
- Optimistic lock: saving a question changed by someone else since it was opened is refused with a "Recharger" button.

## 5. Duplicates

While typing the statement (debounced 600 ms, ≥ 30 chars), a server query with `pg_trgm` `similarity(statement, $1) > 0.5` on the same module returns up to 3 similar questions. The footer shows "⚠ 2 questions similaires"; a popover lists them with the exam and a link. It never blocks saving.

## 6. Delete

⋮ → Supprimer: soft delete (`deletedAt`), confirmation says how many sessions contain it ("Elle reste visible dans 14 sessions déjà créées"). Restore comes with the trash in Part 7.

## Architecture

- Services: `src/server/admin/questions.ts` (`getQuestionForEdit`, `createQuestion`, `updateQuestion`, `softDeleteQuestion`, `findSimilarQuestions`), ownership check `role === "ADMIN" || createdById === userId` and course ↔ exam module check inside the service.
- Pure: `src/lib/admin/question-form.ts` (`splitPastedOptions`, `normalizeOptions`, `convertType`, `validateCorrectSet`), `src/lib/text/format.ts` (safe `**`/`_` renderer used by the editor preview **and the player**), with Vitest tests.
- UI: `src/components/questions/editor/` (`QuestionEditor`, `OptionsField`, `CoursePicker`, `StudentPreview`, `SimilarQuestions`, `EditorFooter`).
- Cache: create / edit / publish / delete of a **published** question → `updateTag(STRUCTURE_CACHE_TAG)` (catalog counts).
- Audit: `CREATE` / `UPDATE` / `DELETE` / `PUBLISH question`, options included in before / after.
- Exam page: "+ Question" becomes active; outline rows open the editor.

## Acceptance checks

- [ ] Invalid sets are impossible (QCS with 2 correct, empty option B with C filled, QROC without answer).
- [ ] A question's course always belongs to its exam's module (service refuses otherwise).
- [ ] "Enregistrer et suivante" keeps type and course; 10 questions can be typed without the mouse.
- [ ] The preview matches the player.
- [ ] Students never receive `isCorrect` / `explanation` before answering (unchanged player `select`s).
- [ ] Lint, tests, build pass; `script/check-admin-questions.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| Q1 | Editor with rules and student preview (§1, §2) | large | **yes** |
| Q2 | Fast entry: save and next, shortcuts, paste options, local autosave (§3) | medium | **yes** |
| Q3 | Editing published questions: no regrade of past answers (§4) | small | **yes** (no regrade) |
| Q4 | `**gras**` / `_italique_` formatting (§2) | small | yes |
| Q5 | Duplicate warning with `pg_trgm` (§5) | small | **yes** |
| Q6 | Soft delete (§6) | small | **yes** |
| Q7 | Regrade past answers when the correction changes (stats recomputed) | large | no (later if needed) |
