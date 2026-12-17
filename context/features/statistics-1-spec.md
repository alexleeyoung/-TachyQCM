# Statistiques Part 1: The page, summary and weak spots

Roadmap and shared rules: @context/features/statistics-roadmap.md. No migration.

## 1. Page

- `/<faculty>/statistics` (sidebar "Statistiques", bottom nav "Stats"; both links already exist). Header: "Statistiques" + eyebrow "{année} · {faculté}" (e.g. "3ème année · Alger").
- Sections from top to bottom: **Résumé** (§2), **Par module** (§3). Parts 2 and 3 add their sections below, on the same page.
- `loading.tsx`: skeleton of the tiles and 4 module rows.

## 2. Résumé (4 tiles)

| Tile | Value | Sub-line |
|---|---|---|
| Questions répondues | sum of `answeredCount` of the year | "x justes · y fausses" |
| Taux de réussite | `correct / answered` in % in the mastery color (red / orange / green, existing thresholds) | "sur toutes tes réponses" |
| Sessions terminées | sessions of the year with `completedAt` | "n en cours" (started, not finished) |
| Série | streak in days (global, same as the dashboard) | "jour(s) d'affilée" |

Same numbers as the dashboard tiles for the same year (reuse `getDashboardStats`, add the "en cours" count).

## 3. Par module

- One row per module of the year that has at least one answer: module name, success rate bar (`BreakdownBars`), "n réponses". **Weakest first**; modules whose rate rests only on "peu de réponses" courses go last, greyed.
- Modules without any answer are listed at the end in one muted line: "Pas encore travaillé : Pneumologie, Néphrologie…" (link "S'entraîner" on each name).
- Clicking a module row **opens its courses inline** (accordion, several open at once; nothing open at first; `aria-expanded`). Course row: name, rate bar, "n réponses", 🟠 "peu de réponses" when < 10, and a "S'entraîner" link → `/sessions/new/qcm?year=…&course=<id>`.
- Above the list, one highlight card **"À retravailler en priorité"**: the 3 weakest courses with ≥ 10 answers (same rule as the dashboard's "Cours à retravailler"), each with "S'entraîner", plus "S'entraîner sur les 3" → builder with `courses=a,b,c`. Hidden when no course has 10 answers.

## 4. Data

- `getStatisticsSummary(userId, yearId)`: `getDashboardStats` + one count of started, unfinished sessions.
- `getModuleStats(userId, yearId)`: one query over the year's modules and courses (cached structure `getYearModules`) joined in JavaScript with the user's `UserCourseStat` rows of the year (one `findMany`, explicit `select`). Pure `shapeModuleStats(modules, stats)` in `src/lib/statistics.ts`: rates, "peu de réponses", sort, priority courses, untouched modules.
- Types `ModuleStat`, `CourseStat`, `StatisticsSummary` in `src/types/statistics.ts`.

## 5. Tests

- Vitest `tests/statistics/statistics.test.ts`: rates and rounding, a module's rate = sum of its courses, weakest-first order with "peu de réponses" last, priority courses (≥ 10 answers, 3 max), untouched modules, empty input.
- `npm run statistics:check` (new): temporary student with answers in two modules of Alger 3A: summary equals the dashboard's numbers, module and course totals equal direct counts of `UserCourseStat`, another student's and another faculty's answers absent, Oran page shows only Oran; cleaned up.
- Browser: one path at 375px (tiles, open a module, "S'entraîner" lands in the builder with the course ticked) and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| A1 | Page, Résumé tiles (§1, §2) | small | yes |
| A2 | Par module with inline courses and "S'entraîner" (§3) | small | yes |
| A3 | "À retravailler en priorité" card (§3) | tiny | yes |
| A4 | Sort switch on the module list (faible / A → Z / plus de réponses) | tiny | later |
