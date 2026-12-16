# Anciennes sessions Part 1: The list (search, modules, mixed sessions, pagination)

Roadmap and shared rules: @context/features/session-history-roadmap.md. No migration.

## 1. Route and navigation

- New page `src/app/[faculty]/(student)/sessions/qcm/page.tsx` (+ `loading.tsx`). Title "Anciennes sessions · Alger · TachyQCM", `noindex` like the other student pages.
- Next picks the static `qcm` segment over the player's dynamic `sessions/[id]`, and ids are cuids, so they don't clash. Check the Next 16 docs (`node_modules/next/dist/docs/`) on two route groups sharing `sessions/`.
- `src/app/[faculty]/(student)/sessions/page.tsx`: redirects to `sessions/qcm`, keeping `?year=`. This fixes the dashboard "Tout voir" and the bottom nav "Sessions", which are 404s today.
- Sidebar (`src/lib/navigation.ts`): "Sessions par questions → Anciennes sessions" becomes a link to `/sessions/qcm` (remove `soon`). "Sessions par examen → Anciennes sessions" stays "Bientôt". The parent "Sessions par questions" also lights up on `/sessions/qcm` and its stats pages (extend `isActivePath` / `isNavItemActive`, the same idea as `alsoActiveOn` in the work nav).
- The player's end screen and the QCM builder's success toast get a small "Voir mes anciennes sessions" link.

## 2. Data (server)

`listQcmSessions(userId, facultyId, state)` in `src/server/session-history.ts`, one `$queryRaw`:

- `study_sessions` of the user, `mode = 'BY_QCM'`, joined to `faculty_years` with `faculty_id = facultyId`.
- **Year (H2):** `faculty_year_id = selectedYear`, **or** the session is locked (its year ∉ accessible ids), so expired years still show.
- CTE `mods`: per session, `array_agg(DISTINCT m.id)` and module names in `sort_order`, from `session_courses → courses → modules` (fallback: modules of the session's questions when it has no `session_courses`).
- Per session: answered count, wrong count, flagged count (`session_questions`), type groups for the colored left border and type icons (reuse `countTypes` / `SessionTypeIcons` from the dashboard).
- Filters, search, sort, `COUNT(*) OVER ()`, `LIMIT 20 OFFSET (page − 1) × 20`. A page past the end is read again as the last page (same as the payments history).
- `getHistoryFacets(userId, facultyId, yearId)`: one grouped query over **all** of the year's sessions. It gives the counts for each module chip, each combination, each status and each mode, computed under the other filters (same faceting rule as the exam catalog).
- Explicit selects only. The payload never carries questions or options.

Indexes: `study_sessions(user_id, updated_at)` already exists. Check `EXPLAIN` on the dev branch with ~300 sessions for one student (temporary data in the check script).

## 3. The card (one per session)

Rows, newest first by default (same look as the dashboard `SessionRow`, wider):

- Left border colored by the dominant question type, with the type icons and "QCM · 14" tooltips.
- **Name** (search matches highlighted), under it the **modules**:
  - one module: "Cardiologie";
  - several modules: a **"Mixte"** badge + "Cardiologie, Pneumologie +2" (full list in a tooltip / tap).
- Badges: mode "Entraînement" / "Examen · 60 min", status ("Pas commencée", "En cours", "Terminée", "Verrouillée" with a lock), "Mélangée" when shuffled.
- Filter summary in small text when set: "2019 → 2024 · QCM, Cas clinique · Externat".
- **Progress**: bar + "34/80". **Score**: "68 %" in the mastery colors, only once answered. For an unfinished exam-mode session: "—" with the tooltip "Score à la fin de l'examen".
- Dates: "Créée le 3 déc. · Dernière activité il y a 2 h".
- **Main button** by status: *Commencer* (0 answered), *Reprendre* (opens the player at `lastPosition`), *Revoir* (finished: the player in review mode), *Renouveler* (locked: goes to the year's subscription card).
- "Statistiques" button (part 3; hidden until part 3 ships), ⋮ menu (part 2).
- The whole card is not a link: only its buttons act (so the ⋮ menu and selection in part 2 don't fight with it).

## 4. Search, filters and sort

All in the URL, read by the server, written with `router.replace` (shallow, inside the shared pending transition so the list dims like on the year switch):

| Param | Control | Rule |
|---|---|---|
| `q` | Search box (250 ms debounce, `/` shortcut, × to clear) | Every word must appear in the session name, its module names or its course names, accent- and case-insensitive (`unaccent(lower(…))`, LIKE wildcards escaped). |
| `modules` | Module chips (modules that have sessions, with counts) | **A session matches when it contains at least one chosen module.** A switch "Contient tous les modules choisis" turns it into AND (`match=all`). |
| `mix` | "Composition" chips: *Un seul module* / *Mixtes* | `mix=single` or `mix=mixed`. |
| `combo` | Shown under "Mixtes" once it is chosen: one chip per **existing combination** ("Cardiologie + Pneumologie · 4", "Cardio + Pneumo + Néphro · 1"), the 8 most frequent then "Plus" | A combination is the session's exact set of module ids, joined by `+` and sorted. Selecting one shows only the sessions with **exactly** those modules. Several combinations = OR. |
| `status` | *Pas commencées · En cours · Terminées · Verrouillées* | OR inside. |
| `sort` | *Plus récentes* (default, `updated_at`), *Plus anciennes*, *Score le plus bas* (answered ≥ 1 first), *Progression* (least done first), *Nom A → Z* | – |
| `page` | Pagination | Reset to 1 when any filter changes. |

- An **active filter chips** line ("× Cardiologie", "× Mixtes", "× Recherche : hépat"), with "Tout effacer", and the result line "42 sessions".
- Owner change: no mode filter (the mode stays as a badge on each card; an old `timing=` link is ignored).
- Owner change: only the search and the sort show at first; a **"Filtres avancés (n)"** link opens and hides the Modules, Composition (+ combinations) and Statut rows, at every width (no bottom sheet). It starts open when one of those filters is active.
- Unknown ids / values in the URL are dropped against the facets (like `examStateFromParams`).

## 5. Pagination

- 20 per page. Desktop: "Précédent · 1 2 3 … 9 · Suivant" (reuse `pageWindow` from `src/lib/admin/table-url.ts`; copy the `Pagination` look of the admin kit without its page-size select). Phones: "Précédent · Page 2 sur 9 · Suivant".
- Changing page scrolls to the top of the list and keeps the filters. Links are real `<a href>` (prefetch, middle-click work).
- Skeleton of the list while the page loads (`aria-busy`, `sr-only` "Chargement des sessions").

## 6. Empty and edge states

- No session at all in this year: "Tu n'as pas encore de session par questions" + "Créer une session" (→ builder with `?year=`).
- Filters match nothing: "Aucune session ne correspond" + up to 2 one-tap fixes ("Retirer « Mixtes »", "Effacer la recherche") + "Tout effacer".
- No accessible year: `NoActiveYearCard` above, locked sessions still listed below it.
- A session whose courses were merged or moved by an admin still shows with its current module names.

## 7. Architecture and tests

- Pure `src/lib/sessions/history.ts`: `historyStateFromParams` / `historyStateToSearch`, `sessionStatus`, `sessionScore`, `moduleSummary` ("Cardiologie, Pneumologie +2"), `comboKey` / `comboLabel`, `filterSummary`, `historyRelaxSuggestions`, `HISTORY_PAGE_SIZE`.
- Types `src/types/session-history.ts` (`HistorySession`, `HistoryFacets`, `HistoryState`).
- UI `src/components/sessions/history/`: `SessionHistoryPage`, `HistoryToolbar`, `HistoryFilterRows`, `HistoryFilterSheet`, `ComboChips`, `HistoryCard`, `HistoryPagination`, `HistoryEmpty`, `HistorySkeleton`. Reuse `FacetChip`, `Highlight`, `use-debounced-value`.
- Vitest `tests/sessions/history.test.ts`: URL round trip and bad values dropped, status rules (completed, all answered, locked wins), score hidden for an unfinished exam session, module summary, combination key (order-independent), relax suggestions.
- `npm run session-history:check` (dev branch, temporary student with ~60 sessions in Alger 3A, some in Oran, one in an expired year; cleaned up): page sizes and totals, page past the end, owner only, Oran sessions absent from Alger, locked session listed, search accent-insensitive on name / module / course, "at least one" vs "all" modules, `mixed` and exact combination, facet counts equal to direct counts, sort orders.
- Browser: one path at 375px (filter sheet, combination chip, page 2) and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| L1 | Page, cards, statuses, main button, sidebar link, `/sessions` redirect (§1, §3) | small | yes |
| L2 | Server pagination 20 per page (§5) | small | yes |
| L3 | Search + module chips (at least one / all) (§4) | small | yes |
| L4 | "Mixtes" filter with its combination chips (§4) | small | yes |
| L5 | Status, mode filters and sort (§4) | small | yes |
| L6 | "Voir mes anciennes sessions" links from the player end screen and the builder | tiny | yes |
| L7 | A "Toutes les années" toggle (every year of the faculty at once) | small | no (the year card already switches) |
| L8 | Date range filter ("Créées entre …") | small | later |
