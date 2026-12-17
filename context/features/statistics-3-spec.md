# Statistiques Part 3: Régularité

Roadmap and shared rules: @context/features/statistics-roadmap.md. Needs part 1. No migration.

## 1. What it adds

One card **"Régularité"** at the bottom of the page, to show whether the student works every day.

- **Chart**: answers per day over the last 30 days (Africa/Algiers days, today included), reusing the admin `DailyBars` in `SeriesChart` (hover / tap tooltip "Lun. 14 déc. · 42 réponses · 71 %", arrow keys, hidden data table). Days without answers are empty bars, not gaps.
- **Three small numbers** under the chart:
  - "Série : 5 jours" (global streak, same as the tile; "Record : 12 jours" next to it when the record is higher),
  - "Cette semaine : 4 jours actifs · 230 réponses" (Monday-based week, Algiers time),
  - "Temps moyen : 48 s par question" (average of `time_spent_sec` over the last 30 days; hidden when no time was recorded).
- No answer in the last 30 days → the card reads "Aucune réponse ces 30 derniers jours" with "Créer une session".

## 2. Scope

The chart and the week numbers count the **selected year** (answers of sessions whose `faculty_year_id` is the year), like the rest of the page. The streak and the record stay **global** (every year and faculty), like the dashboard, and say so in a tooltip ("toutes tes années").

## 3. Data

- `getActivityStats(userId, yearId, now)`: **one** `$queryRaw` grouped by Algiers day over the last 30 days (answers, correct, sum and count of `time_spent_sec`), using the `session_questions(session_id, answered_at)` index; the streak from the existing `getAnswerDays` / `computeStreakFromDays`.
- Record streak: pure `longestStreak(days)` in `src/lib/streak.ts` over the same distinct days, but over 365 days (already the window of `getAnswerDays`).
- Pure `shapeActivity(rows, now)` fills the 30 days (zeros included), the week numbers and the average time.

## 4. Tests

- Vitest: 30 days filled with zeros, Algiers day boundary (23:30 UTC counts on the next day), Monday-based week, average time without recorded times, `longestStreak` (gaps, single day, empty).
- `npm run statistics:check` extended: a temporary student's answers on 3 days (one at 23:30 UTC) give the right bars and week numbers, another year's answers are left out of the chart but kept in the streak.
- Browser: 375px chart tooltip by tap, desktop hover; no overflow.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| C1 | 30-day chart and the week numbers (§1) | small | yes |
| C2 | Record streak | tiny | yes |
| C3 | Average time per question | tiny | yes |
| C4 | 12-month view toggle | small | later |
