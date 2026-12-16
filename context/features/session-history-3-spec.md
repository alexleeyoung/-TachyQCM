# Anciennes sessions Part 3: Statistiques d'une session

Roadmap and shared rules: @context/features/session-history-roadmap.md. Needs part 1 (part 2's `retry_of_id` for §6). No migration.

## 1. Route

- `src/app/[faculty]/(student)/sessions/qcm/[id]/page.tsx` (+ `loading.tsx`, `not-found.tsx`), in the student shell (sidebar, year card). Title "Statistiques · Cardio – révision · TachyQCM", `noindex`.
- Opened from a fifth "Statistiques" icon button (`BarChart3`) added to the card's action row in this part, the player's review screen ("Voir les statistiques détaillées") and the finish dialog.
- Another student's id, a `BY_EXAM` session or another faculty's session → 404 (an Oran session opened under `/alger/…` redirects to `/oran/…`, like the player).
- Works for a **locked** session (read-only, "Renouveler" instead of "Reprendre").

## 2. Header

- Name, modules ("Mixte · Cardiologie, Pneumologie"), mode, status, creation date, filters summary.
- Actions: the same row as the cards (part 2's `HistoryCardActions`): Reprendre / Revoir / Renouveler, Nouvelle tentative, Renommer, Supprimer (deleting from here goes back to the list).

## 3. Summary tiles

| Tile | Value |
|---|---|
| Score | `correct / answered` %, mastery color; "x justes · y fausses" under it |
| Progression | `answered / total`, ring (reuse `ProgressRing`) |
| Temps | Sum of `timeSpentSec` ("1 h 12 min"), average per question; for exam mode the time used out of the limit |
| Marquées ⚑ | Flagged count |

An **unfinished exam-mode session** shows only Progression and Temps, with "Le score sera visible à la fin de l'examen" (no spoiler: the player hides corrections until the end).

## 4. Breakdowns

Each one is a list of horizontal bars (SVG, no library, the dataviz rules of admin part 14: one accent, value labelled at the end, hidden data table for screen readers), sorted weakest first:

- **Par module** (only when mixed): score and "n questions".
- **Par cours**: score, answered / total, and a "S'entraîner" link (builder with `?course=`, the same as the dashboard's weak courses).
- **Par type**: QCM / QCS / QROC / Cas clinique in their type colors (the one place where type colors are right).
- **Par année d'examen** (when the session spans ≥ 2 years): score per exam year, so "the 2019 questions are harder for me" shows.
- **Confiance** (when the student used the confidence picker): for Sûr / Pas sûr / Au hasard, the share correct ("Sûr : 82 % justes · Au hasard : 30 %"). Highlight "Sûr mais faux : 4 questions" in red: those are the dangerous ones.

## 5. Questions to review

Tabs **Fausses (n) · Marquées (n) · Non répondues (n) · Toutes**:

- Rows: number in the session, type badge, course, exam label, excerpt (2 lines, markers stripped), the student's answer vs correct ("Tu as coché B, D · Réponse : B, C"), but **only when corrected** (see the shared rules).
- A row opens the question in the player at its position (`/sessions/[id]?q=12`, review mode when finished), or inline read-only like the favorites detail (S8 below).
- "Refaire ces n questions" above the Fausses and Marquées tabs → part 2's restart dialog with that variant.

## 6. Attempts (needs part 2's `retry_of_id`)

- "Tentatives" card when the session belongs to a retry chain: one row per attempt (date, variant, score, link), a small line chart of the score when there are ≥ 3 attempts.
- "Progrès : 54 % → 78 % (+24 points)" between this attempt and the previous one, on the questions they share.

## 7. Data

`getSessionStats(userId, facultyId, sessionId)` in `src/server/session-history.ts`. Fixed number of queries whatever the session size:

1. Session row + owner / faculty / access check.
2. One grouped `$queryRaw` over `session_questions ⋈ questions ⋈ courses ⋈ modules ⋈ exams`. It returns per (module, course, type, in case, exam year, confidence) the total, answered, correct and time, plus the flagged count. Every breakdown is computed from it in pure code.
3. Review rows: one query, excerpt built server-side. Correct labels selected **only** when the session is revealed (practice answered rows, or session completed).
4. Attempt chain: recursive CTE on `retry_of_id`, both directions, depth ≤ 20.

## 8. Architecture and tests

- Pure `src/lib/sessions/session-stats.ts`: `shapeBreakdowns(groups)`, `confidenceSummary`, `formatDuration`, `attemptProgress(previous, current)`, `reviewTabs`, `canShowScore(session)`.
- Types in `src/types/session-history.ts`. UI `src/components/sessions/history/stats/`: `SessionStatsPage`, `StatsTiles`, `BreakdownBars`, `ConfidenceCard`, `ReviewQuestionsList`, `AttemptsCard`, `StatsSkeleton`.
- Vitest `tests/sessions/session-stats.test.ts`: breakdowns add up to the totals, weakest first, mixed / single module, confidence shares, score hidden for an unfinished exam, durations, attempt progress on shared questions only.
- `npm run session-history:check` extended: stats of a temporary session equal direct Prisma counts, no correct labels in the payload of an unfinished exam session, another student's id 404, locked session readable, attempt chain after two restarts.
- Browser: one path at 375px (tiles, a breakdown, Fausses tab → player) and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| S1 | Page, header, summary tiles (§1–§3) | small | yes |
| S2 | Breakdowns by module / course / type (§4) | small | yes |
| S3 | Breakdown by exam year and the confidence card (§4) | small | yes |
| S4 | Questions to review tabs with "Refaire ces n questions" (§5) | small | yes |
| S5 | Attempts card and progress (§6, needs M6) | small | yes |
| S8 | Open a review row inline (read-only `QuestionCard`) instead of jumping to the player | small | optional |
| S6 | "Comparer avec la moyenne des étudiants" per question (option stats exist from 20 answers) | medium | later |
| S7 | Export the stats and the wrong questions as PDF (roadmap idea I9) | medium | later |
