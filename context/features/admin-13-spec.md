# Admin Panel – Part 13: Audit log

Needs Part 2 (`writeAudit`); most useful after Parts 3–12, which all write audit rows. Rules: @context/features/admin-roadmap.md.

Answers "who changed this, when, and what was it before?". Sidebar item "Journal d'audit". Read-only.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- The log stays **global** (`/admin/audit`, "Toutes les facultés" section) with a **Faculté** filter.
- `audit_logs` has no faculty today, and finding it from the entity is a different join per entity type (and impossible once the entity is deleted). Decision A6 (recommended): one migration adds a nullable `faculty_id` (no foreign key, so the row outlives a deleted faculty) with an index `(faculty_id, created_at)`. `writeAudit(tx, entry)` gets an optional `facultyId`; `facultyAction` handlers pass the faculty they already resolved. Global rows (levels, users, receipts across faculties) keep `null` and show under "Toutes les facultés". Old rows are backfilled best-effort in the migration SQL for the types where the join exists (faculty, faculty_year, module, course, exam, question); the rest stay `null`. **Better: add the column at the start of admin part 5** (roadmap note), so every row written by parts 5–12 already carries its faculty and only the rows from before need the backfill.
- New entity types to summarize, written by faculty spaces 4.1–5: `faculty` ("a créé la faculté Oran", "a masqué Constantine", "a prévenu 34 personnes"), `faculty_year` ("a ouvert 3A à Constantine", "prix de lancement 3A · Oran : 2 000 DA jusqu'au 31/01"), `study_year` (levels), structure copies ("a copié 3 modules d'Alger vers Oran"), staff assignments and transfers.
- `EntityHistory` cards (A3) also go on the faculty page (`/admin/faculties/[id]`) and on the faculty year sheet.
- Each faculty home (`/admin/[faculty]`) can show "Dernières modifications" from the same service filtered on its `faculty_id`.

## 1. Log `/admin/audit`

- `DataTable`, newest first, **cursor pagination** (the table only grows): time, actor (avatar + name, "Système" for cron), action badge (Création / Modification / Suppression / Publication), entity type (question, examen, cours, code, utilisateur, abonnement, reçu…), a human summary ("a publié 12 questions de Cardiologie 2024 P2", "a changé le prix de 3ème année : 4 000 → 4 500 DA").
- Filters: faculty (A6), actor, action, entity type, date range, and **entity id** (from links elsewhere).
- Day separators ("Aujourd'hui", "Hier", "Mardi 1 décembre").

## 2. Entry detail

A sheet with the before / after **diff**: changed fields only by default ("Afficher tout" for the full objects), values side by side, removed in red, added in green; long texts (statements) with a word-level diff. Link to the entity ("Ouvrir la question") when it still exists.

## 3. "Historique" on entities

A small reusable `EntityHistory` card (last 10 changes + "Tout voir" → the log filtered on that entity) added to the question editor, exam page, user page and code batch page.

## Architecture

- Services: `src/server/admin/audit.ts` (`listAuditLogs(cursor, filters)`, `getAuditEntry`, `getEntityHistory(type, id)`), using the existing `audit_logs (entity_type, entity_id)` and `(actor_id, created_at)` indexes; a `created_at` index for the unfiltered list if needed (check with `EXPLAIN`).
- Pure: `summarizeAudit(entry)` (French sentence per entity type and action) and `diffObjects(before, after)` in `src/lib/admin/audit.ts`, with tests; word diff with the `diff` package (decision A4) or a small LCS.
- No personal data beyond what is already stored; deleted users show as "Utilisateur supprimé".

## Acceptance checks

- [ ] Every action of Parts 2–12 appears with a readable summary.
- [ ] The diff shows exactly the changed fields.
- [ ] Paging stays fast with 100 000 rows (script inserts rows in a rolled-back transaction and times the query).
- [ ] Lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| A1 | Log with filters and summaries (§1) | medium | **yes** |
| A2 | Diff sheet (§2) | small | **yes** |
| A3 | `EntityHistory` cards on entities (§3) | small | yes |
| A4 | Word-level diff for long texts (`diff` package) | small | yes |
| A5 | CSV export of a filtered log | small | optional |
| A6 | `audit_logs.faculty_id` (migration + `writeAudit` option + best-effort backfill) for the faculty filter | small | **yes** (without it the faculty filter can't be built) |
| A7 | "Dernières modifications" card on each faculty home, and per sub admin "ce que j'ai fait cette semaine" in their workspace | small | optional |
