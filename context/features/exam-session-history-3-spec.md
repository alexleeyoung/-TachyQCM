# Anciennes sessions par examen Part 3: Statistiques d'une session

Roadmap and shared rules: @context/features/exam-session-history-roadmap.md. Same page as @context/features/session-history-3-spec.md. Needs parts 1 and 2. No migration.

## 1. Route

- `src/app/[faculty]/(student)/sessions/exam/[id]/page.tsx` (+ `loading.tsx`, `not-found.tsx`), title "Statistiques · {nom} · TachyQCM", `noindex`.
- `getSessionStats(userId, facultySlug, sessionId, mode)`: the `mode: "BY_QCM"` filter and the attempt chain's `'BY_QCM'` become the mode. A QCM id here (or an exam id under `/sessions/qcm/[id]`) redirects to the right page; another student's id → 404; another faculty → redirect; locked → read-only.
- Opened from the card's "Statistiques" icon and the player review screen's "Voir les statistiques détaillées" (now also for exam sessions).

## 2. What is the same

Header (name, status, mode, attempt, actions, back link to `/sessions/exam`), summary tiles (Score, Progression, Temps with the limit in exam mode, Marquées), the "score at the end of the exam" rule, Par cours, Par type, Confiance, the review tabs (Fausses / Marquées / Non répondues / Toutes) with "Refaire ces n questions", and the Tentatives card. All existing components, no copy.

## 3. What changes for exams

- The header shows the exams line (part 1's `ExamChips`) instead of the modules.
- **Par examen** replaces "Par module" (shown when the session has ≥ 2 exams): one bar per exam, in the session's exam order (not weakest first, so it reads like the real exam sequence), score and "n questions", each with a "Voir dans le catalogue" link. For one exam, the bar is left out (the Score tile says it already).
- "Par module" is kept only when the exams cover ≥ 2 modules.
- "Par année d'examen" is dropped (the exam bars already show the year).
- Review rows show "Examen 2 · Q 14" (exam rank, then the question's position inside that exam) instead of a plain number.

## 4. Data

The grouped `$queryRaw` of `getSessionStats` gets the exam id in its group key (it already joins `exams`); the exam order comes from the session's `SessionExam` rows ordered by their first question position. Pure `shapeBreakdowns(groups, mode)` builds "Par examen" for `BY_EXAM`. Same fixed number of queries.

## 5. Tests

- Vitest `tests/sessions/session-stats.test.ts`: exam breakdown in session order and summing to the totals, hidden for one exam, module breakdown only with ≥ 2 modules, review number "Examen 2 · Q 14".
- `npm run exam-session-history:check` extended: stats of a temporary 2-exam session equal direct counts per exam, unfinished exam-mode session has no score and no labels, wrong mode redirects, other student 404, locked readable, attempt chain after a restart. `session-history:check` still passes (QCM stats unchanged).
- Browser: one path at 375px (tiles, Par examen, Fausses → player) and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| S1 | Page, header, tiles, existing breakdowns, review tabs, attempts (§1, §2) | small | yes |
| S2 | "Par examen" breakdown and the exam-aware review numbers (§3) | small | yes |
| S3 | Score "sur 20" next to the percentage (roadmap idea J3) | tiny | later |
