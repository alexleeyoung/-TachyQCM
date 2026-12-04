# Admin Panel – Roadmap and shared rules

The admin panel is built in small parts, one spec each, in this order. Each part is usable on its own when it lands (its sidebar item switches from "Bientôt" to `ready: true` in `src/lib/work-navigation.ts`).

The sub admin workspace (`/redaction`) gets its own specs later. It reuses the components built here (question editor, question list, reports), so every part below builds them **role-aware from the start** (permission checks in services, never in routes) without building the sub admin screens.

## Order and why

| # | Part | Phase | Needs | Why here |
| - | ---- | ----- | ----- | -------- |
| 1 | `admin-1-spec.md` View switcher, admin shell, workspace shell | – | – | Done (frame for everything) |
| 2 | `admin-2-spec.md` Admin kit + study years and sources | A. Structure | 1 | Smallest CRUD: builds the shared table / form / audit kit on easy data |
| 3 | `admin-3-spec.md` Modules and courses | A. Structure | 2 | Exams and questions hang on them |
| 4 | `admin-4-spec.md` Exams | A. Structure | 3 | The container every question is typed into |
| 5 | `admin-5-spec.md` Question editor: standalone questions | B. Content | 4 | The core tool of the content team |
| 6 | `admin-6-spec.md` Clinical cases, images and exam ordering | B. Content | 5 | Completes the editor for real exams |
| 7 | `admin-7-spec.md` Question bank, review and trash | B. Content | 6 | Find, review, publish, restore at scale |
| 8 | `admin-8-spec.md` Bulk import (CSV / Excel) | B. Content | 6 | Fast entry once the editor rules exist |
| 9 | `admin-9-spec.md` Approval codes | C. Sales | 2 | First sales tool (codes are sold offline) |
| 10 | `admin-10-spec.md` Payments: history and search | C. Sales | 2 | Grows the existing receipt queue |
| 11 | `admin-11-spec.md` Users | C. Sales | 9, 10 | Support: subscriptions, grants, devices, roles |
| 12 | `admin-12-spec.md` Reports inbox | D. Quality | 5 | Fix wrong questions students flag |
| 13 | `admin-13-spec.md` Audit log | D. Quality | 2 | Every part above writes audit rows; this reads them |
| 14 | `admin-14-spec.md` Admin dashboard numbers | D. Quality | 9–12 | Needs the data the other parts create |

Phases A and B can't be reordered (each needs the previous). Phase C can start any time after part 2 if selling becomes urgent.

**Exam `publishedAt` rule (faculty spaces part 4.1):** `Exam.publishedAt` is set, in the same transaction, the first time any question of the exam is published, and never changed after (`tx.exam.updateMany({ where: { id, publishedAt: null } })`). It drives the student "Nouveau" badge, the `new=1` filter and the "Nouveau à …" banner. `publishExamDrafts` already does it; every other path that publishes a question (parts 5–8: editor "Publier", bank bulk publish, import with "publier directement") must do the same.

## Shared design (all parts)

The admin view reuses the app's tokens with the **indigo** accent (`data-view="admin"`). It is denser than the student app, desktop-first, but every screen still works at 375px.

```
┌──────────────────────────────────────────────────────────────────────┐
│ Contenu › Examens                                      (breadcrumb)  │
│ Examens                                           [ + Nouvel examen ]│
│ 36 examens · 202 questions                                           │
├──────────────────────────────────────────────────────────────────────┤
│ 🔍 Rechercher…   [Année ▾] [Module ▾] [Source ▾] [Statut ▾]   Trier ▾│
│ Filtres actifs: 3A ×  Cardiologie ×                     Tout effacer │
├──────────────────────────────────────────────────────────────────────┤
│ ☐  Examen                    Source          Qst  Brouil.  Statut  ⋮ │
│ ☐  Cardiologie 2024 P2       Externat Alger   18     2     ● Publié ⋮ │
│ …                                                                    │
├──────────────────────────────────────────────────────────────────────┤
│ 1–25 sur 36                                    ‹ 1 2 ›    25 / page  │
└──────────────────────────────────────────────────────────────────────┘
```

### Admin kit (built in part 2, `src/components/admin/kit/`)

| Component | Role |
| --------- | ---- |
| `AdminPage` | Breadcrumb, title, one-line summary, primary action(s) on the right; consistent spacing (`max-w-6xl`, `gap-6`) |
| `DataTable` | shadcn `table`: sticky header, 44px rows, `tabular-nums` numbers, row hover, optional checkbox column + bulk action bar, row `⋮` menu. **Below 768px each row becomes a card** (title, two meta lines, menu). Skeleton rows and an `Empty` state built in |
| `TableToolbar` | Search (150 ms debounce, `/` shortcut, like the exam catalog), filter popovers with counts, sort select, active-filter chips with "Tout effacer" |
| `Pagination` | Server pagination, 25 / 50 / 100 per page, "1–25 sur 36" |
| URL state | Filters, search, sort and page live in the URL (`?q=&year=&page=`), so a refresh or a shared link restores the view (same pattern as `exam-filters.ts`) |
| `FormSheet` | Create / edit forms: right `Sheet` (`sm:max-w-lg`) from 768px, bottom `Drawer` below; sticky footer with Annuler / Enregistrer; leaves with unsaved changes ask first |
| `ConfirmDialog` | `AlertDialog` for destructive actions; for irreversible ones, the admin types the name / email to confirm |
| `StatusBadge` | One color per status everywhere (Publié green, Brouillon orange, Supprimé grey, Ouvert red, Corrigé green, Rejeté grey, Actif green, Expiré grey) |
| `CopyButton`, `RelativeTime` | Copy with toast; "il y a 2 h" with the full date in a tooltip |
| `BlockedDelete` | When a delete is refused (Restrict), explains why with counts and links: "Ce module contient 4 examens et 12 cours" |

New shadcn components when first needed: `table`, `tabs`, `command` (combobox search), `pagination`, `calendar` (date pickers, part 9).

Feedback rules: every mutation shows a toast; buttons show their pending state (`Button loading`); lists update with `useOptimistic` where the change is obvious (toggle, reorder).

### Shared server rules

- Pages: server components, `await requirePermission(...)` first, data inside `<Suspense>` with a skeleton matching the final layout.
- Services: `src/server/admin/<section>.ts` (`server-only`, explicit `select`s, the only place that queries Prisma).
- Actions: `src/actions/admin/<section>.ts`, built with one helper `adminAction(permission, zodSchema, handler)` (part 2) that checks the permission, validates, catches errors and returns `{ success, data?, error? }` with a French message.
- Validation: Zod in `src/lib/validations/admin/<section>.ts`, shared by the form (client) and the action (server).
- Audit: every create / update / delete / publish on years, sources, modules, courses, exams, questions, options, codes, users, roles and subscriptions writes an `AuditLog` row with `before` / `after`, **in the same transaction**, through `writeAudit(tx, { actorId, action, entityType, entityId, before, after })` in `src/server/audit.ts` (part 2; the receipt review code moves to it).
- Caches: any change to years, modules, courses, sources, exams or published questions calls `updateTag(STRUCTURE_CACHE_TAG)` in the action, so students see it at once.
- Concurrency: edit forms send the row's `updatedAt` (or a version) they loaded; the service refuses with "Modifié par quelqu'un d'autre entre-temps" instead of overwriting.
- Deletes: content uses the schema's `Restrict` rules and explains refusals (`BlockedDelete`); questions are only soft-deleted.
- Tests: pure logic in `src/lib/admin/` with Vitest; one `script/check-admin-<section>.ts` per part against the **dev branch only**, cleaning up what it creates. Never any seed or write on production.

### Language and tone

French, short, "tu" like the rest of the app. Buttons are verbs ("Créer l'examen", "Publier", "Générer 200 codes"). Confirmations say what will happen ("12 questions seront publiées et visibles par les étudiants de 3A").
