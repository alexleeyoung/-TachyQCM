# Anciennes sessions par examen Part 2: Card actions

Roadmap and shared rules: @context/features/exam-session-history-roadmap.md. Same as @context/features/session-history-2-spec.md. Needs part 1. No migration (`retry_of_id` exists since QCM part 2).

## 1. What already works

`renameSession`, `deleteSession` and `restartSession` (`src/server/session-history.ts`) don't look at the mode: they check owner + faculty, and the restart already copies the `SessionExam` rows and keeps the question order. This part is mostly wiring and checks.

## 2. The action row

Same `HistoryCardActions` on the exam cards: main button, then Nouvelle tentative, Renommer, Supprimer (and Statistiques once part 3 ships), same tooltips, same `aria-label`s, same dialogs (`HistoryDialog`: AlertDialog / Dialog from 768px, drawer below), same optimistic rename / remove and toasts.

## 3. Differences for exams

- **Nouvelle tentative**: the dialog text names the exams ("Recommencer « Cardio P2 2024 » ? 2 examens · 48 questions"). The new session keeps the exams in the same order, never shuffles, keeps the mode and time limit, name deduped ("… (2)"), "2ème tentative" tag, and opens the player at question 1. Questions unpublished since are dropped; if none are left: "Aucune question à refaire".
- **Supprimer**: same text from `deleteSummary`, plus one line: "Ta progression sur ces examens dans le catalogue (En cours / score) sera recalculée sans cette session." (`getExamProgress` reads every session, so it changes by itself.)
- **Renommer**: unchanged.
- Locked session: rename and delete allowed, restart dimmed with its reason ("Année verrouillée : renouvelle ton abonnement").

## 4. Tests

- Vitest: `deleteSummary` / `restartSummary` with an exam session (labels, counts).
- `npm run exam-session-history:check` extended: rename + dedupe, stale name refused, delete (the exam's "Mes erreurs" / progress no longer counts it, course stats kept), restart (same exams and `SessionExam` rows, same order, `retry_of_id`, attempt count, locked refused, all questions removed → empty), another student / another faculty refused. `session-history:check` still passes.
- Browser: restart and delete at 375px, rename on desktop.

## Choose what to build

| # | Item | Effort | Recommended |
|---|---|---|---|
| R1 | The action row and dialogs on exam cards (§2) | tiny | yes |
| R2 | Exam texts in the restart and delete dialogs (§3) | tiny | yes |
| R3 | "Refaire mes erreurs" from the card (the catalog's mistakes session, for a single-exam session) | small | optional (part 3's "Refaire ces n questions" covers it) |
