# Anciennes sessions Part 2: Card actions (Reprendre, Nouvelle tentative, Renommer, Supprimer)

Roadmap and shared rules: @context/features/session-history-roadmap.md. Needs part 1.

Owner request (2026-12-16): every session card on `/<faculty>/sessions/qcm` gets **4 action buttons (icons)**. Every action happens **on the list page** (dialogs only, no new page):

1. **Reprendre**: opens the player where the student stopped.
2. **Nouvelle tentative**: starts the session again from the beginning, after an "are you sure?" dialog.
3. **Renommer**: a small dialog to edit the **name only**. The student stays on the page.
4. **Supprimer**: an "are you sure?" alert, then the session is deleted.

## 1. The action row on each card

Order: **Reprendre · Nouvelle tentative · Renommer · Supprimer** (Supprimer last, red on hover / focus).

| Button | Icon (Lucide) | Tooltip / `aria-label` | What it does |
|---|---|---|---|
| Reprendre | `Play` (`Eye` when done) | "Reprendre « Cardio – révision »" / "Commencer …" / "Revoir …" | Link to `/<faculty>/sessions/[id]`. The player already opens at `lastPosition`, so it lands where the student stopped. A finished session opens the review. |
| Nouvelle tentative | `RotateCcw` | "Nouvelle tentative" | Confirmation dialog (§3). |
| Renommer | `Pencil` | "Renommer" | Rename dialog (§4). |
| Supprimer | `Trash2` | "Supprimer" | Confirmation alert (§5). |

- The buttons are 40 × 40 px icon buttons (a large enough touch target on phones). Each has a tooltip on desktop and an `aria-label` that names the session. They sit in one row at the bottom of the card at every width (they fit at 320px).
- **Reprendre keeps its text** next to the icon ("Reprendre", "Commencer", "Revoir") and stays the filled primary button. The other three are icon-only `ghost` buttons (decision R1).
- **Locked session** (expired year): Reprendre becomes "Renouveler" (as in part 1). Nouvelle tentative is disabled with the tooltip "Année verrouillée : renouvelle ton abonnement". Renommer and Supprimer still work.
- **Not started** session (0 answers): Nouvelle tentative is disabled with the tooltip "Pas encore commencée", because it would be the same session.
- This replaces the part 1 single main button and the ⋮ menu planned in the earlier version of this spec. There is no ⋮ menu.

## 2. Reprendre

No server change. It is the part 1 `MainButton` moved into the new row. Resuming already works through `lastPosition` and `?q=` in the player.

## 3. Nouvelle tentative (H6)

**Dialog** (`AlertDialog` from 768px, vaul drawer below, like `DeleteAccountCard`):

- Title: "Recommencer « Cardio – révision » ?"
- Text: "Une nouvelle session avec les mêmes 80 questions va commencer à la question 1. Ta tentative actuelle (34/80 · 62 %) est conservée dans tes anciennes sessions."
- Buttons: "Annuler" · "Recommencer" (primary, with a spinner while it runs) → the player of the new session at question 1.

**What it creates** (decision R2): a **new session**. The old one is never changed, so the student keeps their score and can compare later (part 3).

- Same questions, same order. If the old session was shuffled, it is shuffled again by units (clinical cases stay whole and in order). Questions deleted or unpublished since are dropped.
- Same mode and time limit, same `session_courses` and filters (years, types, kinds).
- Name: "Cardio – révision (2)", deduped like at creation (`uniqueName`).
- `retry_of_id` = the old session id (decision R4).

**Server** `restartSession(userId, facultyId, sessionId)`:

- owner + faculty (another student's id → 404);
- year accessible (locked → "Année verrouillée : renouvelle ton abonnement");
- questions read from the old `session_questions` joined with the live published questions. **Count first**: 0 → "Aucune question à refaire" and nothing is created;
- one nested `studySession.create`, like `insertExamSession`;
- rate-limit bucket `create-session`. The action redirects into the player of the session's faculty.

**Migration** `study_sessions.retry_of_id`: nullable self FK, `ON DELETE SET NULL`, indexed. It is the only column added. The card of a retry shows a small "2ème tentative" tag (the chain is counted with a recursive CTE, depth ≤ 20).

## 4. Renommer (H4, name only)

**Dialog** (`Dialog` from 768px, vaul drawer below). The list stays behind it, with no navigation.

- One field **Nom**, pre-filled and selected, max `SESSION_NAME_MAX`, live counter. Enter saves, Escape closes.
- An empty field is refused ("Le nom ne peut pas être vide"). Decision R3: no automatic name here, so the student never gets a name they didn't expect.
- A name used by another of their sessions is deduped like at creation ("Cardio (2)"). The toast gives the final name.
- Buttons: "Annuler" · "Enregistrer" (disabled while unchanged).
- After saving: the dialog closes, the card shows the new name at once (optimistic, put back if the server refuses), and a "Session renommée" toast appears. The list stays on the same page with the same filters (`refresh()`).

**Server** `renameSession(userId, facultyId, sessionId, name, expectedName)`:

- owner + faculty → 404;
- the update runs only `WHERE name = expectedName`; otherwise "Cette session a été modifiée entre-temps" (e.g. renamed on another tab);
- allowed on a locked session;
- bucket `session-manage`.

Mode, time limit and shuffle are **not** editable (owner: "just to edit the name"). To change the mode, start a new session.

## 5. Supprimer (H5)

**Alert** (`AlertDialog` from 768px, vaul drawer below):

- Title: "Supprimer « Cardio – révision » ?"
- Text: "Les 34 réponses de cette session seront supprimées. Elles ne compteront plus dans « Jamais vues », « Mes erreurs » et la progression des examens. Tes statistiques par cours sont conservées. Cette action est définitive."
- For a session with no answer, the text is shorter: "Cette session n'a pas encore été commencée."
- Buttons: "Annuler" · "Supprimer" (red, with a spinner while it runs).

**Server** `deleteSession(userId, facultyId, sessionId)`:

- owner + faculty → 404;
- `DELETE` cascades to `session_courses`, `session_exams` and `session_questions`. `UserCourseStat` is untouched;
- a later attempt keeps working (`retry_of_id` set to NULL);
- bucket `session-manage`.

**After deleting:** the card disappears at once (put back if the server refuses), with the toast "Session supprimée". The list stays on the same page, or goes to the previous page if this one is now empty. The dashboard "Reprendre" and the counts refresh (`refresh()`).

Known side effect (no message needed): the discussion page of a question needs a session where the student was corrected on it. If the deleted session was the only one, "Voir la discussion" comes back once they answer the question again.

## 6. Architecture and tests

- Pure `src/lib/sessions/history.ts` gets:
  - `cardActions(session)`: which buttons are enabled, and the reason for each disabled one;
  - `restartName(name)`;
  - `restartQuestionIds(rows, shuffled, random)`: cases whole, deleted questions dropped, shuffled by units;
  - `deleteSummary(answered)`.
- Zod `src/lib/validations/session-history.ts`: `renameSessionSchema` (id, trimmed name 1–`SESSION_NAME_MAX`, `expectedName`), `sessionIdSchema`.
- Service `src/server/session-history.ts`: `renameSession`, `deleteSession`, `restartSession`.
- Actions `src/actions/session-history.ts`: `renameSessionAction`, `deleteSessionAction`, `restartSessionAction`. All of them go through `requireActiveUser`, Zod and the rate limit.
- New rate-limit bucket `session-manage` (60 / h).
- UI `src/components/sessions/history/`: `HistoryCardActions`, `RestartSessionDialog`, `RenameSessionDialog`, `DeleteSessionDialog`.
- Vitest:
  - `tests/sessions/history-manage.test.ts` (pure rules);
  - `tests/actions/session-history.test.ts`: invalid input refused before the services, active session and rate limit checked, refusals mapped to their French messages, thrown errors turned into the generic message, restart redirect target.
- `npm run session-history:check` extended: rename + dedupe, empty name refused, stale name refused, rename of a locked session, delete own, another student's id refused, stats kept after delete, "Mes erreurs" pool shrinks after delete, restart count / order / cases whole / shuffle by units, `retry_of_id`, locked restart refused, restart with every question deleted refused, deleting the old session leaves the retry with `retry_of_id = NULL`. Cleaned up afterwards.
- Browser: one path at 375px (rename → delete) and one on desktop (nouvelle tentative → player at question 1).

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| R1 | Reprendre keeps its text, the other 3 are icon-only (vs all 4 icon-only) | tiny | yes (the main action stays obvious; all icons = 4 same-looking buttons) |
| R2 | Nouvelle tentative **creates a new session** and keeps the old one (vs erasing the answers of the same session) | small | yes (keeps the history and the score; erasing in place loses it) |
| R3 | Rename: empty name refused (vs empty = generated name back) | tiny | yes |
| R4 | `retry_of_id` migration + "2ème tentative" tag | tiny | yes (part 3 needs it to compare attempts) |
| R5 | In the Nouvelle tentative dialog, a choice "Toutes les questions / Seulement mes erreurs (n) / Seulement les questions marquées ⚑ (n)" | small | no for now (keeps the dialog a plain yes / no, as asked; easy to add later) |
| R6 | Soft delete with a 5 s "Annuler" toast instead of the alert | medium (migration + every session query) | no |
| R7 | Bulk select and delete several sessions | small | no (not asked) |
| R8 | Change mode / time limit / shuffle in the rename dialog while unanswered | small | no (owner: name only) |
