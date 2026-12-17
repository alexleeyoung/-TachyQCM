# Anciennes sessions par examen Part 1: The list

Roadmap and shared rules: @context/features/exam-session-history-roadmap.md. Built like @context/features/session-history-1-spec.md. No migration.

## 1. Route and navigation

- New page `src/app/[faculty]/(student)/sessions/exam/page.tsx` (+ `loading.tsx`). Title "Anciennes sessions par examen · Alger · TachyQCM", `noindex`.
- Sidebar (`src/lib/navigation.ts`): "Sessions par examen → Anciennes sessions" becomes a link to `/sessions/exam` (remove `soon`); the parent "Sessions par examen" lights up on it and on its stats pages (`activeOn`, like the QCM entry).
- Links: the exam builder header (`BuilderHeader variant="exam"`) and the player end screen of a `BY_EXAM` session get "Voir mes anciennes sessions" → `/sessions/exam` (the QCM link stays for QCM sessions).

## 2. Data (server)

- `loadHistoryRows(userId, facultyId, yearId, …, mode)` in `src/server/session-history.ts`: the `'BY_QCM'` condition becomes the mode parameter.
- For `BY_EXAM`, the per-session part reads the exams instead of the courses: `session_exams → exams → modules`, with the exam ids, labels (module name, year, period, kind) in the student's chosen order (the order of the session's first question of each exam), and the module ids (for the module chips).
- Search: every word in the session name, the module names, the exam year or the period label, accent- and case-insensitive (`unaccent(lower(…))`, same helper as QCM).
- Same as QCM: year rule (selected year + locked sessions), answered / score / type groups for the shown page only, `COUNT(*) OVER ()`, 20 per page, page past the end = last page, facets counted under the other filters.
- `getExamHistory(userId, facultySlug, params)` mirrors `getQcmHistory`.

## 3. The card

Same `HistoryCard` with `mode="exam"`:

- Left border and type icons by dominant type, name with search highlights, status / mode badges, progress, score, dates, the main button (Commencer / Reprendre / Revoir / Renouveler).
- Instead of the modules line: the **exams**.
  - one exam: "Cardiologie 2024 · P2 · Externat";
  - several: a "3 examens" badge + the first label + "+2" (full ordered list in a tooltip / tap).
- Each exam label in the tooltip links to the catalog with that exam ticked (EH5, `studentCatalogHref`).
- No "Mélangée" badge and no filter summary (exam sessions have neither).

## 4. Search, filters and sort

Same toolbar, URL and behavior as QCM (search with `/` and Escape, active chips, "Tout effacer", "Filtres avancés (n)" folded at first):

| Param | Control | Rule |
|---|---|---|
| `q` | Search | §2. |
| `modules` | Module chips (modules of the year's exam sessions, with counts) | At least one chosen module, `match=all` for every one. |
| `mix` | "Composition": *Un seul examen* / *Plusieurs examens* | `mix=single` / `mix=multi`. No combination chips (exam sets are almost never repeated). |
| `status` | *Pas commencées · En cours · Terminées · Verrouillées* | OR inside. |
| `sort` | Same 5 sorts as QCM | – |
| `page` | Pagination | Reset to 1 when a filter changes. |

Unknown values are dropped against the facets, like QCM.

## 5. Empty and edge states

- No exam session in this year: "Tu n'as pas encore de session par examen" + "Choisir des examens" (→ `/sessions/new/exam?year=`).
- Filters match nothing: "Aucune session ne correspond" + up to 2 one-tap fixes + "Tout effacer".
- No accessible year: `NoActiveYearCard` above, locked sessions below (same as QCM).
- A deleted exam can't happen (Restrict), but an exam whose questions were all unpublished still shows with its label.

## 6. Architecture and tests

- Pure helpers in `src/lib/sessions/history.ts`: `historyStateFromParams(params, mode)` (`multi` instead of `mixed`, no `combo` for exams), `examsSummary(labels)` ("Cardiologie 2024 · P2 +2").
- Types: `HistoryRow` gets an optional `exams: { id, label }[]`.
- UI: `SessionHistoryView`, `HistoryCard`, `HistoryFilterRows` take `mode`; new `ExamChips` (the exams line + tooltip).
- Vitest `tests/sessions/history.test.ts`: URL round trip for the exam mode (`mix=multi`, `combo` ignored), `examsSummary`.
- `npm run exam-session-history:check` (temporary student with ~30 exam sessions in Alger 3A, a few QCM ones, one in Oran, one in an expired year; cleaned up): only `BY_EXAM` sessions listed (and QCM ones only on the QCM page), exam order kept, owner only, Oran absent from Alger, locked listed, search on module / year / period without accents, single vs multi, facet counts equal to direct counts, sort orders. `session-history:check` still passes.
- Browser: one path at 375px and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| L1 | Page, cards with exams, main button, sidebar link (§1, §3) | small | yes |
| L2 | Search, module chips, single / multi, statut, sort, pagination (§4) | small | yes |
| L3 | Exam label → catalog link (EH5) | tiny | yes |
| L4 | Period / exam-year filter (roadmap idea J2) | small | later |
