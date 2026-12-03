# Session Player Spec

## Overview

Build the **session player** at **`/sessions/[id]`**: the page where a student answers the questions of a session they created (today a temporary "Session créée" page). It is **functional**: real data from Neon, grading on the server, answers saved, stats updated, resume where the student stopped, practice and exam timing, and a review mode once the session is finished.

Inspiration: @context/screenshot/website-qcms-ui.PNG and @context/screenshot/website-qcms2-ui.PNG. Keep their structure (question card, lettered options, correction box, question map, progress bar, timer, "Passer pour l'instant") and improve on it with the ideas listed below. Use our existing design: tokens in `globals.css`, the card and badge styles, the question-type colors (`src/lib/constants/question-types.ts`), `eyebrow`, `animate-rise-in`, light and dark mode. All UI text is in **French**.

> ⚠️ **Check the latest docs before coding** (Context7 or `node_modules/next/dist/docs`): Next 16 route groups and layouts, Server Actions, `useOptimistic` / `useTransition`, `"use cache"` + `cacheLife` / `cacheTag`, `params` under Cache Components; Prisma 7 `$queryRaw` and interactive transactions; shadcn `alert-dialog`, `dialog`, `textarea`, `kbd`, `popover`, `drawer`.

## Owner decisions (2026-12-03: all recommendations in bold approved)

| # | Question | Proposal |
| - | -------- | -------- |
| P1 | Can a practice answer be changed after "Valider"? | **No.** The correction is shown at once, so changing it would only inflate the stats. |
| P2 | Can an exam answer be changed before the end? | **Yes**, until "Terminer l'examen" or the timer runs out, like on paper. |
| P3 | What happens when the exam timer reaches 0? | **The session is finished automatically**; answers already saved count, the rest stays unanswered. |
| P4 | Where does the student land after finishing? | **Review mode of the same page** (score card + every correction). A full results page with charts is the next feature. |
| P5 | Are crossed-out options saved? | **Yes**, on the `SessionQuestion` row, so they come back on resume and on another device. |
| P6 | Text size (A− / A+) | **Saved on the device only** (localStorage), no database column. |
| P7 | Per-option statistics ("68 % ont choisi B") | **Shown after answering only, when at least 20 students answered the question.** |

---

## Page layout

### Focused layout (no dashboard sidebar)

The player gets its own route group and layout, without the sidebar or the bottom nav: one question at a time, no distractions.

- New group `src/app/(player)/sessions/[id]/` with `layout.tsx`, `page.tsx`, `loading.tsx`, `not-found.tsx`, `error.tsx`. Delete the temporary `(student)/sessions/[id]/page.tsx`. `/sessions/new/qcm` stays in `(student)`. Verify in the docs that two route groups can share the `sessions` segment (static `new` wins over `[id]`).
- Same root providers (theme, tooltip, toaster). The proxy already requires login.

### Desktop (≥ 1024px)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ ← Quitter   Cardiologie · HTA + 2 cours        12 / 80      ⏱ 18:42   ⚑   ⋯          │
│ ▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  15 %    │
├────────────────────────────────────────────────────────┬─────────────────────────────┤
│ QUESTION 12 / 80   [QCM] Externat Alger · 2024 · P2    │ Questions          [Toutes▾]│
│                                                        │ [Toutes|Non rép.|⚑|Erreurs] │
│ ┌ CAS CLINIQUE · Question 2 / 4 ───────────── ▴ ┐      │  ✓  ✓  ✗  4  5  6           │
│ │ Patient de 62 ans, HTA connue…   [ECG ▣]     │      │  ⌐7  8  9¬ 10 11 12         │
│ └───────────────────────────────────────────────┘      │  …                          │
│                                                        │ ● Actuelle ● Juste ● Fausse │
│ Concernant l'insuffisance cardiaque gauche :           │ ○ Non répondue  ▪ Signalée  │
│ Plusieurs réponses possibles                           │ ─────────────────────────── │
│ ┌ A │ Dyspnée d'effort                         ✓ ┐     │ Temps estimé restant ~16 min│
│ ┌ B │ Turgescence jugulaire                    ✗ ┐     │                             │
│ ┌ C │ Orthopnée                  Bonne réponse ◯ ┐     │ Entraînement · 3ème année   │
│ ┌ D │ ~~Œdèmes des membres inférieurs~~          ┐     │ Raccourcis ⌨                │
│                                                        │                             │
│ ┌ ✗ Réponse incorrecte · 2 bonnes réponses sur 3 ┐     │                             │
│ │ Explication…                                   │     │                             │
│ │ Signaler une erreur · Ma note                  │     │                             │
│ └────────────────────────────────────────────────┘     │                             │
│ ← Précédent         Passer →      [ Question suivante → ]                            │
└────────────────────────────────────────────────────────┴─────────────────────────────┘
```

- Question column with a comfortable reading width (~720px), sticky right panel (question map + session info).

### Tablet (768–1023px)

Full-width question; the question map opens in a right `Sheet` from a "Questions" button in the top bar.

### Mobile (< 768px, designed at 375px first)

- Slim top bar (Quitter, "12 / 80", timer in exam mode, flag, ⋯) and progress bar.
- **Sticky bottom action bar** with safe-area insets: `‹` Précédent · **Valider / Suivant** · `▦` Questions. The map opens in a bottom `Drawer`.
- **Swipe** left / right to change question (not while typing, not while the image viewer is open, ignored when the movement is mostly vertical).
- No horizontal scroll at 320px.

---

## 1. Loading the session

Service `getPlayerData(userId, sessionId)` in `src/server/player.ts`:

1. The session must belong to the user, otherwise **404** (never reveal that it exists).
2. **Locked** when `studyYearId` is not in `getAccessibleStudyYearIds(user)` → a calm locked screen (lock icon, "Ton accès à la 3ème année a expiré", "Renouveler" → `/subscription`, "Tableau de bord"). Computed, never stored.
3. Sets `startedAt` on the first opening (one `updateMany` where `startedAt` is null, so two tabs can't overwrite it).
4. Returns:
   - session: id, name, mode, timing, timeLimitMinutes, startedAt, completedAt, questionsCount, lastPosition, year (name, slug);
   - the **map**: for every `SessionQuestion` in `position` order: position, questionId, kind (QCM / QCS / QROC, plus clinicalCaseId), answered, flagged, and `isCorrect` **only** if the correction may be shown (practice answered, or session completed);
   - the **content of a first block** of questions around `lastPosition` (see "Loading the questions").
5. The player opens at `lastPosition` (**resume**). If the session is completed, it opens in **review mode** at question 1.

### Loading the questions

- Content is loaded **by blocks of 20 positions** (`getQuestionBlockAction(sessionId, fromPosition)`), cached in the client; the next block is prefetched when the student reaches the last 5 questions of a block. A clinical case is never split: its block is extended to its last question.
- Per question, explicit `select`s only: statement, imageUrl, questionType, options (label + text, by label), source (name, kind), exam (examYear, period), course name, clinical case (id, position, statement, imageUrl), favorite yes/no, the student's note, and the student's saved answer (selected options, answer text, crossed-out options, confidence, flagged).
- **Never** `isCorrect`, `explanation` or `answerText` before the question may be corrected. When it may (practice answered, or session completed), the block includes the `Correction` (see 3).

## 2. Question card

- Eyebrow: "QUESTION 12 / 80", type badge in the type color, source chip "Externat Alger · 2024 · P2", course name in muted text.
- Hint under the statement: QCM "Plusieurs réponses possibles", QCS "Une seule réponse", QROC "Réponse courte".
- Optional image: thumbnail with a zoom icon that opens the **image viewer** (6).
- Text size from the A− / A+ setting (P6): 3 steps, applied to the statement, options and explanation.
- Entrance animation when the question changes (150–200 ms, `motion-safe:` only); focus moves to the question title for screen readers.

### Options A–E (QCM, QCS)

- Large tap targets (≥ 48px), letter tile, text, checkbox look (QCM) or radio look (QCS). QCS: picking another option replaces the choice.
- **Cross out an option** (P5): long-press on mobile, right-click or the small `⊘` button on hover/focus on desktop. A crossed-out option is dimmed and struck through and can't be selected (crossing out a selected option unselects it). Saved with `saveDraftAction` (debounced 500 ms). Allowed until the question is corrected.
- **Confidence** (optional, one tap, never blocking): after the first selection, three small chips under the options: "Sûr" · "Hésitant" · "Au hasard". Saved with the answer.

### QROC

1. `Textarea` (max 2000 characters, counter) → **"Voir la réponse"** (disabled while empty).
2. The server saves the text and returns the **model answer** and explanation; the textarea becomes read-only.
3. Self-assessment buttons: **"J'avais juste"** / **"J'avais faux"** → sets `isCorrect` and updates the stats. Until then the question shows "À auto-évaluer" in the map (neutral color with a dot).
4. In exam mode, step 2 only saves the text; the model answer and self-assessment come in review mode.

## 3. Answering and correction (practice mode)

- **"Valider"** is disabled until an option is selected. Shortcut `Enter`.
- Server Action `submitAnswerAction({ sessionId, questionId, selected, confidence, timeSpentSec })` → service `submitAnswer` (`src/server/answers.ts`), overview Business Rule 5:
  1. Zod; the session belongs to the user, its year is accessible, it is not completed, timing is PRACTICE, the question is in the session; labels exist on that question; QCS has exactly one; crossed-out labels can't be selected.
  2. Already answered (P1) → returns the stored correction without changing anything (idempotent, safe on double tap and slow networks).
  3. Grade on the server with **one shared pure function** `gradeAnswer(type, correctLabels, selected)` in `src/lib/sessions/grading.ts` (QCS: the one selected is correct; QCM: selected set **equals** correct set; QROC: self-assessed). Make the demo seed (`prisma/seed-demo/sessions.ts`) use it too.
  4. One transaction: update `SessionQuestion` (`selectedOptions`, `isCorrect`, `answeredAt`, `timeSpentSec`, `confidence`) with a `where answeredAt IS NULL` claim, so two concurrent submits grade once; increment `UserCourseStat` (upsert); update `StudySession.lastPosition` and `correctCount`.
  5. Returns the `Correction`: correct labels, isCorrect, explanation (or null), counts "found / total correct", option statistics (8).
- **Reveal** (animated 150–200 ms, `motion-safe:` only), with icons and text, never color alone (WCAG AA in light and dark):
  - selected and correct → solid green, check icon;
  - selected and wrong → red, ✗ icon;
  - correct but not selected → **green outline + "Bonne réponse" tag**;
  - not selected and wrong → neutral, dimmed.
- **Correction panel** below the options:
  - title by result: "Bonne réponse !" (green) / "Réponse incorrecte" (red);
  - detail: "2 bonnes réponses sur 3 trouvées · 1 option fausse cochée" (QCM);
  - when the student was "Sûr" and wrong: a small note "Tu étais sûr·e : à revoir en priorité";
  - the explanation, or the empty state "Pas encore d'explication pour cette question";
  - links "Signaler une erreur" and "Ma note" (9).
- An `aria-live="polite"` region announces "Réponse correcte" / "Réponse incorrecte, bonnes réponses : A, C, D".
- The primary button becomes **"Question suivante →"** (last question: "Terminer la session").
- **Time spent**: the client counts the seconds the question was visible and the tab focused (pauses when hidden), capped at 30 min, sent with the answer.

### Navigation

- **Précédent** / **Suivant** and **"Passer pour l'instant"** (goes to the next question without answering). Moving saves `lastPosition` (debounced 1 s, `updateLastPositionAction`), plus one immediate save when the tab becomes hidden (`visibilitychange`).
- Position in the URL (`?q=12`, `replaceState`) so refresh keeps the place; `lastPosition` stays the source for resume.
- On a clinical case, Suivant goes to the next question of the case.

## 4. Exam mode (`timing = EXAM`)

- **Timer** chip in the top bar, counting down from `startedAt + timeLimitMinutes` (server time: the page sends the server's `now` and the client keeps the offset). Amber under 5 min, red and pulsing (motion-safe) under 1 min, with an `aria-live` warning at 5 and 1 min ("Plus que 5 minutes").
- No correction during the exam. Selecting an option and pressing **"Enregistrer et continuer"** saves it with `saveExamAnswerAction` (graded on the server and stored, but **never returned**); the answer can be changed until the end (P2). No per-option stats, no explanation, no "Bonne réponse".
- The map shows answered questions in a **neutral** fill (no green / red).
- **"Terminer l'examen"** (top bar and last question) opens a summary `AlertDialog`: answered / unanswered / flagged, the unanswered and flagged numbers as buttons to jump there, "Continuer l'examen" / "Terminer".
- **Time up** (P3): the client calls `finishSessionAction`; the server also refuses answers saved after the deadline (+ 30 s grace) and finishes the session on the next request if the client never did.
- `finishSession` (one transaction, idempotent with a `where completedAt IS NULL` claim): sets `completedAt`, recomputes `correctCount`, updates `UserCourseStat` for every answered graded question (exam answers count in the stats only at the end), keeps unanswered questions unanswered.

## 5. Finishing and review mode

- Practice: "Terminer la session" on the last question, or in the ⋯ menu at any time. If questions are unanswered, an `AlertDialog` lists them ("12 questions non répondues") with "Y aller" / "Terminer quand même". Same `finishSession`.
- After finishing (P4), the page shows **review mode**:
  - a **score card** at the top: "38 / 50 · 76 %", correct / wrong / unanswered / to self-assess counts, time spent, "Revoir mes erreurs" (filters the map to Erreurs), "Tableau de bord", "Nouvelle session";
  - every question read-only with its full correction, the student's answer, confidence and option statistics;
  - QROC answered in exam mode can be self-assessed here (the score updates);
  - map filters work the same.
- The dashboard's "Reprendre" list already hides completed sessions.

## 6. Image viewer

- `Dialog` full screen with the image (statement or clinical case), dark backdrop, close button and `Esc`.
- Zoom: pinch on touch screens, wheel / `+` `−` buttons on desktop, double-tap / double-click toggles 1× ↔ 2×, drag to pan when zoomed. Implemented with pointer events and CSS transforms (no new dependency), reduced motion respected.
- Images use `next/image` where the source host is configured; alt text "Image de la question 12".

## 7. Clinical cases

- The case statement is its own card above its questions: pink accent (`--color-cas-clinique`), eyebrow "CAS CLINIQUE", optional image, sub-stepper **"Question 2 / 4 du cas"** with dots.
- Collapsible (`Collapsible`); open on the case's first question, collapsed afterwards to a one-line summary that expands on tap. On mobile, the collapsed summary is **sticky** under the top bar.
- In the question map, the cells of one case are **grouped** (shared tinted background and a bracket), with the case number in a tooltip.

## 8. Option statistics (P7)

- After the question is corrected: under each option, a thin bar and "68 % ont choisi cette option".
- Computed from every **answered** `SessionQuestion` of that question across all users (unnest `selected_options`), only when at least **20** answers exist; otherwise nothing is shown.
- `getOptionStats(questionId)` with `"use cache"`, `cacheLife("hours")`, `cacheTag("option-stats")`; scripts pass a non-cached loader, like `getYearModules`.
- Aggregated numbers only, never who answered what.

## 9. Flag, favorite, note, report (⋯ menu and top bar)

- **Flag** (`⚑`, shortcut `F`): `toggleFlagAction`, optimistic (`useOptimistic`), filled amber when on, toast "Question signalée pour révision" / "Signalement retiré". Allowed in every mode, also in review.
- ⋯ menu (`DropdownMenu`):
  - **Ajouter aux favoris / Retirer des favoris** → `Favorite` row, optimistic, toast;
  - **Ma note** → `Dialog` with a `Textarea` (max 2000), saved in `QuestionNote` (empty text deletes the note); a small note icon on the card when one exists;
  - **Signaler une erreur** → `Dialog`: reason (`ReportReason`: Mauvaise réponse, Faute de frappe, Obsolète, Image manquante, Autre) + optional message (max 1000) → `QuestionReport` (`OPEN`); one open report per user and question (refused with a friendly message otherwise); rate limit bucket `report` 10 per hour;
  - **Taille du texte** A− / A+ (P6);
  - **Raccourcis clavier** (desktop);
  - **Terminer la session**.
- Favorite, note and report stay available in exam mode: they reveal nothing about the correction.

## 10. Question map

- Grid of numbered cells: 6 per row in the desktop panel, 8 in the sheet / drawer; `ScrollArea` for long sessions; the current cell is scrolled into view.
- States: current (primary fill), correct (green + check), wrong (red + ✗), answered in exam mode (neutral fill), to self-assess (neutral + dot), unanswered (outline), flagged (amber corner mark). Each cell has an `aria-label` ("Question 7, fausse, signalée").
- Filter tabs (`ToggleGroup`): **Toutes · Non répondues · Signalées · Erreurs** (Erreurs hidden in exam mode before the end), each with its count. A filter with 0 shows a short empty text.
- Legend under the grid.
- Footer: **"Temps estimé restant ~ 16 min"** = unanswered questions × the student's average time in this session (default 1.5 min per question, 3 min per clinical-case question until 3 answers exist).
- Clicking a cell jumps there and closes the sheet / drawer. Shortcut `M` opens it.

## 11. Keyboard shortcuts (desktop)

| Key | Action |
| --- | ------ |
| `A`–`E` | Select / unselect an option |
| `Shift` + `A`–`E` | Cross out an option |
| `1` `2` `3` | Confidence Sûr / Hésitant / Au hasard |
| `Enter` | Valider, then question suivante |
| `←` `→` | Précédent / Suivant |
| `F` | Flag |
| `M` | Question map |
| `?` | Shortcuts popover |

- Disabled while a text field, dialog or menu has focus. `Kbd` hints in tooltips and in a "Raccourcis" `Popover`.
- One hook `usePlayerShortcuts` with a pure key → action mapping (unit-tested).

## 12. Quitting

- "← Quitter" opens an `AlertDialog`: "Quitter la session ? Tes réponses sont enregistrées, tu pourras reprendre à la question 12." → saves `lastPosition` and goes to `/dashboard?year=…`.
- In exam mode the text adds "Le chronomètre continue de tourner."

---

## Data model changes (one migration)

```prisma
enum Confidence {
  SURE
  UNSURE
  GUESS
}

model SessionQuestion {
  // …existing fields
  eliminatedOptions String[]    @default([]) @map("eliminated_options") // crossed-out labels (P5)
  confidence        Confidence?
}
```

- `npx prisma migrate dev --create-only --name session_player`, check the SQL, apply on the **dev branch** only. If the CLI can't reach the dev host again, give the owner the SQL and the `_prisma_migrations` row to run in the Neon SQL editor, as for the receipts migration. Production gets it with the deploy.
- Possibly one index for option stats: `session_questions(question_id) WHERE answered_at IS NOT NULL` if `EXPLAIN` shows the existing `question_id` index isn't enough.
- No change to `StudySession`: `startedAt`, `completedAt`, `lastPosition`, `correctCount`, `timeLimitMinutes` already exist.
- Update the overview (schema section, Features B "Session options", Business Rule 5) with this feature.

## Architecture

- **Route**: `src/app/(player)/sessions/[id]/` (`layout.tsx`, `page.tsx` server component in `<Suspense>`, `loading.tsx` player skeleton, `not-found.tsx`, `error.tsx` with `retry()`).
- **Services** (`server-only`, explicit `select`s): `src/server/player.ts` (`getPlayerData`, `getQuestionBlock`, `updateLastPosition`, `finishSession`), `src/server/answers.ts` (`submitAnswer`, `saveExamAnswer`, `revealQroc`, `selfAssessQroc`, `saveDraft`, `toggleFlag`), `src/server/question-extras.ts` (favorite, note, report, `getOptionStats`). One shared guard `loadOwnedSession(userId, sessionId)` (ownership, accessible year, completed, exam deadline).
- **Actions**: `src/actions/player.ts`, Zod schemas in `src/lib/validations/player.ts`, `{ success, data, error }` pattern, French error messages through toasts. Rate limit bucket `answer` 600 per hour per user (stops scripts, never a real student).
- **Pure logic** in `src/lib/sessions/` with Vitest tests: `grading.ts`, `reveal.ts` (option state from selection + correction), `map.ts` (cell states, filters, case groups), `time.ts` (remaining exam time, estimated time, format `mm:ss`), `shortcuts.ts`, `swipe.ts` (threshold and direction).
- **Client** in `src/components/session/`: `SessionPlayer` (state with `useReducer`: current position, block cache, drafts), `PlayerTopBar`, `ExamTimer`, `PlayerProgress`, `QuestionCard`, `OptionList`, `OptionItem`, `ConfidencePicker`, `QrocAnswer`, `CorrectionPanel`, `OptionStatsBar`, `ClinicalCaseCard`, `ImageViewer`, `QuestionMap`, `QuestionMapPanel` / `QuestionMapSheet`, `PlayerActionBar`, `FinishDialog`, `QuitDialog`, `NoteDialog`, `ReportDialog`, `ShortcutsPopover`, `ReviewScoreCard`, `LockedSession`, `PlayerSkeleton`. Hooks: `usePlayerShortcuts`, `useSwipe`, `useQuestionTimer`, `useTextSize`.
- **shadcn to add**: `alert-dialog`, `dialog`, `textarea`, `kbd`, `popover` (others are installed: card, button, badge, progress, tooltip, sheet, drawer, dropdown-menu, scroll-area, toggle-group, collapsible, separator, skeleton).
- Reuse `Spinner`, `Button loading`, `PendingProvider` patterns from the loading-states feature; skeleton of the player in `loading.tsx`.
- Dashboard "Reprendre" links already point to `/sessions/[id]`: nothing to change there.

## Accessibility

- Options are real buttons with `role="checkbox"` (QCM) / `role="radio"` in a `radiogroup` (QCS), `aria-checked`, `aria-disabled` when crossed out, a visible focus ring.
- Result announced in an `aria-live` region; timer warnings announced; focus moved to the question on navigation.
- All motion behind `motion-safe:`; colors never the only signal; AA contrast in light and dark.

## Check script

`script/check-player.ts` (`npm run player:check`, `tsx --conditions=react-server`) against the dev database with a temporary session (deleted at the end):

- a question block never contains `isCorrect`, `explanation` or `answerText` before correction;
- grading: QCS, QCM all-or-nothing, QROC self-assessment; stats and `correctCount` updated once even with two concurrent submits;
- practice answer can't be changed; exam answer can, until the end; nothing after the deadline + grace;
- `finishSession` twice → one completion, stats counted once;
- another user's session → not found; locked year → locked;
- option stats hidden under 20 answers;
- crossed-out options and confidence saved and returned on resume.

## Acceptance checks

- [ ] `/sessions/[id]` opens at `lastPosition`, without the dashboard sidebar; refresh keeps the question (`?q=`).
- [ ] Another user's session → 404; expired year → locked screen with "Renouveler".
- [ ] Practice: Valider → green / red / "Bonne réponse" outline, "2 bonnes réponses sur 3", explanation or empty state; answer locked afterwards.
- [ ] QROC: text → model answer → self-assessment → stats updated.
- [ ] Clinical case card, sub-stepper, collapse, sticky on mobile; cases grouped in the map.
- [ ] Cross out, confidence, flag, favorite, note, report all saved and back after reload.
- [ ] Option stats shown only after answering and only with ≥ 20 answers.
- [ ] Exam: timer from server time, warnings at 5 and 1 min, no correction, neutral map, finish dialog, auto-finish at 0.
- [ ] Review mode after finishing: score card, every correction, "Revoir mes erreurs".
- [ ] Map filters and counts; estimated time remaining.
- [ ] Shortcuts work and stop while typing; swipe on mobile; image viewer zoom and pan.
- [ ] Text size A− / A+ kept on the device.
- [ ] 375px, 768px, 1280px, light and dark; no horizontal scroll at 320px; reduced motion respected.
- [ ] `npm run lint`, `npm test`, `npm run build`, `npm run player:check` pass.

## Out of scope (later)

- Full **results page** (charts by course and module, time per question, comparison with other students).
- **Retry wrong answers** (one click creates a session from the wrong questions; overview Features B).
- **Session by exam** builder and the `/sessions` list.
- Spaced-repetition review queue, offline sessions (PWA), challenge a friend.
- Admin side of reports (inbox) and AI explanations.
- Pausing an exam timer.
