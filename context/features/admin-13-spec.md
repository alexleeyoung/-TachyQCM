# Admin Panel – Part 13: Audit log

Needs Part 2 (`writeAudit`); most useful after Parts 3–12, which all write audit rows. Rules: @context/features/admin-roadmap.md.

Answers "who changed this, when, and what was it before?". Sidebar item "Journal d'audit". Read-only.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Log `/admin/audit`

- `DataTable`, newest first, **cursor pagination** (the table only grows): time, actor (avatar + name, "Système" for cron), action badge (Création / Modification / Suppression / Publication), entity type (question, examen, cours, code, utilisateur, abonnement, reçu…), a human summary ("a publié 12 questions de Cardiologie 2024 P2", "a changé le prix de 3ème année : 4 000 → 4 500 DA").
- Filters: actor, action, entity type, date range, and **entity id** (from links elsewhere).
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
