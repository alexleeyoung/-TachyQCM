# Session by QCM Spec

## Overview

Build **`/sessions/new/qcm`** ("Session par QCM"), where the student builds a practice session from filters. The dashboard card "Nouvelle session par QCM" and the sidebar "Mes sessions → Session par QCM" already link here (they 404 today).

For the year selected in the top bar (`?year=`), the student:

1. Optionally names the session (a name is generated if left empty).
2. Picks **one or more modules** of that year.
3. Picks **one or more courses** from those modules. The chosen courses show up live in a **"Ma sélection"** tray.
4. Narrows with filters: **which questions** (all / never seen / my mistakes / favorites), **question type**, **exam year range** (≥ / ≤) and **source kind** (Externat / Internat / Résidanat).
5. Sees **live** how many questions match, and can lower the number with a slider (default: all of them).
6. Presses **Commencer**, and the session is created and opens.

> ⚠️ **Check the latest docs before coding** (Context7 or `node_modules/next/dist/docs`): Next 16 Server Actions, `useTransition`, `"use cache"` + `cacheTag`, `searchParams` under Cache Components; Prisma 7 `$queryRaw`; shadcn `slider`, `toggle-group`, `chart`.

## Owner decisions (2026-12-02)

| # | Decision |
| - | -------- |
| D1 | Selecting a module selects **none** of its courses. Each course the student picks appears **immediately** in a "Ma sélection" tray next to the picker. **"Effacer tous les cours"** empties the selection. |
| D2 | **All four types**: QCM, QCS, QROC, Cas clinique. The student can pick one, two or more. **None picked = all types.** |
| D3 | Source is a filter on **kinds only**: Externat, Internat, Résidanat. Multi-select; **none picked = all kinds**. |
| D4 | The slider defaults to **all matching questions**. |
| D5 | Ideas: Claude picks the most useful ones (section "Built in this feature"); the rest is listed under "Later". |
| D6 | **No filter by wilaya / faculty.** The plan is that each wilaya gets its own interface, structure and questions later (see "Multi-wilaya note"). |

---

## Page layout

### Desktop (≥ 1024px): builder on the left, live summary on the right

```
┌────────────────────────────────────────────────────────┬─────────────────────────────┐
│ Nouvelle session par QCM                   3ème année  │  RÉSUMÉ                      │
│ [⚡ Révision express] [🎯 Mes erreurs] [↺ Dernière config]│                             │
│ ┌────────────────────────────────────────────────────┐ │        142                   │
│ │ ✎ Nom   (Cardiologie · HTA + 2 cours)              │ │   questions correspondent    │
│ └────────────────────────────────────────────────────┘ │  ████████▓▓▓▓▒▒░  QCM QCS CC  │
│                                                        │                              │
│ ① MODULES                                 2 choisis    │  MA SÉLECTION      Effacer   │
│ [♥ Cardiologie ✓ 210] [🫁 Pneumologie ✓ 96] [Pédiatrie] │  Cardiologie                 │
│                                                        │   [HTA ×] [Insuff. card. ×]  │
│ ② COURS                          🔍 Rechercher         │  Pneumologie                 │
│   Cardiologie                         Tout · Aucun     │   [Asthme ×]                 │
│   [HTA 42 ●🔥] [Insuff. cardiaque 31 ●] [SCA 18 ●]     │                              │
│   Pneumologie                         Tout · Aucun     │  Nombre de questions         │
│   [Asthme 25 ●] [BPCO 0 ░]                             │  ○━━━━━━━━━━━━━━━●  142/142  │
│   [★ Sélectionner mes cours faibles]                   │  [10] [20] [40] [Tout]       │
│                                                        │  ≈ 3 h 40                    │
│ ③ FILTRES                                              │                              │
│   Questions [Toutes|Jamais vues|Mes erreurs|Favoris]   │  [Entraînement | Examen]     │
│   Type      [QCM] [QCS] [QROC] [Cas clinique]          │  ☐ Mélanger les questions    │
│   Années    ▁▃▅▇▆▅▇█▆▃   de [2015▾]  à [2026▾]         │                              │
│   Source    [Externat] [Internat] [Résidanat]          │  ┌────────────────────────┐  │
│                                                        │  │ ▶ Commencer (142)      │  │
│                                                        │  └────────────────────────┘  │
└────────────────────────────────────────────────────────┴─────────────────────────────┘
```

### Mobile (< 768px)

- One column: quick starts → name → modules → courses → filters → number of questions and mode.
- **Sticky bottom bar** above the bottom nav: "142 questions · **Commencer**", always visible.
- "Ma sélection" becomes a **collapsible tray** at the top of the sticky bar: "3 cours choisis ▴" opens a sheet with the removable chips and "Effacer tous les cours".
- Tablet (768–1023px): one column, the summary card at the end, the same sticky bar.

---

## 1. Session name

- Optional text field at the top, max 80 characters, trimmed.
- The **placeholder shows the name that will be generated**, updated live.
- `buildSessionName` (pure, unit-tested):
  - 1 module, 1 course → `Cardiologie · HTA`
  - 1 module, n courses → `Cardiologie · HTA + 2 cours`
  - 1 module, all its courses → `Cardiologie · Tout le module`
  - 2 modules → `Cardiologie + Pneumologie`
  - 3+ modules → `Cardiologie + 2 modules`
  - Pool other than "Toutes" → prefix: `Mes erreurs · Cardiologie`
  - Year range set → suffix ` · 2018–2024`
  - Same name already used by the student → ` (2)`, ` (3)`… (checked on the server).

## 2. Modules (multi-select)

- All modules of the selected year, as cards/chips with the module icon and color (same palette as the sidebar) and the module's number of published questions.
- Several can be selected. **Unselecting a module removes its courses from the selection.**
- Switching the year in the top bar resets the form.

## 3. Courses (multi-select) and "Ma sélection" tray

- Shown once at least one module is selected, **grouped under each selected module** (in `sortOrder`), all **unselected** at first (D1).
- Each course is a toggle chip showing:
  - its **match count under the current filters** ("HTA 42"); 0 → dimmed but still selectable;
  - a **mastery dot** from `UserCourseStat` (red < 50 %, orange < 70 %, green ≥ 70 %, none if fewer than 5 answers), with a tooltip "62 % de réussite · 48 réponses";
  - a **🔥 "Souvent tombé"** badge for high-yield courses (see idea A5).
- Per module: "Tout" / "Aucun".
- **"Sélectionner mes cours faibles"**: selects the 5 weakest courses (≥ 5 answers) of the selected modules.
- A search field when the selected modules have more than 15 courses (accent-insensitive).
- **"Ma sélection" tray** (D1): every chosen course appears there **at once**, grouped by module, as a removable chip (`×`). Header: "3 cours · 98 questions". **"Effacer tous les cours"** empties it (with an "Annuler" toast for 5 s, so a mis-tap costs nothing).

## 4. Filters

All filters are multi-select toggles. **Nothing selected = no restriction.**

### Which questions ("Questions")

Segmented control, one choice:

| Option | Meaning |
| ------ | ------- |
| **Toutes** (default) | Every published question |
| **Jamais vues** | Never answered by the student in any session |
| **Mes erreurs** | The student's **latest** answer to it was wrong |
| **Favoris** | In the student's favorites |

Each option shows its count for the current selection ("Mes erreurs · 37"). This turns the builder into a real revision tool, not only a filter.

### Question type (D2)

- Tags **QCM**, **QCS**, **QROC**, **Cas clinique**, colored with `TYPE_FILTER_META`. One, two or more; none = all.
- Matching (overview, Business Rule 4): `QCM` / `QCS` / `QROC` match **standalone** questions of that type; `Cas clinique` matches every question with a `clinicalCaseId`.

### Exam year range (≥ / ≤)

- Two selects, "de" (≥) and "à" (≤), bounded by the min and max `examYear` of the selected courses. "à" options below "de" are disabled. Empty = no bound.
- Above them, a small **histogram** of questions per exam year (selected range highlighted). The student sees where the questions are before choosing.

### Source kind (D3)

- Tags **Externat**, **Internat**, **Résidanat**. One or more; none = all.
- ⚠️ **Data model change**: `Source` is today a flat list of faculties with no kind. Add:

```prisma
enum SourceKind {
  EXTERNAT
  INTERNAT
  RESIDANAT
}

model Source {
  // …existing fields
  kind SourceKind @default(EXTERNAT)
}
```

- One migration (`--create-only`; existing rows get `EXTERNAT`). The demo seed adds an Internat and a Résidanat source with a few exams so the filter can be tested. The reference seed is unchanged and is never run on production.
- On the session: stored as `SessionSource` rows (the source ids of the chosen kinds at creation), so `StudySession` needs no source change.

## 5. Live counter

- "**142** questions correspondent", updated on every change, **debounced 250 ms**, in a transition (old number stays, dimmed, small spinner). The number **counts up/down** to the new value (150 ms, `motion-safe` only).
- Only the latest request wins (request id).
- **Composition bar** under the number: a thin stacked bar by type (type colors), with a legend "QCM 80 · QCS 40 · CC 22".
- Clinical cases count **whole**: if one question of a case matches, the whole case is counted, exactly as at creation.
- No course selected → "Choisis au moins un cours".
- **0 matches → smart empty state**: Commencer disabled, and up to 3 one-tap fixes computed by the server by re-counting without each filter: "Retirer le filtre Source → 87 questions", "Toutes les années → 40 questions", "Tous les types → 22 questions".

## 6. Number of questions (D4)

- Slider from 1 to the match count, **default = all matches**, plus a number input on desktop. If the student never moved it, it follows the count; otherwise it is clamped.
- Quick stops: **10 · 20 · 40 · Tout**.
- **Estimated time** next to it: 1.5 min per question, 3 min per clinical-case question ("≈ 3 h 40").
- Fewer than all → **random draw** among the matches. Clinical cases stay whole: the draw picks units (one standalone question or one whole case) and stops before going over the number, so the result can be a few below the slider. The button shows the exact number the server will use.
- The overview's rule "the session opens with exactly the matching questions" becomes "the matching questions, all by default, or a random subset of them". Update the overview with this feature.

## 7. Mode and order

- **Entraînement** (default: correction after each answer) / **Examen** (timer, correction at the end). Examen pre-fills `timeLimitMinutes` from the estimated time, editable. Saved in `timing` / `timeLimitMinutes`; the player (next feature) uses them.
- **Mélanger les questions** (`shuffle`). Off = ordered by exam year, exam, then position. Clinical cases always stay together and in order.

## 8. Quick starts (top of the page)

One tap pre-fills the form; the student can still edit before starting:

- **⚡ Révision express**: all modules and courses of the year, 20 random questions, shuffled.
- **🎯 Mes erreurs**: all courses of the year, pool "Mes erreurs", all of them. Hidden when the student has no mistakes.
- **↺ Dernière configuration**: refills from the student's last BY_QCM session (filters are already stored on `StudySession`). Hidden when there is none.

## 9. Start

- **Commencer (N)**, with `loading` while creating.
- Server Action `createQcmSessionAction` → service `createQcmSession` (overview Business Rule 4):
  1. Zod (name, yearId, courseIds 1–300, pool, typeFilters, yearFrom/yearTo, sourceKinds, limit, timing, timeLimitMinutes, shuffle).
  2. The year is in `getAccessibleStudyYearIds(user)`; every course belongs to a module of **that** year.
  3. Build the filter with the shared `buildQuestionWhere`: `status = PUBLISHED`, `deletedAt = null`, courses, years, source kinds, types, pool; expand to whole clinical cases.
  4. Count; 0 → error, nothing created.
  5. Draw (if limited), then order (shuffled or exam order).
  6. One transaction: `StudySession` (`mode: BY_QCM`, filters, `questionsCount`), `SessionCourse`, `SessionSource`, all `SessionQuestion` rows.
  7. Redirect to `/sessions/[id]`.
- The session player is the **next feature**. Until then `/sessions/[id]` is a minimal temporary page (name, number of questions, "Le lecteur arrive bientôt", back to the dashboard).
- Rate limit: 30 sessions per hour per user.

## 10. URL state

- The selection lives in the query string (`?year=…&courses=…&types=…&from=…&to=…&src=…&pool=…`): refresh and back button keep it.
- The dashboard's **"S'entraîner"** on a weak course links here with that course (and its module) pre-selected. Sidebar courses can later link the same way.

---

## Built in this feature (ideas chosen by Claude, D5)

| # | Idea | Why |
| - | ---- | --- |
| A1 | **"Questions" pool**: Toutes / Jamais vues / Mes erreurs / Favoris | The most useful revision filter; reuses answers and favorites already stored |
| A2 | **"Ma sélection" tray** with undo on "Effacer" | Owner's D1, and safe on mobile |
| A3 | **Mastery dots + "Mes cours faibles"** | Ties the builder to the dashboard's "Cours à retravailler" |
| A4 | **Year histogram + composition bar** | The student sees the content before choosing; same count query |
| A5 | **🔥 "Souvent tombé"** badge on courses | High-yield signal students look for before exams: courses in the top 20 % of the year by number of **distinct exams** they appeared in. Cached with the structure. |
| A6 | **Smart empty state** | No dead end when filters are too narrow |
| A7 | **Estimated time + mode + shuffle** | Fields already exist in the schema |
| A8 | **Quick starts** (express, mes erreurs, dernière config) | One tap for the most common sessions |
| A9 | **URL state + "S'entraîner" deep link** | Refresh-safe; the dashboard button finally lands somewhere |

## Later (not in this feature, proposals to keep)

| # | Idea | What it brings |
| - | ---- | -------------- |
| L1 | **Saved setups** ("Mes modèles") | Name and reuse a setup ("Cardio P2 sans QROC") |
| L2 | **Smart review queue (spaced repetition)** | "À revoir aujourd'hui · 24": mistakes come back after 1, 3, 7, 14 days until answered right twice. A strong reason to open the app every day, and it feeds the streak. |
| L3 | **Exclude mastered questions** | Toggle "Masquer les questions réussies 2 fois" |
| L4 | **Share a setup** | Link that opens the builder pre-filled for a friend (same filters, their own session); good for study groups and word of mouth |
| L5 | **Challenge a friend** | Same drawn questions for two students, compare scores at the end |
| L6 | **Daily question** | One question per day on the dashboard, from the student's weak courses |
| L7 | **Balanced draw** | When limiting: random, balanced between courses, or newest exams first |
| L8 | **"Questions débattues"** | Flag questions whose official correction is contested (many reports or a note from the team), shown with a warning instead of hidden |
| L9 | **Desktop shortcuts** | `/` course search, `Enter` start, arrows between chips |
| L10 | **Offline sessions (PWA)** | Download a session to answer without network, sync answers when back online (useful on weak mobile connections) |

---

## Multi-wilaya note (D6)

The owner plans to give **each wilaya / faculty its own interface, structure and questions** later. Consequences for this feature:

- No wilaya / faculty filter here: the source filter is by **kind** only.
- Keep the builder independent of any faculty: it takes the year's structure (`getYearModules`) and the question filter as inputs, so a future faculty scope (likely a `Faculty` table scoping study years or modules, chosen at sign-up) can be added around it without rewriting the page.
- The multi-wilaya model is its own future feature with its own spec; nothing is built for it now.

## Architecture

- **Route**: `src/app/(student)/sessions/new/qcm/page.tsx` (server component) + `loading.tsx` (skeleton matching the layout). Temporary `src/app/(student)/sessions/[id]/page.tsx`.
- **Cached structure data** (tag `STRUCTURE_CACHE_TAG`): reuse `getYearModules(yearId)`; new `getYearCourseFacts(yearId)` for static per-module / per-course question counts and the A5 "souvent tombé" flags.
- **Per-user data** (not cached): mastery per course (`UserCourseStat`), "has mistakes" / "has last session" for the quick starts.
- **Live preview**: Server Action `previewQcmSessionAction(filters)` → `previewQcmSession` in `src/server/sessions.ts`, returning in **one round trip**: total (cases expanded), count per course (faceted: every filter except the course one), count per type, count per exam year, count per pool option, and, when total is 0, the relax suggestions. A few grouped `$queryRaw` queries, never one query per course.
- **One filter builder** (`buildQuestionWhere` + its raw-SQL twin) used by preview and creation, so the counter and the created session can't disagree.
- **Pure logic** in `src/lib/sessions/` with Vitest tests: `buildSessionName`, unit draw, slider clamp, estimated time, URL ⇄ filters parsing, "souvent tombé" threshold.
- **Validation**: `src/lib/validations/session.ts`, shared by client and server.
- **Client**: `src/components/sessions/new/`: `QcmSessionBuilder` (`useReducer`), `QuickStarts`, `SessionNameField`, `ModulePicker`, `CoursePicker`, `SelectionTray`, `PoolFilter`, `TypeTags`, `YearRange` (+ histogram), `SourceKindTags`, `MatchCounter` (+ composition bar, empty state), `QuestionCountSlider`, `ModeOptions`, `SessionSummary`, `StickyStartBar`.
- shadcn to add: `slider`, `toggle-group`, `chart` (histogram, following the dataviz rules).
- All server code `server-only`, explicit `select`s, never send `isCorrect` / `explanation`.

## Acceptance checks

- [ ] Modules of the selected year only; switching year resets the form.
- [ ] Courses start unselected; each picked course appears at once in "Ma sélection"; removing a module drops its courses; "Effacer tous les cours" empties the tray and "Annuler" restores it.
- [ ] Type, source-kind and pool filters: none selected = everything; several = OR.
- [ ] Year range ≥ / ≤ works and can't be inverted.
- [ ] Per-course, per-type, per-year and per-pool counts follow the filters.
- [ ] Counter = number of questions created when the slider is at "Tout" (script against the dev DB); slider default = all.
- [ ] Clinical cases always whole and in order, also with shuffle and with a limit.
- [ ] 0 matches → button disabled, relax suggestions shown and working, nothing created even if the action is called directly.
- [ ] A course of another year, or a locked year, is refused by the server.
- [ ] Empty name → generated name; duplicates get ` (2)`.
- [ ] Quick starts pre-fill the form; "S'entraîner" from the dashboard pre-selects the course.
- [ ] Mobile 375px: sticky bar and tray, no horizontal scroll; dark mode readable.
- [ ] `npm run lint`, `npm test`, `npm run build` pass.

## Out of scope

- Session player, results page, `/sessions` list (next features).
- Session by exam (`/sessions/new/exam`, separate feature reusing `src/server/sessions.ts`).
- Free-sample exams for students without the year.
- Admin editing of source kinds (comes with the admin structure page).
- Everything in "Later" and the multi-wilaya model.
