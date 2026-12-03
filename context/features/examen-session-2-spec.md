# Session par examen – Part 2: The exam catalog page

Needs Part 1 (`getYearExams`, `createExamSessionAction`). Decisions E1–E7 are in `examen-session-1-spec.md`.

## Overview

Build **`/sessions/new/exam`** ("Session par examen"). The dashboard card "Nouvelle session par examen" and the sidebar "Mes sessions → Session par examen" already link here (404 today).

For the year selected in the top bar (`?year=`), the student:

1. Picks one or more **modules** of that year (chips). None picked = all modules.
2. Sees a **card for every exam** of those modules, grouped by module.
3. Taps cards to select one or more exams (max 10). They appear, numbered, in **"Mes examens"**.
4. Chooses **Entraînement** or **Examen** (time limit pre-filled), optionally names the session.
5. Presses **Commencer (N questions)** → the session opens in the player.

Reuse the QCM builder's layout pieces where they fit (`BuilderLayout`, `BuilderSection`, `SessionNameField`, `SessionOptions`, sticky mobile bar), so both builders look like one product.

## Page layout

### Desktop (≥ 1024px)

```
┌───────────────────────────────────────────────────────┬────────────────────────────┐
│ Nouvelle session par examen               3ème année  │  MES EXAMENS (2)  Effacer  │
│ ✎ Nom   (Cardiologie · 2 examens (2023–2024))         │  1 Externat Alger 2024 P2 ×│
│                                                       │  2 Externat Oran 2023 P2  ×│
│ MODULES   [Tous] [♥ Cardiologie 4] [🫁 Pneumologie 4]  │                            │
│                                                       │  88 questions · 2 cas      │
│ Cardiologie · 4 examens                               │  ≈ 2 h 30                  │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │                            │
│ │ 2025  P1     │ │ 2024  P2   ✓ │ │ 2023  P2   ✓ │    │  [Entraînement | Examen]   │
│ │ Internat     │ │ Externat     │ │ Externat     │    │  Durée  [130] min          │
│ │ Alger        │ │ Alger        │ │ Oran         │    │                            │
│ │ 42 questions │ │ 45 questions │ │ 43 questions │    │  ┌──────────────────────┐  │
│ │ ▇▇▇▅▅▃ 2 CC  │ │ ▇▇▅▅▃ 1 CC   │ │ ▇▇▇▅▃        │    │  │ ▶ Commencer (88)     │  │
│ │ ≈ 1 h 10     │ │ ≈ 1 h 15     │ │ ≈ 1 h 05     │    │  └──────────────────────┘  │
│ └──────────────┘ └──────────────┘ └──────────────┘    │                            │
└───────────────────────────────────────────────────────┴────────────────────────────┘
```

### Mobile (< 768px, designed at 375px first)

- One column: name → module chips (horizontal scroll) → exam cards, one per row (compact).
- **Sticky bottom bar** above the bottom nav: "2 examens · 88 questions · **Commencer**". Tapping the left part opens a bottom sheet with "Mes examens" (numbered, removable, reorder), the mode and the time limit.
- Tablet (768–1023px): two cards per row, same sticky bar.

## 1. Module chips

- "Tous" + one chip per module of the year (icon and color from `module-style.ts`, number of exams). Multi-select (E1); none = Tous.
- Unselecting a module **does not** remove exams already chosen from it (they stay in the tray, still visible there).
- Switching the year in the top bar resets the page.

## 2. Exam cards

Each card shows, from `CatalogExam`:

- **Exam year** big, **period** badge (P1…P6, Rattrapage, Synthèse).
- **Source** name and a small kind tag (Externat / Internat / Résidanat).
- **Number of questions**, and a thin **composition bar** by type (type colors from `TYPE_FILTER_META`) with "2 cas cliniques".
- **Estimated time** ("≈ 1 h 10").
- Expandable **"Contenu"** (chevron): the courses covered, as small chips. The student sees what the exam asks about before picking it.
- Selected state: ring in the primary color, check icon, and its **number in the tray** (1, 2…).
- The whole card is the toggle (a `button` with `aria-pressed`), keyboard and screen-reader friendly. The "Contenu" chevron is a separate button.
- At 10 exams selected, the other cards are disabled with a tooltip "10 examens maximum".

Grouping: by module (module `sortOrder`), then the catalog order (newest first). A module with more than 9 exams shows 9 and **"Voir les N autres"**, so a big year doesn't render hundreds of cards at once.

## 3. "Mes examens" tray

- Numbered list in session order (E3), each with `×`. Reorder with up / down buttons (no drag-and-drop dependency; works on touch and keyboard).
- Totals: exams, questions, clinical cases, estimated time.
- "Effacer" empties it, with a 5 s "Annuler" toast (same as "Ma sélection").

## 4. Name, mode and start

- Name: optional, the placeholder shows `buildExamSessionName` live.
- Mode (E4): Entraînement (default) / Examen. Examen pre-fills the time limit from the estimate, editable (1–600 min).
- **Commencer (N)** with `loading`; disabled with nothing selected. Errors from the action shown as a toast in French ("Ces examens ne sont plus disponibles", "Aucune question publiée dans ces examens").
- No shuffle (E5).

## 5. States

- `loading.tsx` skeleton matching the layout (chips, 6 card skeletons, tray).
- No exam in the year → empty state: "Aucun examen disponible pour cette année pour l'instant" + link to "Session par QCM".
- No accessible year → the existing `NoActiveYearCard`.
- Fix the known gap: the dashboard `NewSessionCards` links carry `?year=` (both cards).

## Architecture

- Route: `src/app/(student)/sessions/new/exam/page.tsx` (server component: year check, `getYearModules`, `getYearExams`) + `loading.tsx`.
- Client: `src/components/sessions/exam/`: `ExamSessionBuilder` (`useReducer`, pure reducer in `src/lib/sessions/exam-builder-state.ts`, unit-tested: toggle, max 10, reorder, remove, clear/undo), `ExamModuleChips`, `ExamCard`, `ExamGrid`, `ExamTray`, `ExamStartBar`.
- No new server query per interaction: everything on this page is computed on the client from the catalog (counts, time, name). Only **Commencer** calls the server.
- shadcn components already installed are enough; no new dependency.

## Acceptance checks

- [ ] Only the selected year's modules and exams; exams without published questions are hidden.
- [ ] Select / unselect by tap and keyboard; numbers in the tray follow the order; reorder works; max 10.
- [ ] Totals and time match the catalog; the created session has exactly that many questions, in tray order.
- [ ] Commencer opens the player on question 1; practice and exam modes behave as in the player.
- [ ] Mobile 375px: sticky bar and sheet, no horizontal scroll (except the chip row); dark mode readable.
- [ ] `npm run lint`, `npm test`, `npm run build` pass.

## Out of scope for Part 2

Search, filters, sort and URL state (Part 3); progress and status per exam (Part 4).
