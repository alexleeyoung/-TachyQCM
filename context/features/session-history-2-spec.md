# Anciennes sessions Part 2: Modifier, supprimer, recommencer

Roadmap and shared rules: @context/features/session-history-roadmap.md. Needs part 1.

## 1. The ⋮ menu on each card

Order: **Modifier · Recommencer ▸ (Toutes les questions / Seulement mes erreurs (n) / Seulement les questions marquées ⚑ (n)) · Statistiques · Supprimer** (red, last).

- Items that can't apply are shown disabled with the reason as a tooltip: "Aucune erreur dans cette session", "Aucune question marquée", "Année verrouillée : renouvelle ton abonnement".
- The same menu sits in the stats page header (part 3) and in the player's top-bar menu ("Renommer la session", "Supprimer la session").

## 2. Modifier (H4)

Sheet (right sheet from 768px, vaul drawer below, like `FormSheet`):

- **Nom** (required, `SESSION_NAME_MAX`). Empty = the generated name back (`buildSessionName`). Deduped like at creation (`uniqueName`).
- **Only while the session has no answer** (`answered = 0` read again on the server):
  - Mode Entraînement / Examen with its time limit (reuse `SessionModeField`);
  - "Mélanger les questions" switch. Turning it on reshuffles the positions **by units** (clinical cases stay whole and in order), turning it off restores the creation order (course / exam / position, same order as `selectedCte`).
  - Otherwise these fields show read-only with "Déjà commencée : utilise « Recommencer » pour changer de mode".
- Server `updateSession(userId, facultyId, sessionId, input, expectedUpdatedAt)`: owner + faculty check, stale form refused ("Cette session a changé entre-temps"), "answered" re-checked in the same transaction before touching mode / shuffle. Allowed on a locked session (rename only).
- Toast "Session renommée" / "Session modifiée".

## 3. Supprimer (H5)

- `AlertDialog` (vaul drawer below 768px): "Supprimer « Cardio – révision » ?", with what is lost: "34 réponses de cette session. Elles ne compteront plus dans « Jamais vues », « Mes erreurs » et la progression des examens." And what stays: "Tes statistiques par cours sont conservées." Red "Supprimer".
- Server `deleteSessions(userId, facultyId, ids)`: owner + faculty for **every** id (one foreign id → refuse all, 404). `DELETE` cascades to `session_courses`, `session_exams`, `session_questions`. `UserCourseStat` untouched.
- Side effects to state in the dialog's small text: the discussion page of a question needs a corrected session. If this was the only one, "Voir la discussion" for those questions comes back once the student answers them again.
- **Bulk delete:** "Sélectionner" button on the list toolbar → checkboxes on the cards and a bottom bar "n sélectionnées · Supprimer". Limited to the current page (≤ 20) plus "Sélectionner les 42 sessions filtrées" (server re-runs the filter, cap 200).
- After deleting: the list refreshes and stays on the same page (or the previous one if it became empty). Dashboard "Reprendre" and stats refresh (`refresh()`).
- Rate-limit bucket `session-manage` (60 / h).

## 4. Recommencer (H6, H7)

**Migration** `study_sessions.retry_of_id` (nullable self FK, `ON DELETE SET NULL`, indexed). Only this column.

Three variants:

| Variant | Questions of the new session |
|---|---|
| Toutes les questions | Every question of the old session (soft-deleted or unpublished ones dropped), same order; **reshuffled** if the old one was shuffled. |
| Seulement mes erreurs (n) | Questions answered wrong **in this session**. Clinical cases whole (the case's other questions come along, like the builder). Order kept. |
| Seulement les questions marquées ⚑ (n) | `isFlagged` questions, cases whole. |

- A small dialog before creating: the variant with its count, the mode (by default the old session's mode and time limit, changeable), the name ("Cardio – révision (2)", "Cardio – révision · erreurs", "… · marquées", deduped). Then "Commencer" → player at question 1.
- Server `restartSession(userId, facultyId, sessionId, variant, options)`: owner + faculty, year accessible (locked → refused with "Renouveler"), questions re-read from the old session's `session_questions` ⋈ live published questions, **count first** (0 → "Aucune question à refaire", nothing created), then one nested `studySession.create` with the same `session_courses`, filters (years, types, kinds), `retry_of_id = old id`, and the new `session_questions` (like `insertExamSession`). Rate-limit bucket `create-session`.
- The old session is never changed.
- The card of a retry shows "2ème tentative" (the chain is counted with a recursive CTE, depth ≤ 20) and links to the previous attempt.

## 5. Architecture and tests

- Pure `src/lib/sessions/history.ts` (part 1) gets `restartName(name, variant)`, `restartQuestionIds(rows, variant)` (cases whole, order kept, deleted dropped), `canEditOptions(answered)`, `deleteSummary(counts)`.
- Zod `src/lib/validations/session-history.ts`: `updateSessionSchema`, `deleteSessionsSchema` (1–200 unique ids), `restartSessionSchema`.
- Service `src/server/session-history.ts`; actions `src/actions/session-history.ts` (`updateSessionAction`, `deleteSessionsAction`, `restartSessionAction` → redirect into the player of the session's faculty).
- UI: `SessionMenu`, `EditSessionSheet`, `DeleteSessionDialog`, `RestartSessionDialog`, `BulkSelectBar`.
- Vitest `tests/sessions/history-manage.test.ts` (pure rules) and `tests/actions/session-history.test.ts` (invalid input refused before services, active session and rate limit checked, refusals mapped to French messages, generic error, redirect target).
- `npm run session-history:check` extended: rename + dedupe, stale refused, mode change refused once answered, shuffle by units keeps cases whole, delete one / bulk with one foreign id refused as a whole, stats kept after delete, "Mes erreurs" pool shrinks after delete, restart all / mistakes / flagged counts and order, `retry_of_id`, locked restart refused, deleting the old session leaves the retry with `retry_of_id = NULL`; cleaned up.
- Browser: one path at 375px (menu → recommencer erreurs → player) and one on desktop (bulk delete).

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| M1 | Modifier: rename (§2) | tiny | yes |
| M2 | Modifier: mode / time / shuffle while unanswered (§2) | small | yes |
| M3 | Supprimer one session with the dialog (§3) | small | yes |
| M4 | Bulk selection and delete (§3) | small | yes |
| M5 | Recommencer: toutes / erreurs / marquées (§4) | small | yes |
| M6 | `retry_of_id` + "2ème tentative" link (§4, migration) | tiny | yes (needed for the part 3 comparison) |
| M7 | Soft delete with an "Annuler" toast instead of the dialog | medium (migration + every session query) | no |
| M8 | "Recommencer en place" (erase the answers of the same session) | small | no (loses history) |
