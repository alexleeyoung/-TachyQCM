# Session player – Clinical case view

Needs: session player (2026-12-03), admin part 6 (cases). References: @context/screenshot/cas clinique.PNG, @context/screenshot/cas clinique 2.PNG.

Today a clinical case is played like standalone questions: one question per screen, with the case statement in a collapsible `ClinicalCaseCard` above it. Students lose the case context while moving from question to question, and they can't see all the questions of the case together, as on the printed exam.

This feature turns a clinical case into **one screen**: the case statement is the main content, its questions are listed below as **Question 1, Question 2, …** rows that open like an accordion (statement + options inside), and in practice mode one **"Voir les réponses"** button corrects the whole case at once, with each explanation under its own question.

## 1. Case screen

When the current position belongs to a case, the player shows `ClinicalCaseView` instead of `QuestionCard`:

```
┌──────────────────────────────────────────────┐
│ 🩺 Cas clinique 2 · Cardio 2024 P2 · Externat │
│ 6 questions · 2 répondues                     │
│                                               │
│ Patiente de 32 ans, … (statement, full text)  │
│ [image if any]                                │
├──────────────────────────────────────────────┤
│ ● Question 1   QCM · Rétrécissement mitral  ⌄ │
├──────────────────────────────────────────────┤
│ ✓ Question 2   QCS                          ⌃ │
│   55. Quels éléments font partie de … ?       │
│   ( A ) Claquement d'ouverture mitral.        │
│   ( B ) …                                     │
│   [after correction: explanation here]        │
├──────────────────────────────────────────────┤
│ ○ Question 3   QROC                         ⌄ │
│ …                                             │
├──────────────────────────────────────────────┤
│  4 / 6 répondues        [ Voir les réponses ] │
└──────────────────────────────────────────────┘
```

- **Statement card** (top): "Cas clinique N" eyebrow in the case color, exam label, question count and answered count, full statement (text size A− / A+ applies), image with the existing `ImageViewer` zoom. Never collapsed on desktop. On mobile it can be collapsed to one line and becomes sticky under the top bar while the student scrolls through the questions (current `ClinicalCaseCard` behavior, moved here).
- **Question rows** (accordion, several may be open at once): each header shows "Question N" (N = index in the case, the session number in small text: "· 12/80"), type badge, course, a status dot (not answered / answered / correct ✓ / wrong ✗ / à auto-évaluer), and the flag icon when flagged. The body is the current question content: statement, image, options (`OptionItem`, cross-out by long press kept), QROC field, confidence picker.
- **Opened by default**: the question in `?q=` (from the map, "Reprendre" or a link); otherwise the first unanswered one. When all are answered, none (review: all, see §3).
- **Auto-advance** (C4): after picking an answer in a QCS, the next unanswered question opens (the current one stays open, scrolled into view smoothly; reduced motion: no scroll animation). QCM / QROC don't auto-advance (several choices / typing).
- **Per-question actions** in a ⋮ menu in each row header: Flag, Favori, Note, Signaler. The top bar's flag / favorite / note / report buttons act on the **last opened** question of the case (C5).
- **Footer of the case**: "x / n répondues" and the main button (see §2 / §3). On mobile it is the existing sticky `PlayerNavMobile` with the case's button.

## 2. Practice mode (Entraînement)

- Answers are **local** until the student clicks **"Voir les réponses"** (no per-question Valider inside a case).
- The button is enabled once at least one question is answered. When some are still unanswered, a confirmation: "2 questions sans réponse seront comptées fausses. Voir les réponses quand même ?" (C3).
- One server call corrects the whole case (§5). Then every row shows its correction in place: options animate green / red / outlined green, the option percentages (≥ 20 answers, existing rule), and the **`CorrectionPanel` (explanation) at the bottom of its own question**. All rows open after the correction so the student reads the case top to bottom; a summary appears under the statement: "Cas corrigé · 4 / 6 justes".
- QROC questions: after "Voir les réponses" the model answer shows under the QROC, with its "Je l'avais / Je ne l'avais pas" self-assessment; the case summary counts them once assessed.
- Once corrected, answers are locked (same rule as today, `canEdit`).
- Resume: questions corrected in an earlier visit (or in the old flow) show their correction; "Voir les réponses" corrects the others only.

## 3. Exam mode and review

- **Exam** (timer running): same screen, no correction, answers changeable until the end. Answers are saved when the student leaves the case (next / previous / map), when a row is collapsed after a change, and every 30 s while dirty (C6), through the existing `saveExamAnswerAction` / `submitQrocAction` per question. The main button is "Enregistrer et continuer" (next case or question), or "Terminer l'examen" on the last item.
- **Review** (session completed): all rows open, each with its correction and explanation under it, like the second screenshot; the case summary "4 / 6 justes".
- The "Revoir mes erreurs" filter (`WRONG`) opens only the wrong questions of the case.

## 4. Navigation

- A case counts as **one step**: "Question suivante" from a case goes to the first position after it; "Précédente" from the next item goes back to the case (opened on its last question). Swipe follows the same rule.
- Top bar progress: "Cas clinique · Q 12–17 / 80" while on a case; the progress bar keeps counting questions.
- `?q=` keeps the session position of the opened row (so a refresh reopens it); `lastPosition` saved the same way.
- Question map: unchanged cells (one per question, already grouped by case); clicking any cell of a case opens the case screen with that row open.
- Keyboard (desktop): `1`–`9` open / close the row with that number; `A`–`E` toggle options of the **last opened** row; `Enter` = the case's main button ("Voir les réponses" / "Enregistrer et continuer"); `→` / `←` next / previous step; `F` flags the last opened row. The shortcuts dialog lists the case keys.
- Accessibility: rows are buttons with `aria-expanded` / `aria-controls`; the announcement after correction: "Cas corrigé : 4 réponses justes sur 6".

## 5. Server

- New `submitCaseAnswersAction({ sessionId, caseId, answers: [{ questionId, selected, eliminated, confidence, text, timeSpentSec }] })` (Zod: 1–20 answers, unique ids):
  - checks the session (owner, active session, not completed, practice timing, accessible year), that every question belongs to this session **and** to this case, and skips questions already answered (no double count).
  - grades with the shared `gradeAnswer`; unanswered QCM / QCS sent as empty count wrong (C3); QROC returns the model answer and stays `pending` until self-assessed (existing `selfAssessQrocAction`).
  - one transaction: every `SessionQuestion`, `UserCourseStat` per course, `StudySession.correctCount` and `lastPosition` (one round trip instead of n).
  - returns the corrections (correct labels, explanation, answer text, option stats) for all questions at once. Never before the case is submitted (same rule as today: nothing about the correction is sent with the questions).
  - rate limit: the existing player bucket, counted once per case.
- Time spent: each row measures the time it is open (the existing question timer keyed by position); questions never opened get an equal share of the case time.
- Same `requireActiveUser` / `assertActiveSession` guard as other writing actions.

## 6. Architecture

- `src/components/sessions/player/ClinicalCaseView.tsx` (screen), `CaseStatementCard.tsx` (replaces `ClinicalCaseCard` in the player), `CaseQuestionItem.tsx` (accordion row: reuses `OptionItem`, `QrocAnswer`, `ConfidencePicker`, `CorrectionPanel`), `CaseSummary.tsx`.
- Extract the inside of `QuestionCard` (statement, options, QROC, correction) into `QuestionBody` so the standalone card and the case rows share it.
- Pure logic in `src/lib/sessions/case-view.ts` (tested): `caseBlocks(map)` (steps = standalone positions or whole cases), `nextStep` / `prevStep`, `defaultOpenRows`, `caseProgress`, `caseScore`, `unansweredInCase`, `caseKeyAction`.
- `player-state.ts`: new actions `openRows` (open / close rows), `caseCorrected` (many corrections at once); `canEdit` unchanged.
- `use-player.ts`: `validateCase(caseId)`, exam save of every dirty row of the case when leaving it; block loading already never splits a case (`blockRange`).
- The admin editor's student preview (`StudentPreview`) and the review / report screens keep `QuestionCard` + the case card for now (out of scope; C8).
- Tests: `tests/sessions/case-view.test.ts` (steps, next / prev around cases, open rows, scores, keys). `npm run player:check` extended: a case submitted in one call (all rows graded once, stats incremented once, second call refused / no double count, another case's question refused, exam timing refused for the batch action).

## Acceptance checks

- [ ] A case shows its statement once at the top and its questions as rows "Question 1 … N".
- [ ] Rows open and close; answers kept when a row is closed.
- [ ] Practice: "Voir les réponses" corrects the whole case in one call; each explanation is under its question.
- [ ] Exam: no correction until the end, answers saved when leaving the case; review shows everything open with corrections.
- [ ] Next / previous / swipe / map treat the case as one step; refresh reopens the same row.
- [ ] Standalone questions unchanged.
- [ ] 375px and desktop checked; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| C1 | Case screen: statement on top, accordion rows, case as one step in navigation (§1, §4) | medium | **yes** |
| C2 | Practice "Voir les réponses" for the whole case, explanations under each question, batch server action (§2, §5) | medium | **yes** |
| C3 | Unanswered questions counted wrong after a confirmation (else: button disabled until all are answered) | small | **yes** |
| C4 | Auto-open the next unanswered question after a QCS answer | small | yes |
| C5 | ⋮ menu per row (flag, favorite, note, report); top bar acts on the last opened row | small | **yes** |
| C6 | Exam: autosave every 30 s while a case has unsaved answers | small | yes |
| C7 | Case score history: "Cas déjà fait · 4/6 la dernière fois" on the statement card | small | optional |
| C8 | Same case layout in the admin preview and the reports inbox | small | optional (later) |
| C9 | "Mode cas" option at creation: keep today's one-question-per-screen flow for students who prefer it | small | no |
