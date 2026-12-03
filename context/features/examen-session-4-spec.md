# Session par examen – Part 4: My progress per exam and extras

Needs Parts 1–3. This part makes the catalog personal: the student sees at a glance which exams they have done, how well, and what to do next.

The items below are proposals. **Pick the ones you want** (keep / drop each row in the table at the end) before this part starts.

## 1. Progress per exam (the core of Part 4)

New `getExamProgress(userId, yearId)` in `src/server/sessions.ts` (per user, **not cached**), **one grouped `$queryRaw`** over the student's `SessionQuestion` rows joined to `questions.exam_id`:

```ts
interface ExamProgress {
  examId: string;
  answered: number;      // distinct questions of the exam answered at least once (any session, BY_QCM included)
  correct: number;       // distinct questions whose LATEST answer is correct
  lastAnsweredAt: string | null;
  openSessionId: string | null; // latest unfinished BY_EXAM session whose exam set is exactly this exam
}
```

Status on each card, from `answered / questionCount`:

| Status | Rule | Card |
| ------ | ---- | ---- |
| **Jamais fait** | 0 answered | no badge |
| **En cours** | some answered, and an unfinished session exists | "En cours · 23/45" + thin progress bar |
| **Fait** | every question answered at least once | "72 %" score badge, colored red / orange / green (same thresholds as the mastery dots) |

- Loaded in parallel with the cached catalog, inside its own `<Suspense>`: the cards show at once, the badges appear when the data arrives (skeleton badge meanwhile).
- Part 3 gets a **Statut** filter (Jamais fait / En cours / Fait) and the sorts `Jamais faits d'abord` and `Mon score le plus bas`.

## 2. Actions on a card

- **Reprendre**: when `openSessionId` is set, a "Reprendre" button on the card opens that session at its `lastPosition` instead of creating a new one (E6).
- **Refaire mes erreurs**: when the exam is started and has wrong answers, a menu item creates a session with only this exam's questions whose latest answer is wrong (clinical cases whole), in exam order. New service `createExamMistakesSession`, same checks and transaction as Part 1; stored as `BY_EXAM` with its `SessionExam` row.
- **Voir mes résultats**: links to the latest completed session of this exam (the review mode of the player, until the results page exists).

## 3. Quick picks (top of the page, one tap fills the tray)

- **📅 Dernière année complète**: every exam of the newest exam year for the selected modules (up to 10).
- **🆕 Examens jamais faits**: up to 3 never-done exams, newest first.
- **🔁 Mêmes périodes**: "Toutes les P2" style: every exam of one period across years (the student picks the period in a small menu). Good for preparing the next exam.

The student can still edit the tray before starting.

## 4. "Nouveau" badge

Exams created in the last 30 days (`createdAt`) get a **Nouveau** badge, and a "Nouveaux examens" chip appears in the filters when there are any. It tells the student the bank is alive and gives a reason to come back.

## 5. Deep links

- Sidebar: each module gets a small "Examens" link → `/sessions/new/exam?year=…&modules=<id>`.
- Dashboard session rows of a BY_EXAM session keep opening the player (unchanged).

## Architecture

- `src/server/sessions.ts`: `getExamProgress`, `createExamMistakesSession`; action `createExamMistakesSessionAction` (same rate-limit bucket).
- Pure: `examStatus(progress, questionCount)`, quick-pick selection, "nouveau" rule in `src/lib/sessions/exams.ts`, with Vitest tests.
- Check script: extend `exam-sessions:check` (progress counts against real answers, mistakes session = wrong latest answers, Reprendre id).

## Acceptance checks

- [ ] Status and score match the student's real answers (script against the dev DB, demo accounts).
- [ ] Cards render before the progress data; no layout shift when the badges arrive.
- [ ] Reprendre opens the existing session; Refaire mes erreurs creates a session with only the wrong ones, cases whole.
- [ ] Statut filter and score sorts work.
- [ ] `npm run lint`, `npm test`, `npm run build` pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| X1 | Progress and status per exam (§1) | medium | **yes** |
| X2 | Reprendre on the card (§2) | small | **yes** |
| X3 | Refaire mes erreurs de cet examen (§2) | medium | **yes** |
| X4 | Voir mes résultats (§2) | small | yes |
| X5 | Quick picks (§3) | small | yes |
| X6 | "Nouveau" badge (§4) | small | yes |
| X7 | Sidebar "Examens" deep link (§5) | small | optional |

## Later (not in these four parts)

| # | Idea | What it brings |
| - | ---- | -------------- |
| L1 | **Moyenne des étudiants** per exam | "Moyenne : 58 % · toi : 72 %", shown only from 20 completed attempts (same rule as option stats) |
| L2 | **Difficulty tag** per exam | Facile / Moyen / Difficile from all students' success rate |
| L3 | **Examen blanc** | A full exam with real conditions: time from the faculty's real duration (needs a `durationMinutes` on `Exam`, admin-set), no pause, results ranked against other students |
| L4 | **Free-sample exams** | Students without the year can try the `isFreeSample` exams (E7) |
| L5 | **Exam calendar** | The student enters their next exam date per module; the dashboard suggests which past exams to do each day until then |
| L6 | **Offline exam (PWA)** | Download an exam to answer without network, sync later |
