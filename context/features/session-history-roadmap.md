# Anciennes sessions (Sessions par questions) – Roadmap and shared rules

## Goal

In the sidebar, "Sessions par questions → Anciennes sessions" has shown "Bientôt" since the sidebar redesign (2026-12-16). The dashboard's "Tout voir" and the phone bottom nav's "Sessions" both link to `/sessions`, which is still a 404.

This roadmap builds the page that lists the student's **past QCM sessions** (`StudySession.mode = BY_QCM`, so the "Réviser mes favoris" sessions are included). From it the student can:

- find a session: **pagination**, **search**, **module filter**, and a **"Mixtes"** filter for sessions that cover several modules, which also lists their module combinations ("Cardiologie + Pneumologie");
- **reprendre** (resume) a session, or **commencer** one that hasn't been started;
- **renommer** a session (name only, in a dialog on the list page);
- **supprimer** a session (after an "are you sure?" alert);
- start a **nouvelle tentative** from the beginning (after an "are you sure?" dialog);
- (these three plus Reprendre are 4 icon buttons on each card, owner request 2026-12-16; no ⋮ menu, no extra page);
- see the session's **statistiques** (score, modules, courses, types, time, confidence, questions to review).

Exam sessions (`BY_EXAM`) get the same page later (idea I1), built from the same components.

## Vocabulary

| Word | Meaning |
|---|---|
| **Session mixte** | A session whose chosen courses (`session_courses`) belong to **2 or more modules**. Its card reads "Mixte · Cardiologie, Pneumologie +1". |
| **Combinaison** | The sorted set of module names of a mixed session ("Cardiologie + Pneumologie"). Used as a filter chip. |
| **Statut** | Computed, never stored: *Pas commencée* (0 answers), *En cours*, *Terminée* (`completedAt` set, or every question answered), *Verrouillée* (its faculty year is not accessible, the same rule as everywhere else). |
| **Score** | `correctCount / answered`, shown with the dashboard's mastery colors. The progress shows `answered / questionsCount`. |

## Owner decisions to take (recommended answers)

| # | Question | Recommended |
|---|---|---|
| H1 | URL of the page | **`/<faculty>/sessions/qcm`**. It is short, sits next to the builder `/sessions/new/qcm`, and leaves `/sessions/exam` free for exam sessions later. `/sessions` redirects to it (fixes the dashboard "Tout voir" and the bottom nav 404s). |
| H2 | Which year is listed | **It follows the sidebar year card** (`?year=`), like the dashboard and favorites. Locked sessions from **expired years** of this faculty also show, under the "Verrouillées" status, because the year card only offers open years. |
| H3 | Pagination style | **Numbered pages, 20 per page, on the server** (`?page=`), with "Précédent / Suivant". Phones show "Page 2 sur 9". A student who revises every day reaches hundreds of sessions, so the list must not load them all. |
| H4 | What "Modifier" changes | **Owner decision (2026-12-16): the name only**, in a dialog on the list page ("Renommer"). Mode, time limit, shuffle and questions never change. |
| H5 | What "Supprimer" does | **Hard delete after a confirmation dialog** (no migration). Its answers leave the "Jamais vues" / "Mes erreurs" pools and the exam progress. **Course statistics (`UserCourseStat`) are kept**: stats are never thrown away (same rule as the admin course merge). Alternative: a soft delete with a 5 s "Annuler" toast. It needs a migration plus `deleted_at IS NULL` in every query that reads sessions, so it is not recommended. |
| H6 | What "Recommencer" does | **It creates a new session with the same questions** (same order, or shuffled again if the session was shuffled), named "Cardio – révision (2)". It starts after an "are you sure?" dialog ("Nouvelle tentative" button on the card). The old session and its score are kept, so the two attempts can be compared. Resetting the session in place would erase the history, so it is not recommended. The "only my mistakes / only flagged" variants wait for later (part 2, R5). |
| H7 | Link between attempts | **Recommended: a nullable `study_sessions.retry_of_id` column** (self FK, SetNull). The stats page can then show "1ère tentative 54 % → 2ème 78 %". This is the only migration in the roadmap. Without it, part 3 shows no comparison. |
| H8 | Where the statistics live | **Their own page `/<faculty>/sessions/qcm/[id]`** in the student shell. It is not inside the player, so it works for a locked session too (read-only). The player's end-of-session review stays as it is. |

## Parts

| # | Spec | What | Needs | Migration |
|---|---|---|---|---|
| 1 | `session-history-1-spec.md` | The list: page, cards, server pagination, search, module filter, "Mixtes" + combinations, status / mode filters, sort, empty states, "Reprendre / Commencer / Revoir", sidebar link, `/sessions` redirect. | – | no |
| 2 | `session-history-2-spec.md` | 4 icon buttons on each card: Reprendre, Nouvelle tentative (confirm dialog), Renommer (name-only dialog), Supprimer (confirm alert). All on the list page. | 1 | `retry_of_id` (H7) |
| 3 | `session-history-3-spec.md` | Session statistics page: score, progress, per module / course / type, time, confidence, flagged and wrong questions, comparison with the previous attempt, links back into the player. | 1 (2 for the comparison) | no |

Each part ends with lint, type-check, build, `npm test` and the existing `*:check` scripts passing, plus its own check script on the dev branch.

## Shared rules

- **Faculty and owner on the server.** The faculty comes from the URL. Every read and write checks `study_sessions.user_id = current user` and the faculty (`faculty_years.faculty_id`). Another student's session id gives **404**, never 403, so ids can't be probed.
- **Access goes through one function.** "Verrouillée" = `facultyYearId ∉ getAccessibleFacultyYearIds(userId, facultyId)` (visits included). A locked session can be listed, renamed, deleted and its statistics read. It **cannot** be resumed or restarted (the button reads "Renouveler" and goes to the subscription card, like the dashboard).
- **No spoilers.** The list and stats payloads never carry options, `isCorrect`, explanations or model answers. The stats page shows corrections only for questions the student was corrected on (the player's rule: practice answered, or session completed). An exam-mode session that is not finished shows its progress only, never a score.
- **One SQL per list page.** Session modules come from `session_courses → courses → modules` with `array_agg`. Filters, search and `COUNT(*) OVER ()` run in the same statement. Sessions created before courses were stored (none expected) fall back to the modules of their questions.
- **Writes** go through `requireActiveUser` / `assertActiveSession` (one device at a time) and the `create-session` rate-limit bucket for restarts. A new bucket `session-manage` covers renames and deletes.
- **Pure logic in `src/lib/sessions/history.ts`** (URL state, status, labels, combinations, summaries). Services in `src/server/session-history.ts`, actions in `src/actions/session-history.ts`, UI in `src/components/sessions/history/`, types in `src/types/session-history.ts`.
- **Never seed production.** The demo seed may get extra old sessions for `demo@` (dev branch only) so pagination can be seen.

## More ideas (recommended for later, not in parts 1–3)

| # | Idea | Why | Size |
|---|---|---|---|
| I1 | **Anciennes sessions par examen** (`/sessions/exam`): same page for `BY_EXAM` sessions, filtered by exam / period instead of modules. | The sidebar's second "Anciennes sessions" is also "Bientôt". | S (reuses parts 1–3) |
| I2 | **Épingler une session** ⭐ (`pinned_at`): pinned sessions stay on top of the list and of the dashboard "Reprendre". | Students keep 2–3 long revision sessions they return to for weeks. | S + migration |
| I3 | **Recommencer avec les mêmes filtres (questions à jour)**: rerun the builder with the stored courses / years / types / kinds, so newly published questions are added. Needs the pool to be stored (`pool` column: today "Jamais vues / Mes erreurs / Favoris" is not saved, a known gap of the QCM builder). | Old sessions miss the exams published since. | S + migration |
| I4 | **"Ouvrir dans le générateur"**: opens `/sessions/new/qcm` with the session's filters filled in, to tweak and create a new one. | Faster than ticking 12 courses again. | S |
| I5 | **Historique en calendrier**: a month heatmap of sessions and answers above the list (tapping a day filters the list). | Motivation, and it shows the streak the dashboard already counts. | M |
| I6 | **Archiver** instead of delete: hidden from the list and the dashboard, still counted everywhere, with an "Archivées" tab. | Cleans up the list without losing anything. | S + migration |
| I7 | **Note de session**: a short private text on a session ("à refaire avant le P2"). | Students already take notes on questions. | S + migration |
| I8 | **Partager une configuration**: a link that opens the builder with the same courses and filters for a friend (never the answers or the score). | Study groups revise the same chapters. | S |
| I9 | **Résumé PDF / impression** of the stats page and the wrong questions (statement + correction). | Some students revise on paper. | M |
| I10 | **Rappel "à revoir"**: 3 days after a session under 50 %, the dashboard suggests "Refaire mes erreurs de « Cardio – révision »". | Spaced repetition without a full flashcard system. | S |
