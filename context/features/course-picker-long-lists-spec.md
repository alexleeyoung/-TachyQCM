# Session par QCM – Course picker for long course lists

Needs: session by QCM (2026-12-02). Page: `/<faculty>/sessions/new/qcm`, step 2 "Cours".

Today `CoursePicker` shows **every course of every chosen module as wrapped chips**, one block per module, all expanded. A real module can have 40–80 courses (Cardiologie, Pédiatrie, Résidanat modules even more), and a student often picks 2–3 modules. With 150 chips the page grows by several screens: the filters, the counter and (on phones) the "Commencer" bar end up far below, and it is hard to see what is already ticked. The search field only appears from 15 courses and filters, but doesn't shorten the page.

Goal: the course step keeps a **fixed, predictable height** whatever the number of courses, stays fast to scan and tick, and the rest of the builder (filters, counter, start) stays close.

Nothing changes on the server, in the data or in the session rules: only the course step's layout and some client-side filtering / sorting. No migration.

## 1. Course list instead of chips (L1)

Replace the wrapped chips with a **dense list**, one course per row:

```
┌───────────────────────────────────────────────────────┐
│ ☑  Insuffisance cardiaque          ● 41 %  🔥    32   │
│ ☐  Rétrécissement mitral                       🔥   18 │
│ ☐  HTA                              ● 72 %         24 │
│ ☐  Endocardite infectieuse                          0 │  (dimmed)
└───────────────────────────────────────────────────────┘
```

- Row = checkbox, course name (2 lines max, then truncated, full name in `title`), mastery dot with its rate in text ("41 %"), 🔥 "Souvent tombé", matching-question count right-aligned (`tabular-nums`). Same data as today's chip (`BuilderCourse` + `counts`).
- Row height 40px (44px touch target on phones), whole row clickable, `role="checkbox"` / native checkbox with `aria-checked`, hover and focus ring like the module cards.
- Desktop ≥ 1024px: **2 columns** of rows when the list is wider than ~640px; 1 column below.
- A course with 0 matching questions stays clickable, dimmed (current rule).
- **Shift + click** ticks or unticks the range between the last clicked row and this one (desktop only; same as e-mail clients).

## 2. Fixed-height scrolling panel (L2)

- The list lives in a panel with a **max height** (`max-h-[28rem]` desktop, `max-h-[60dvh]` phone) and its own scroll (`ScrollArea`), with a soft fade at the bottom while more rows are hidden.
- The panel header (search, module tabs, quick filters, see §3–§4) is **sticky inside the panel**, so it never scrolls away.
- Under the panel: "12 cours choisis sur 143 · 340 questions" so the student sees the result without scrolling the list.
- Under ~12 courses the panel simply fits its content (no inner scroll).

## 3. One module at a time: module tabs (L3)

When more than one module is chosen, a row of **module tabs** sits on top of the list instead of stacking every module:

```
[ Tous 12/143 ] [ ● Cardiologie 8/52 ] [ ● Pneumologie 4/61 ] [ ● Néphro 0/30 ]
```

- Each tab: module color dot, name, "choisis / total". Horizontal scroll on phones (like `ExamModuleChips`).
- **Tous** shows every chosen module, grouped by module with a small sticky sub-header per module ("Cardiologie · 8/52 · Tout · Aucun").
- Default tab: the module the student chose last (the one they most likely want to tick now); "Tous" when only one module is chosen (no tabs at all then).
- "Tout" / "Aucun" act on the **visible rows** (current tab + search + quick filter), with an "Annuler" toast when more than 10 courses change (same pattern as "Effacer tous les cours").
- Choosing a new module in step 1 opens its tab; removing a module keeps its ticked courses out (current rule: courses of unchosen modules are dropped).

## 4. Find faster: search, quick filters, sort (L4)

Panel header, under the tabs:

```
🔍 Rechercher un cours…            Trier : Programme ▾
[ Choisis (12) ] [ 🔥 Souvent tombés ] [ Faibles ] [ Jamais vus ]
```

- **Search** always visible from 10 courses (was 15), accent- and case-insensitive (existing `normalize`), matched letters highlighted (reuse `Highlight` from the exam catalog), `/` focuses it on desktop, a clear "×" button. Searches every chosen module whatever the tab; the tab counts show the matches ("Cardiologie 3").
- **Quick filters** (toggle chips, AND with the search): "Choisis" (only ticked courses, handy to review a long selection), "Souvent tombés" (`hot`), "Faibles" (mastery low, the same rule as "Mes cours faibles"), "Jamais vus" (no answer yet: `mastery === null` and no answers; needs `answered` count, already in `mastery` when ≥ threshold, so the builder data adds `answeredCount` per course, client side only, see §7).
- **Sort**: Programme (module order = `sortOrder`, default), A → Z, Plus de questions, Plus faibles d'abord.
- Empty result: "Aucun cours ne correspond" + "Effacer la recherche" / "Retirer le filtre".

## 5. Phones: course sheet (L5)

Below 768px the course step shows a **summary card** instead of the list:

```
┌─────────────────────────────────────────┐
│ 2  Cours                                │
│ 12 cours choisis · 340 questions        │
│ Insuffisance cardiaque, HTA, Asthme +9  │
│ [ Choisir les cours ]                   │
└─────────────────────────────────────────┘
```

- The button opens a **full-height bottom sheet** (vaul `Drawer`, like the receipt drawer) with tabs, search, quick filters and the list; a sticky footer "Valider · 12 cours · 340 questions".
- The page under it stays short, so the filters and the sticky "Commencer" bar are one scroll away.
- Ticking is live (same state), "Valider" only closes the sheet; closing by swipe keeps the choice.

## 6. "Ma sélection" stays short (L6)

With many courses the tray in the summary column also grows. Per module:

- Up to 6 course chips, then "+ 14 autres" which expands the group.
- A module whose courses are **all** ticked shows one chip "Cardiologie · tous les cours (52)" instead of 52 chips.
- The tray gets the same max height + scroll as the list on desktop.

## 7. Architecture

- `src/components/sessions/new/CoursePicker.tsx` rewritten as the panel; new `CourseList.tsx` (rows, shift-range), `CourseRow.tsx`, `CourseModuleTabs.tsx`, `CourseQuickFilters.tsx`, `CourseSheet.tsx` (phones), `CourseStepSummary.tsx`.
- Pure, tested `src/lib/sessions/course-picker.ts`: `visibleCourses({ modules, tab, query, quick, sort, counts, selected })`, `tabCounts`, `rangeToggle(order, anchorId, targetId, selected)`, `setVisible(selected, visibleIds, all)`, `traySummary(modules, selected, limit)`.
- Picker UI state (tab, query, quick filters, sort) is local to the picker, **not** in the URL and not in the builder reducer (the session only cares about the ticked courses). The ticked courses keep going through the existing reducer actions (`toggleCourse`, `setModule`, …; one new `setCourses(ids, on)` for "Tout / Aucun" on visible rows and ranges).
- `BuilderCourse` gets `answeredCount` (from the same per-user groups already loaded by `getBuilderData`; no new query) for "Jamais vus".
- No virtualization: 300 rows of plain DOM inside a scroll area are fine; revisit only if a module passes ~500 courses.
- `SelectionTray` updated for §6.
- Tests: `tests/sessions/course-picker.test.ts` (search with accents, tabs and counts, quick filters AND search, sorts, shift range both directions, "Tout" only on visible rows, tray summary with full modules).

## Acceptance checks

- [ ] With 3 modules × 50 courses, the course step never grows taller than the panel on desktop.
- [ ] Module tabs show "choisis / total"; "Tous" groups by module.
- [ ] Search finds "hepat" → "Hépatites" across modules, highlighted; tab counts follow.
- [ ] Quick filters and sort work together; "Choisis" lists exactly the ticked courses.
- [ ] Shift + click ticks a range; "Tout" ticks only the visible rows, with "Annuler".
- [ ] 375px: summary card + sheet, no horizontal scroll, "Commencer" bar reachable without long scrolling.
- [ ] Counter, created session and URL state unchanged for the same ticked courses.
- [ ] Lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| L1 | Dense list rows instead of chips, 2 columns on wide screens (§1) | small | **yes** |
| L2 | Fixed-height scrolling panel with sticky header and "x choisis sur y" (§2) | small | **yes** |
| L3 | Module tabs ("Tous" + one tab per chosen module) (§3) | small | **yes** |
| L4 | Search from 10 courses + quick filters + sort (§4) | medium | **yes** (sort optional) |
| L5 | Phones: summary card + full-height course sheet (§5) | medium | **yes** |
| L6 | Shorter "Ma sélection" (6 per module, "tous les cours") (§6) | small | yes |
| L7 | Shift + click range selection (§1) | small | optional |
| L8 | Course chapters inside a module ("Partie 1 · Valvulopathies"): needs a `chapter` on `Course` + admin editing + migration | large | no (later, only if modules get very long) |

### Other layouts considered

- **Accordion per module** (every chosen module collapsible, only the last one open): shorter than today, but with 3 open modules it grows again and ticking across modules means opening and closing. Tabs + "Tous" cover the same need with a fixed height.
- **Two-pane picker** (modules on the left, courses on the right, like a file manager): great on desktop, doesn't fit phones and duplicates step 1. Could become the desktop layout of L3 later.
- **"Show more" (first 12 courses + "Voir les 40 autres")**: cheapest, but hides courses the student is looking for and the page still grows once expanded.
