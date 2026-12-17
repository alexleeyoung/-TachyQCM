# Statistiques Part 2: Couverture of the bank and "Mes erreurs"

Roadmap and shared rules: @context/features/statistics-roadmap.md. Needs part 1. No migration.

## 1. What it adds

Two numbers the student can act on, on the same page:

- **Couverture**: "Tu as vu 412 questions sur 1 280 (32 %)". Tells them how much of the bank is left.
- **Mes erreurs**: "86 questions à revoir" = questions whose latest answer is wrong. Tells them what to redo.

## 2. Résumé

- New tile **Couverture**: `ProgressRing` with the %, "412 / 1 280 questions vues", button "Jamais vues" → builder `pool=UNSEEN` (no course filter). With the "À revoir" tile below, the Résumé has 6 tiles: 2 × 3 on phones, 3 × 2 from 1024px.
- New tile **À revoir**: number of "Mes erreurs" in the year, button "Revoir mes erreurs" → builder `pool=MISTAKES`. Hidden when 0 (the cell shows "Aucune erreur à revoir 🎉" instead).

## 3. In the module and course rows (part 1 list)

- Each module row gets a thin second line: "Vues 45 / 120" with a small coverage bar (muted color, not the mastery color, so the two bars are never confused).
- Each course row gets "Vues 12 / 30" and, when > 0, "5 erreurs" as a link → builder `course=<id>&pool=MISTAKES`; when the course still has unseen questions, a "Jamais vues" link → `course=<id>&pool=UNSEEN`.
- Untouched modules (part 1's muted line) show their total: "Pneumologie (140 questions)".

## 4. Data

- `getCoverageStats(userId, yearId)`: **one** grouped `$queryRaw` per load, by course: published non-deleted questions of the year (`total`), distinct ones the user answered (`seen`), and those whose latest answer is wrong (`wrong`, latest = the `session_questions` row with the greatest `answered_at` among the user's sessions). **Same SQL definition as the builder's `MISTAKES` / `UNSEEN` pools** (`src/server/session-questions.ts`): extract the shared fragment instead of writing a second version, so the number here always equals the builder's counter for the same filter.
- Pure `mergeCoverage(moduleStats, coverage)` adds `seen` / `total` / `wrong` to the part 1 shapes and sums them per module and for the year.

## 5. Tests

- Vitest: coverage sums per module and year, percent rounding (0 total → no ring), wrong count never above seen, untouched module totals.
- `npm run statistics:check` extended: for 3 courses, `seen`, `total` and `wrong` equal the builder's preview counts (`previewQcmSession` with pool `UNSEEN` / `MISTAKES`: total − seen = unseen); a question answered wrong then right is not in "à revoir"; a draft or soft-deleted question is not counted; another faculty's questions absent.
- Browser: 375px tiles grid and a course's "5 erreurs" link opening the builder with the right counter; desktop module rows with both bars.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| B1 | Couverture and À revoir tiles (§2) | small | yes |
| B2 | Vues / erreurs on module and course rows with their links (§3) | small | yes |
| B3 | "Questions marquées" count (flagged in sessions) with a link | tiny | later |
