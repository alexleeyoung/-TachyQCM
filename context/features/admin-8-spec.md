# Admin Panel – Part 8: Bulk import (CSV / Excel)

Needs Part 6 (cases) and the editor rules of Part 5. Rules: @context/features/admin-roadmap.md.

Typing an exam of 60 questions one by one takes hours. Many exams already exist in Word / Excel files from students. This part imports a whole exam from a spreadsheet, **validated row by row before anything is saved**. Sidebar item "Import".

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- The import lives inside the faculty: `/admin/[faculty]/import` (sidebar "Import" in the faculty's Contenu section). Step ① lists and creates exams of **this faculty only** (the Part 4 form, with "Type d'examen").
- The file has no faculty, source or city column: the faculty comes from the URL, the type (Externat / Résidanat) from the exam. Course names are matched in the exam's module, so the same course name in another faculty never matches.
- `previewImport` / `commitImport` / `undoImport` take `facultyId` and check the exam with `assertExamIn`; the `imports` table (I3) gets `exam_id` only (the faculty follows from it), and the history lists this faculty's imports.
- "Importer et publier" (admins) sets `Exam.publishedAt` when null, in the same transaction (roadmap rule), then `contentChanged(facultyId)`.
- The template route `/api/admin/import-template` stays global (the template is the same for every faculty).

## 1. Flow `/admin/[faculty]/import` (3 steps)

```
 ① Examen  ──▶  ② Fichier  ──▶  ③ Vérification  ──▶  Importé ✓
```

1. **Examen**: pick an existing exam or create one inline (Part 4 form). Shows how many questions it already has (import appends).
2. **Fichier**: download the template (`.xlsx` with an example sheet and a "Lisez-moi" sheet, or `.csv`), then drop the filled file. Max 500 rows, 2 MB.
3. **Vérification**: a preview table of every row as it will be saved, errors in red per cell, warnings in orange; summary "58 valides · 2 erreurs · 3 avertissements". Rows with errors can be fixed **in the table** (inline edit) or excluded. Then "Importer 58 questions en brouillon" (or "et publier", admins).

## 2. File format

One row per question; columns (French headers, case-insensitive, order free):

| Column | Content |
| ------ | ------- |
| `type` | QCM / QCS / QROC |
| `cours` | course name of the exam's module (matched accent/case-insensitively; unknown → error with "Créer le cours" button in the preview) |
| `cas` | optional case number (1, 2…): rows with the same number form one clinical case, in order |
| `enonce_cas` | case statement, on the first row of each case |
| `enonce` | statement |
| `A` … `E` | options |
| `reponses` | correct letters, e.g. `AC` (QCM/QCS) |
| `reponse_modele` | QROC only |
| `explication` | optional |

Images are added after import in the editor (the preview lists "Q12 mentionne une image" when the statement contains "ci-dessous", "ECG", "radiographie"…).

## 3. Validation

The **same rules as the editor** (Part 5 Zod schema), plus: duplicate statements inside the file, near-duplicates already in the module (`pg_trgm`, warning), consistent case numbering, max 5 options. Parsing and validation are pure functions run on the server; the client only displays the result.

## 4. Commit

- One transaction: cases, questions, options, positions appended after the exam's last block. Nothing is saved if anything fails.
- One audit row `CREATE import` with the file name, counts and the created ids, plus the usual question rows.
- "Annuler l'import" for 24 h: soft-deletes everything this import created (if not yet answered by a student).
- History table on the page: date, exam, file, rows, author, status.

## Architecture

- Parsing: CSV with `papaparse`, Excel with `exceljs` (decision I2; `xlsx`/SheetJS's npm build is outdated). Both on the server in a Server Action receiving the file (≤ 2 MB).
- Pure: `src/lib/admin/import/` (`mapHeaders`, `parseRows`, `validateRows`, `groupCases`), heavy Vitest coverage with fixture files in `tests/fixtures/import/`.
- Services: `src/server/admin/import.ts` (`previewImport`, `commitImport`, `undoImport`, `listImports`); needs a small `imports` table (id, exam, file name, counts, created ids, author, undone at) — decision I3, or audit-log only.
- Template files generated on the fly (`/api/admin/import-template?format=xlsx`), admin only.

## Acceptance checks

- [ ] The template round-trips: download, fill 5 rows, import → 5 questions identical to the file.
- [ ] A file with errors saves nothing until fixed or excluded.
- [ ] Cases are rebuilt with their order; course names match despite accents / case.
- [ ] Undo removes exactly the imported questions.
- [ ] Lint, tests, build pass; `script/check-admin-import.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| I1 | CSV + Excel import with preview and inline fixes (§1–§4) | large | **yes** |
| I2 | `exceljs` + `papaparse` (new dependencies) | – | **yes** |
| I3 | `imports` table for history and undo (migration) | small | yes |
| I4 | Import from a Word document (`.docx` with "1. … A. … B. …" text) | large | later |
| I5 | Open the import to sub admins (as drafts, in their assigned faculties) | small | decide with sub admin specs |
| I6 | **Export an exam to the template**: download any exam of the faculty as the import file (fix it in Excel and re-import, or hand it to a sub admin of another faculty to adapt) | small | yes (the same mapping run backwards, great for the round-trip test) |
