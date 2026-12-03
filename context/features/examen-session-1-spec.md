# Session par examen – Part 1: Exam catalog data and session creation (server)

## The four parts

"Session par examen" (`/sessions/new/exam`) is built in four parts, one branch each, in this order:

| Part | Spec | What it delivers |
| ---- | ---- | ---------------- |
| **1** | `examen-session-1-spec.md` (this file) | Server only: the year's exam catalog, `createExamSession`, validation, naming, tests and a check script |
| 2 | `examen-session-2-spec.md` | The page: module chips, exam cards, selection tray, options, **Commencer** |
| 3 | `examen-session-3-spec.md` | Search, filters (exam year, period, source kind, type), sort, URL state |
| 4 | `examen-session-4-spec.md` | My progress per exam (status, score, Reprendre, Refaire mes erreurs), quick picks, deep links |

After Part 2 the feature works end to end; Parts 3 and 4 make it fast to use and personal.

> ⚠️ **Check the latest docs before coding** (Context7 or `node_modules/next/dist/docs`): Next 16 `"use cache"` + `cacheTag` / `cacheLife`, Server Actions; Prisma 7 `$queryRaw`, interactive transactions.

## Owner decisions to confirm (before Part 1 starts)

These shape every part. The recommendation is in **bold**; change it when you read this.

| # | Question | Recommendation |
| - | -------- | -------------- |
| E1 | Can one session mix exams from **several modules**? (The overview says "pick a module".) | **Yes.** Module chips filter the catalog (one or several), and exams from different modules can be combined, which is useful before a synthèse. The overview is updated. |
| E2 | Maximum number of exams per session | **10** (a real exam has about 40–100 questions, so up to ~1 000 questions) |
| E3 | Order of exams inside a multi-exam session | **The order the student picked them**, numbered 1, 2, 3 in the tray, and reorderable there. Inside each exam: original order (`position`), clinical cases whole. |
| E4 | Default mode | **Entraînement.** "Examen" is one tap away and pre-fills the time limit. |
| E5 | Shuffle | **Not offered** (overview: by-exam sessions keep the exam order). |
| E6 | Doing an exam again | **Always allowed**: each start creates a new session. Part 4 adds "Reprendre" when an unfinished session with exactly the same exams exists. |
| E7 | Free-sample exams (`isFreeSample`) for students without the year | **Out of scope**, as in the QCM builder (it needs its own access rules). |

---

## 1. Exam catalog of a year (shared, cached)

New `getYearExams(yearId)` in `src/server/structure.ts`, the same for every student, so it is cached:

```ts
"use cache";
cacheTag(STRUCTURE_CACHE_TAG);
cacheLife("hours");
```

plus a plain `loadYearExams(yearId)` for scripts (as `getYearModules` / `loadYearModules`).

Returns one row per exam of the year's modules that has **at least one published, non-deleted question**:

```ts
interface CatalogExam {
  id: string;
  moduleId: string;
  source: { id: string; name: string; kind: SourceKind }; // "Externat Alger", EXTERNAT
  examYear: number;          // 2024
  period: ExamPeriod;        // P1 … P6, RATTRAPAGE, SYNTHESE
  createdAt: string;         // for the "Nouveau" badge (Part 4)
  questionCount: number;     // published, not deleted
  typeCounts: Record<QuestionKind, number>; // QCM / QCS / QROC standalone, CAS_CLINIQUE = in a case
  caseCount: number;         // clinical cases
  courseIds: string[];       // courses covered (card details, Part 2)
}
```

- **One grouped `$queryRaw`** (exam × type × in-case, plus case count and distinct courses), never one query per exam.
- Explicit columns only. Nothing about options, corrections or explanations.
- Sorted by `examYear DESC`, period order (P1 … P6, RATTRAPAGE, SYNTHESE), source `sortOrder`.
- Admin content changes already invalidate `STRUCTURE_CACHE_TAG`. The comment in `structure.ts` lists this function too.

## 2. Exam labels (pure, shared)

`src/lib/sessions/exams.ts`, unit-tested:

- `PERIOD_LABELS`: `P1` → "P1", `RATTRAPAGE` → "Rattrapage", `SYNTHESE` → "Synthèse". Move the copy that lives in `QuestionCard.tsx` here and import it there.
- `PERIOD_ORDER` for sorting.
- `examLabel(exam)` → `Externat Alger 2024 · P2`.
- `buildExamSessionName(modules, exams)`:
  - 1 exam → `Cardiologie · Externat Alger 2024 P2`
  - n exams, 1 module → `Cardiologie · 3 examens (2022–2024)`
  - several modules → `Cardiologie + Pneumologie · 4 examens`
  - max 80 characters; duplicates get ` (2)`, ` (3)`… with the existing `dedupeName`.
- `estimateExamMinutes(exams)`: reuses `estimateMinutes` (1.5 min per question, 3 per clinical-case question).

## 3. Validation

`createExamSessionSchema` in `src/lib/validations/session.ts`:

- `name`: optional, trimmed, ≤ 80
- `yearId`: cuid
- `examIds`: 1–10 unique ids (E2), **in the chosen order** (E3)
- `timing`: `PRACTICE` | `EXAM`; `timeLimitMinutes`: 1–600, required for `EXAM`

## 4. Creating the session

Service `createExamSession(userId, input)` in `src/server/sessions.ts`, Server Action `createExamSessionAction` in `src/actions/sessions.ts` (`{ success, data, error }`, same rate-limit bucket `create-session`, 30/h):

1. Zod.
2. The year is in `getAccessibleStudyYearIds(user)`.
3. Every exam belongs to a module **of that year** (one query). Anything else → `reason: "exams"`, nothing created. Never trust ids from the client.
4. Questions: `examId IN (…)`, `status = PUBLISHED`, `deletedAt = null`; ordered by **chosen exam order**, then `position` (clinical-case questions follow their case's `position`, then their own; check how `position` is stored in the seed and the importer before writing the `ORDER BY`).
5. **Count first**: 0 → `reason: "empty"`, nothing created.
6. **One transaction**: `StudySession` (`mode: BY_EXAM`, `timing`, `timeLimitMinutes`, `shuffle: false`, `questionsCount`, `examYearFrom` / `To` = min / max of the chosen exams, `typeFilters: []`), the `SessionExam` rows, all `SessionQuestion` rows (`position` 1…n).
7. Return the id; the action redirects to `/sessions/[id]` (the existing player).

- Reuse `listSelectedQuestions` / the shared CTE only if it fits cleanly; otherwise a small `listExamQuestions(tx, examIds)` next to it in `src/server/session-questions.ts`. Same explicit `select`s.
- The player already reads `SessionQuestion` in `position` order; check that a BY_EXAM session (the demo seed has some) plays and resumes correctly.

## 5. Tests and checks

- Vitest: `buildExamSessionName`, `examLabel`, period ordering, schema (11 exams refused, duplicates refused, EXAM without time refused).
- `npm run exam-sessions:check` (`script/check-exam-sessions.ts`, `--conditions=react-server`, like `sessions:check`) against the dev DB, cleaning up what it creates:
  - catalog counts = real published question counts; drafts and soft-deleted questions excluded; exams with 0 questions hidden
  - session questions = the exams' questions, in chosen exam order then position, clinical cases whole
  - `SessionExam` rows written; `questionsCount` correct
  - refused: exam of another year, locked year, 11 exams, empty selection
- `npm run lint`, `npm test`, `npm run build` pass.

## Out of scope for Part 1

The page and every UI (Part 2), filters (Part 3), per-student progress (Part 4), free samples (E7).
