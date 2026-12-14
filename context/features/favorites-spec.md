# Favorites page (`/<faculty>/favorites`)

The sidebar "Favoris" link has been a 404 since the dashboard phase 2. Students already star questions in the player (`setFavorite` in `src/server/question-extras.ts`, `Favorite` table, star in `PlayerTopBar` / `CaseQuestionItem`), and the QCM builder already has a "Favoris" pool (`pool=FAVORITES`). This page lists the starred questions of the current faculty, lets the student reread them and practise them again.

No migration: `favorites (user_id, question_id, created_at)` already holds everything.

## 1. The list

- Route `src/app/[faculty]/(student)/favorites/page.tsx` (+ `loading.tsx`), title "Favoris · Alger · TachyQCM", `noindex` like the other student pages. Sidebar item and bottom nav already point there (`STUDENT_SECTIONS`, `navigation.ts`).
- **Faculty scope**: only favorites whose question belongs to this faculty (`question → exam → module → facultyYear.facultyId`). A favorite of Oran never shows in Alger.
- **Year**: follows the shell's year switcher (`?year=`, `useSelectedYear`), like the dashboard: the list shows the favorites of the selected faculty year. A Résidanat subscriber sees the year they selected.
- Questions soft-deleted or back to draft after being starred are hidden (the row stays in the table, so restoring the question brings it back).
- One row per question, newest favorite first:
  - type badge (QCM / QCS / QROC / Cas clinique colors from `TYPE_FILTER_META`), course › module, exam label ("Cardiologie 2024 · P2 · Externat", `examLabel`), "ajouté il y a 3 jours";
  - statement excerpt (2 lines, `FormattedText` markers stripped, like the bank's excerpts);
  - the student's private note under it when there is one (📝, 2 lines);
  - ⭐ button to remove it, with a 5 s "Annuler" toast (same pattern as "Effacer tous les cours").
- Header: "Favoris" + "n questions" + the "Réviser mes favoris" button (§3).
- Empty state: "Aucune question en favori pour l'instant" + "Pendant une session, touche ⭐ pour garder une question ici." + link to "Créer une session".
- Locked year (subscription expired): the list still shows (read-only, excerpts only), with the usual "Renouveler" banner; opening and revising are disabled. Same rule as locked sessions: locked, never deleted.
- Paging: 30 rows then "Voir plus" (keyset on `(created_at, question_id)`); a student rarely has more than a few hundred.

## 2. Opening a favorite (no spoilers)

A favorite can be starred before its correction was shown (exam mode, or a question skipped in practice). The rule stays the one of the player and the discussion page: **no correction is sent before the student was corrected on the question.**

- Clicking a row opens the question **inline** (accordion under the row; bottom sheet below 768px): the player's `QuestionCard`, read-only (`inert`), with the student's latest answer and the correction **only when `correctedWhere` finds a session** (same helper as `src/server/discussion.ts`, moved to a shared place).
- Not corrected yet: statement and options only, with "Tu n'as pas encore la correction de cette question" + "Ouvrir dans « session »" (the session where it was starred / last seen, at its position).
- Corrected: also "Ouvrir dans « session »" and, when comments are open, "Voir la discussion".
- Loaded on demand by a Server Action (`favoriteDetailAction`), never in the list payload: the list never carries options, `isCorrect`, explanations or model answers.

## 3. Practising the favorites

- **"Réviser mes favoris"** creates a Practice session straight away from the favorites of the selected year (current filters applied), clinical cases whole and in exam order, name "Favoris – 14 déc." (deduped like the other names). Server: `createFavoritesSession` in `src/server/sessions.ts`, reusing the existing `FAVORITES` pool SQL (`session-questions.ts`) with every course of the year, same checks as the QCM builder (accessible year, count first, one transaction), rate-limit bucket `create-session`; then redirect to the player.
- Secondary link "Personnaliser…" → `/sessions/new/qcm?year=…&pool=FAVORITES` (builder already supports it) to choose courses, mode, limit.

## 4. Filters and search (client, on the loaded rows)

- Module chips (only modules that have favorites, with counts), type chips (QCM / QCS / QROC / Cas clinique), and a search box (accent-insensitive, every word, over statement, course, module and exam label; `/` shortcut). State in the URL (`module=`, `type=`, `q=`) with `replaceState`, like the exam catalog.
- Because filtering is client-side, the page loads all favorites of the year at once (excerpts only, ~200 bytes a row); paging (§1) then becomes a client "Voir plus". Chosen over server filters because the lists are small (see F4).

## 5. Dashboard and player touches

- The player's star gets a tooltip "Ajouter aux favoris" / "Retirer des favoris" and a toast "Ajouté aux favoris · Voir" linking to this page (first time per session only).
- Dashboard: nothing new (no card), to keep it short.

## Architecture

- Pure: `src/lib/favorites.ts` (row shaping, search index reusing `normalizeSearch` / `searchMatcher` from `exam-filters.ts`, filter + facets, URL state, `favoritesSessionName`).
- Server: `src/server/favorites.ts` — `listFavorites(userId, facultyId, facultyYearId)` (one query: favorites ⋈ questions ⋈ exams ⋈ modules ⋈ courses ⋈ notes, explicit `select`, excerpt built server-side), `getFavoriteDetail(userId, facultyId, questionId)` (faculty and year access, then the corrected-session rule), `removeFavorite(userId, questionId)` / `restoreFavorite` (undo); `createFavoritesSession` in `sessions.ts`.
- Actions: `src/actions/favorites.ts` (Zod, writes through `requireActiveUser` / `assertActiveSession` like the other student writes).
- UI: `src/components/favorites/` — `FavoritesPage`, `FavoriteRow`, `FavoriteDetail`, `FavoritesFilters`, `FavoritesEmpty`, `FavoritesSkeleton`.
- Types: `src/types/favorites.ts`.
- Tests: `tests/favorites/favorites.test.ts` (search, facets, URL state, name). Check script `npm run favorites:check` (temporary student: faculty and year scope, Oran favorite hidden in Alger, deleted / draft question hidden, detail refused without correction and with another student's id, correction after a finished session, favorites session = the favorites with cases whole, locked year refused; cleaned up).
- Browser: one path at 375px and one on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| F1 | List per faculty and year, note, remove with undo, empty and locked states (§1) | small | yes |
| F2 | Open a favorite inline with the no-spoiler rule (§2) | small | yes |
| F3 | "Réviser mes favoris" one-click session + "Personnaliser…" link (§3) | small | yes |
| F4 | Module / type chips and search, client side (§4) | small | yes |
| F5 | Player star tooltip and "Voir" toast (§5) | tiny | optional |
| F6 | Show favorites of every year of the faculty at once (instead of following the year switcher) | small | no |
| F7 | Folders / tags for favorites ("À revoir avant le résidanat") — needs a migration | medium | later |
