# Admin Panel – Part 2: Admin kit, study years and sources

Needs Part 1. Read @context/features/admin-roadmap.md first (shared design and server rules).

This part builds the **shared admin kit** on the two simplest tables, so every later part only adds its own screens. It also makes the "Structure" sidebar item real.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Admin kit (the core of Part 2)

Everything listed under "Admin kit" and "Shared server rules" in the roadmap:

- UI: `AdminPage`, `DataTable` (+ card list below 768px), `TableToolbar`, `Pagination`, `FormSheet`, `ConfirmDialog`, `StatusBadge`, `CopyButton`, `RelativeTime`, `BlockedDelete` in `src/components/admin/kit/`.
- shadcn: add `table`, `tabs`, `command`.
- Server: `adminAction(permission, schema, handler)` in `src/actions/admin/action.ts`; `writeAudit(tx, entry)` in `src/server/audit.ts`. `approvePaymentProof` / `rejectPaymentProof` switch to `writeAudit` (same rows as today).
- Pure: URL state helpers for tables (`tableStateFromParams` / `tableStateToSearch`: `q`, `sort`, `page`, `size`, filters) in `src/lib/admin/table-url.ts`, reusing `first` / `list` / `oneOf` from `src/lib/sessions/url.ts`.

## 2. Structure page `/admin/structure`

One page with tabs: **Années** · **Modules et cours** (Part 3) · **Sources**. The tab is in the URL (`?tab=sources`).

### Années (study years)

```
┌──────────────────────────────────────────────────────────────────┐
│ Ordre  Année        Slug        Prix / an   Abonnés  Statut     ⋮ │
│  ↑↓    1ère année   1a          4 500 DA       12    ● Active   ⋮ │
│  ↑↓    Résidanat    residanat   9 000 DA       31    ● Active   ⋮ │
│                                                ★ débloque tout    │
└──────────────────────────────────────────────────────────────────┘
```

- Columns: order, name, slug, price per year (DA, formatted like `formatPrice`), active subscribers now, modules count, status (Active / Masquée), a "Débloque toutes les années" tag on Résidanat.
- **Edit** in a `FormSheet`: name, price (DA, integer ≥ 0), active switch. Slug and `unlocksAllYears` are read-only (the app logic depends on them).
- **Reorder** with ↑ / ↓ buttons (keyboard friendly), saved at once (optimistic).
- **No create, no delete**: the 7 years are fixed by the seed and the business. Adding a year is a seed / migration change, said in a note on the tab.
- Price change: a warning in the sheet: "Le nouveau prix s'applique aux prochains achats. Les abonnements en cours et les reçus déjà envoyés gardent leur prix."
- **Masquer une année** (`isActive = false`): no longer offered on `/subscription`; students who already have it keep access until expiry. Confirmation says how many active subscribers it has.

### Sources

- Columns: name, kind (Externat / Internat / Résidanat badge), exams count, order.
- Create / edit in a `FormSheet`: name (unique, trimmed), kind (radio), order.
- Delete only when no exam uses it; otherwise `BlockedDelete` ("Utilisée par 6 examens") with a link to `/admin/exams?source=…` (works once Part 4 lands).
- Reorder with ↑ / ↓.
- Every change calls `updateTag(STRUCTURE_CACHE_TAG)` (sources show in the exam catalog).

## Architecture

- Routes: `src/app/(admin)/admin/structure/page.tsx` (+ tab components); sidebar "Structure" → `ready: true`.
- Services: `src/server/admin/structure.ts` (`listStudyYearsAdmin`, `updateStudyYear`, `moveStudyYear`, `listSourcesAdmin`, `createSource`, `updateSource`, `deleteSource`, `moveSource`).
- Actions: `src/actions/admin/structure.ts`; Zod in `src/lib/validations/admin/structure.ts`.
- Audit: `UPDATE study_year`, `CREATE/UPDATE/DELETE source`.
- Reorder: pure `moveItem(list, id, direction)` → new `sortOrder` values for the two swapped rows only.

## Acceptance checks

- [ ] Price, name and active changes are saved, audited, and visible on `/subscription` at once.
- [ ] A hidden year disappears from the offers; its subscribers keep access.
- [ ] A source used by exams can't be deleted; the message gives the count.
- [ ] Tables become cards at 375px; sheets become bottom drawers.
- [ ] `npm run lint`, `npm test`, `npm run build` pass; `script/check-admin-structure.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| S1 | Admin kit + `adminAction` + `writeAudit` (§1) | medium | **yes** (every part needs it) |
| S2 | Study years: edit name / price / active, reorder (§2) | small | **yes** |
| S3 | Sources: CRUD + reorder (§2) | small | **yes** |
| S4 | Price history (each change kept, shown in the sheet) | small | optional (the audit log already keeps it) |
| S5 | Reorder by drag and drop (`@dnd-kit`) in addition to ↑ / ↓ | small | optional (new dependency) |
