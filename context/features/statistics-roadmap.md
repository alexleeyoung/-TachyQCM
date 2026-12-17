# Statistiques – Roadmap and shared rules

## Goal

The sidebar link "Statistiques" (`/<faculty>/statistics`, bottom nav "Stats") still leads to a 404. Build **one simple page** that answers the three questions a student asks before revising:

1. **Où j'en suis ?** How many questions I answered, my success rate, how much of the bank I have seen.
2. **Où je suis faible ?** Success rate per module, then per course, weakest first, with a button to train on it.
3. **Est-ce que je travaille régulièrement ?** Answers per day over the last 30 days and my streak.

**Keep it simple:**

- **One page, no sub-pages.** A module opens its courses inline on the same page. No per-course page, no per-question page, no export.
- **Only the numbers that lead to an action.** Every weak spot has a button ("S'entraîner", "Revoir mes erreurs", "Jamais vues") that opens the QCM builder already filtered.
- **Reuse what exists.** `UserCourseStat` (already updated on every answer), the dashboard's streak, the builder's "Mes erreurs" / "Jamais vues" rules, the charts and bars built for the admin numbers and the session statistics page. No new table.

## Vocabulary

| Word | Meaning |
|---|---|
| **Réponses** | Every graded answer, repeats included: `UserCourseStat.answeredCount` (same number as the dashboard's "Questions répondues"). |
| **Taux de réussite** | `correctCount / answeredCount` of `UserCourseStat`, in % (same as the dashboard). |
| **Questions vues** | Distinct published questions of the year the student answered at least once, in any session. |
| **Couverture** | Questions vues / published questions of the year (or of the module / course). |
| **Mes erreurs** | Questions whose **latest** answer is wrong: exactly the builder's `MISTAKES` pool, so the number shown here equals what the builder will find. |
| **Peu de réponses** | A course with fewer than 10 answers (`MIN_ANSWERS_FOR_WEAK`, the dashboard's rule): its rate is shown greyed and it is never ranked as "faible". |

## Owner decisions to take (recommended answers)

| # | Question | Recommended |
|---|---|---|
| ST1 | Scope of the page | **The selected year of this faculty** (sidebar year card, `?year=`), like the dashboard. Visits (same level in another faculty) are that faculty's own stats, on its own page. The streak stays global, like the dashboard. |
| ST2 | Expired year | **Not shown**: the year card only offers open years; no open year → `NoActiveYearCard`, as on the dashboard. Stats come back when the year is renewed (nothing is deleted). |
| ST3 | Success rate on what | **Every answer** (`UserCourseStat`), not only the latest one: it is what the dashboard already shows, and it costs no new query. |
| ST4 | Minimum answers | Rate always shown, but **greyed with "peu de réponses" under 10 answers**, and not counted in the "weakest" order. |
| ST5 | Charts | **No chart library**: reuse `BreakdownBars` (session stats), `ProgressRing` (subscription), `DailyBars` / `SeriesChart` (admin part 14). |
| ST6 | Staff | Staff see their own stats like a student (they can play sessions). Nothing for admins here: admin numbers live in `/admin`. |

## Parts

| # | Spec | What | Needs | Migration |
|---|---|---|---|---|
| 1 | `statistics-1-spec.md` | The page, the summary tiles, "Par module" bars opening their courses inline, "S'entraîner" buttons. | – | no |
| 2 | `statistics-2-spec.md` | Couverture of the bank and "Mes erreurs": questions seen / total and wrong-at-last-answer per module and course, with "Jamais vues" and "Revoir mes erreurs" buttons. | 1 | no |
| 3 | `statistics-3-spec.md` | Régularité: answers per day over 30 days, streak, active days this week, average time per question. | 1 | no |

Each part ends with lint, type-check, build and `npm test` passing, plus its own checks in `npm run statistics:check` on the dev branch (temporary students, cleaned up). `dashboard:check` must still pass (the dashboard numbers must not change).

## Shared rules

- **Route**: `src/app/[faculty]/(student)/statistics/page.tsx` (+ `loading.tsx`), title "Statistiques · {faculté} · TachyQCM", `noindex`. Year from `resolveYear` like the dashboard; deleted account → `accountGone()`; no open year → `NoActiveYearCard`.
- **Access**: only the logged-in student's own numbers, only faculty years from `getAccessibleFacultyYearIds`. Every query has `user_id = …` and the faculty year in its `WHERE`.
- **Read only**: the page writes nothing. The buttons are plain links to the QCM builder (`/sessions/new/qcm?year=…&courses=…&pool=…`, built with `facultyPath`), the session is created there.
- **Counted like everywhere else**: published, non-deleted questions only for totals; answers from every session of the year (QCM and exam, locked sessions included).
- **Fixed number of queries per load**, whatever the number of courses (grouped `$queryRaw`, no per-course query). Target: the page loads as fast as the dashboard.
- **Code places**: pure shaping in `src/lib/statistics.ts` (tested), queries in `src/server/statistics.ts`, types in `src/types/statistics.ts`, UI in `src/components/statistics/`. Reused components are imported, not copied.
- **Mobile first**: everything fits at 375px without horizontal scroll; tiles 2 × 2 on phones, 4 in a row from 1024px.
- **Empty states**: no answer yet → one card "Tu n'as encore répondu à aucune question en {année}" with "Créer une session" (the favorites page's QCM / examen dropdown).

## More ideas (later, not in parts 1–3)

| # | Idea | Why | Size |
|---|---|---|---|
| Z1 | Rate on the latest answer only ("niveau actuel") next to the all-time rate. | Shows progress after a retry. | S |
| Z2 | Per exam-year breakdown ("tes résultats sur les annales 2024"). | Some students revise by year. | S |
| Z3 | Compare with the average of the faculty's students. | Motivation; needs care for privacy and small groups. | M |
| Z4 | Weekly goal ("200 questions cette semaine"). | Regularity. | M + migration |
