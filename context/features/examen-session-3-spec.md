# Session par examen – Part 3: Search, filters and sort

Needs Part 2. The catalog of one year is small enough (tens to a few hundred exams) to be **filtered entirely on the client**: no server call while filtering, so it is instant even on a slow 3G connection.

## Overview

Above the exam grid, a filter bar:

```
🔍 Rechercher : "oran 2023", "rattrapage"…                    Trier : [Plus récents ▾]
Année    [2025] [2024] [2023] [2022] [2021]  …     (multi)
Période  [P1] [P2] [P3] [P4] [P5] [P6] [Rattrapage] [Synthèse]
Source   [Externat] [Internat] [Résidanat]
Contenu  [Avec cas cliniques] [Avec QROC]
──────────────────────────────────────────────
12 examens sur 36 · [Externat ×] [P2 ×] [2024 ×]   Tout effacer
```

All filters: **nothing selected = no restriction, several = OR inside a filter, AND between filters** (same rule as the QCM builder).

## 1. Search

- One text field, accent- and case-insensitive (`é` = `e`), debounced 150 ms.
- Matches every word against the exam's searchable text: module name, source name, source kind label, exam year, period label, and course names. "oran 2023" → Externat Oran 2023 exams; "bronchiolite" → exams that contain that course.
- The matching words are highlighted on the card.
- Desktop shortcut: `/` focuses the search.

## 2. Filters

| Filter | Options | Notes |
| ------ | ------- | ----- |
| **Année** | the exam years present in the year's catalog, newest first | Chips, multi-select. If there are more than 8, show the 8 newest + "Plus". |
| **Période** | P1 … P6, Rattrapage, Synthèse | Only periods that exist in the catalog are shown. |
| **Source** | Externat, Internat, Résidanat | **Kinds only, never wilayas** (multi-wilaya plan). |
| **Contenu** | "Avec cas cliniques", "Avec QROC" | From `typeCounts`; useful to train for the hard parts. |

- Every chip shows its count under the **other** filters (faceted, like the QCM builder): "P2 · 8". A chip at 0 is dimmed but stays clickable.
- Module chips (Part 2) are part of the same filter state.
- On mobile, the filter rows collapse into a **"Filtres (3)"** button that opens a bottom sheet with the same controls and a "Voir 12 examens" button.

## 3. Sort

`Plus récents` (default) · `Plus anciens` · `Par période` · `Plus de questions` · and, once Part 4 is built, `Jamais faits d'abord` and `Mon score le plus bas`.

When the sort is not by module, the module grouping is replaced by a flat grid (each card then shows its module chip).

## 4. Result line and empty state

- "12 examens sur 36", then the active filters as removable chips, then "Tout effacer".
- No result → "Aucun examen ne correspond" + up to 3 one-tap fixes computed on the client by removing one filter at a time ("Retirer Période → 6 examens"), like the QCM builder's relax suggestions.
- Filtering never removes exams already in "Mes examens": the tray keeps them, and a note says "2 examens choisis sont masqués par les filtres".

## 5. URL state

- Filters, sort, search and the selected exams live in the query string (`?year=…&modules=…&years=…&periods=…&src=…&content=…&sort=…&q=…&exams=id1,id2`), written with `replaceState` (no history entry per tap), so refresh and sharing keep the page as it was.
- Unknown or foreign ids in the URL are ignored (and the server checks them again at creation anyway).
- The sidebar module links can later open `/sessions/new/exam?year=…&modules=…` (Part 4).

## Architecture

- Pure logic in `src/lib/sessions/exam-filters.ts` with Vitest tests: `normalizeSearch`, `matchesSearch`, `matchesExamFilters`, `computeExamFacets`, `sortExams`, `examRelaxSuggestions`, URL ⇄ state parsing (reuse the helpers in `src/lib/sessions/url.ts`).
- Client: `ExamFilterBar`, `ExamFilterSheet` (mobile), `ExamSortSelect`, `ActiveFilterChips` in `src/components/sessions/exam/`. The reducer from Part 2 gets the filter actions.
- Filtering a few hundred exams runs in a `useMemo` on each change; no list virtualisation needed at that size (measure on a mid-range phone if a year gets more than ~500 exams).

## Acceptance checks

- [ ] Search is accent-insensitive and matches module, source, year, period and course names.
- [ ] Each filter: none = all; several = OR; filters combine with AND; facet counts follow the other filters.
- [ ] Sort options order the cards as described.
- [ ] Empty state shows working one-tap fixes.
- [ ] Selected exams stay in the tray when filtered out.
- [ ] Refresh keeps filters, sort, search and selection.
- [ ] Mobile: filter sheet, "Filtres (n)" badge, no horizontal scroll.
- [ ] `npm run lint`, `npm test`, `npm run build` pass.

## Out of scope for Part 3

Status filters and score-based sorts (they need Part 4's progress data).
