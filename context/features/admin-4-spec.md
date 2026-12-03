# Admin Panel – Part 4: Exams

Needs Part 3. Rules: @context/features/admin-roadmap.md.

An exam (module + source + year + period) is the container every question is typed into. This part gives the list of exams, their creation, and the **exam page** that becomes the content team's workbench in Parts 5 and 6.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Exam list `/admin/exams` (sidebar "Examens")

- `DataTable` columns: exam (module + year + period, e.g. "Cardiologie 2024 · P2"), study year, source (+ kind badge), questions published / drafts, clinical cases, free sample tag, created.
- Toolbar: search (module, source, year), filters **Année d'étude**, **Module**, **Source**, **Année d'examen**, **Période**, **Contenu** (Vide / Avec brouillons / Complet), sort (Plus récents, Module, Année d'examen, Le moins de questions).
- **Coverage view** (toggle "Tableau / Couverture"): for one module, a grid years × periods showing which exams exist and how many questions each has. Empty cells are "+" buttons that create the exam. It shows the team at a glance what is missing.

```
 Cardiologie     P1    P2    P3    Ratt.  Synth.
 2025            18    ·     ·      ·      ·
 2024            20    18    +      12     ·
 2023            +     15    +      +      ·
```

## 2. Create / edit an exam

`FormSheet`: study year → module (only that year's) → source → exam year (number, 1990 … current year + 1) → period → "Échantillon gratuit" switch.

- The unique rule (module, source, year, period) is checked live: "Cet examen existe déjà" with a link to it.
- After creation, the admin lands on the new exam page, ready to add questions.
- Edit can change source, year, period and the free-sample switch. **Module can't change** once the exam has questions (their courses belong to that module).
- Delete only when the exam has no question and no case (soft-deleted questions count: they live in sessions); otherwise `BlockedDelete`.

## 3. Exam page `/admin/exams/[id]`

```
┌──────────────────────────────────────────────────────────────────┐
│ Examens › Cardiologie 2024 · P2                                  │
│ Cardiologie 2024 · P2        ● 16 publiées  ● 2 brouillons   ✎ ⋮ │
│ Externat Alger · 3ème année · Échantillon gratuit: non           │
│ [ Publier les 2 brouillons ]  [ Aperçu étudiant ]                │
├──────────────────────────────────────────────────────────────────┤
│ Contenu                                     [ + Question ] [+ Cas]│
│  1  QCM  Concernant l'insuffisance cardiaque…  IC     ● Publié  ⋮ │
│  2  QCS  Le traitement de première intention…  HTA    ● Brouil. ⋮ │
│  ┌ Cas clinique 1 · Un homme de 54 ans…                       ⋮ ┐ │
│  │ 3  QCM  Quel examen demandez-vous…          IC     ● Publié  ⋮ │ │
│  └──────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

- Header: label, status counts, source / year / free sample, edit, ⋮ (delete, view in the student catalog).
- **Content outline**: questions and clinical cases in exam order, each row with position, type badge (question-type colors), statement start, course, status, warnings (no explanation, open reports). Buttons "+ Question" and "+ Cas" are disabled "Bientôt" until Parts 5 and 6.
- **Publier les brouillons**: publishes every draft of the exam in one action (confirmation with the count) — admins only.
- **Aperçu étudiant**: read-only view of the exam as a student sees it in the player (options without answers), to proofread.
- **Course coverage** side card: which courses of the module the exam covers, with counts (helps tag questions correctly).

## Architecture

- Services: `src/server/admin/exams.ts` (`listExamsAdmin` with server pagination and filters, `getExamCoverage(moduleId)`, `createExam`, `updateExam`, `deleteExam`, `getExamOutline(id)`, `publishExamDrafts(id)`).
- Pure: `examAdminLabel`, coverage grid builder, filter URL state, in `src/lib/admin/exams.ts`; reuse `periodLabel`, `PERIOD_ORDER`.
- UI: `src/components/admin/exams/` (`ExamTable`, `CoverageGrid`, `ExamFormSheet`, `ExamOutline`, `ExamHeader`).
- Cache: create / edit / delete / publish → `updateTag(STRUCTURE_CACHE_TAG)` (the student exam catalog is cached).
- Audit: `exam` create / update / delete; `PUBLISH question` per question (one row each, same transaction).

## Acceptance checks

- [ ] Duplicate exams are refused with a link to the existing one.
- [ ] A new exam with published questions appears in the student catalog at once.
- [ ] The module of an exam with questions can't change; a non-empty exam can't be deleted.
- [ ] "Publier les brouillons" publishes exactly the drafts, audited.
- [ ] Lint, tests, build pass; `script/check-admin-exams.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| X1 | Exam list with filters (§1) | medium | **yes** |
| X2 | Coverage grid years × periods (§1) | small | **yes** |
| X3 | Create / edit / delete (§2) | small | **yes** |
| X4 | Exam page with content outline (§3) | medium | **yes** |
| X5 | Publish all drafts of an exam (§3) | small | yes |
| X6 | Student preview of an exam (§3) | small | yes |
| X7 | `durationMinutes` on `Exam` (real faculty duration, for a future "Examen blanc") | small (migration) | optional, later |
