# Anciennes sessions (Sessions par examen) – Roadmap and shared rules

## Goal

In the sidebar, "Sessions par examen → Anciennes sessions" still shows "Bientôt". The QCM version is done (`/sessions/qcm`, parts 1–3 of @context/features/session-history-roadmap.md, merged 2026-12-16 / 17). This is idea **I1** of that roadmap: the same page for **exam sessions** (`StudySession.mode = BY_EXAM`, so the "Refaire mes erreurs" sessions from the exam catalog are included).

**Keep it simple: reuse, don't rebuild.** Same cards, same actions, same statistics page, same pure helpers. Only what is different for exams is new:

- a session is made of **exams** (`session_exams`), not courses, so the card lists the exams ("Cardiologie 2024 · P2 · Externat") instead of the modules;
- the "Mixtes" filter becomes **"Plusieurs examens"** (a session of 2 or more exams);
- the statistics page breaks the score down **per exam** first.

## Vocabulary

| Word | Meaning |
|---|---|
| **Examen de la session** | A `SessionExam` row, shown with `examLabel` ("Cardiologie 2024 · P2 · Externat"), in the order the student chose them. |
| **Session multi-examens** | A session with 2 or more exams. Its card reads "3 examens · Cardiologie 2024 · P2 +2". |
| **Statut / Score** | Exactly the QCM rules (`sessionStatus`, `sessionScore` in `src/lib/sessions/history.ts`): Pas commencée, En cours, Terminée, Verrouillée; score hidden during an unfinished exam-mode session. |

## Owner decisions to take (recommended answers)

| # | Question | Recommended |
|---|---|---|
| EH1 | URL of the page | **`/<faculty>/sessions/exam`**, next to `/sessions/qcm` (the roadmap kept it free). Stats at `/<faculty>/sessions/exam/[id]`. `/sessions` keeps redirecting to `/sessions/qcm`. |
| EH2 | Which year / pagination | **Same as QCM**: follows the sidebar year card, locked sessions of expired years also listed, 20 per page on the server. |
| EH3 | One page with a QCM / Examen toggle, or two pages | **Two pages, one per sidebar entry**, built from the same components with a `mode` prop. A toggle would mix two different filter sets. |
| EH4 | Card actions | **The same 5 icon buttons** (Reprendre / Commencer / Revoir / Renouveler, Nouvelle tentative, Renommer, Supprimer, Statistiques), same dialogs. A restart keeps the exam order (exam sessions are never shuffled). |
| EH5 | Link from a session to the exam catalog | **Yes, small**: each exam on the card opens the catalog with that exam ticked (`/sessions/new/exam?year=…&exams=<id>`, `studentCatalogHref` already builds it). |

## Parts

| # | Spec | What | Needs | Migration |
|---|---|---|---|---|
| 1 | `exam-session-history-1-spec.md` | The list: page, cards with exams, search, module chips, "Un seul examen / Plusieurs examens", statut, sort, pagination, sidebar link. | – | no |
| 2 | `exam-session-history-2-spec.md` | The card actions: Nouvelle tentative, Renommer, Supprimer (reused from QCM part 2). | 1 | no (`retry_of_id` exists) |
| 3 | `exam-session-history-3-spec.md` | Statistics page: tiles, per exam / course / type, questions to review, attempts. | 1, 2 | no |

Each part ends with lint, type-check, build, `npm test` and the existing `*:check` scripts passing (`session-history:check` and `exam-sessions:check` above all), plus its own checks in `npm run exam-session-history:check` on the dev branch.

## Shared rules

The QCM roadmap's shared rules apply unchanged (faculty and owner checked on the server, another student's id → 404, access through `getAccessibleFacultyYearIds`, no spoilers, writes through `requireActiveUser`, rate-limit buckets `session-manage` and `create-session`, never seed production). In addition:

- **Generalize, don't copy.** `loadHistoryRows`, `getSessionStats` and the attempt chain query take a `mode` (`"BY_QCM" | "BY_EXAM"`) instead of the hard-coded `'BY_QCM'`. The QCM page must behave exactly as before (its check script is the guard).
- **A session never changes mode.** A QCM id opened under `/sessions/exam/[id]` (or the reverse) redirects to the right page, it is not a 404.
- **Exam labels** come from `examLabel` (`src/lib/sessions/exams.ts`), the same text as the catalog, the tray and the player.
- New code goes next to the QCM code: `src/lib/sessions/history.ts` (helpers with a mode), `src/server/session-history.ts`, `src/components/sessions/history/` (components with a `mode` prop). Only exam-only pieces get their own file (`ExamChips`, `ExamBreakdown`).

## More ideas (later, not in parts 1–3)

| # | Idea | Why | Size |
|---|---|---|---|
| J1 | **"Refaire mes erreurs" badge**: mark the sessions created by the catalog's "Refaire mes erreurs" (needs a stored origin column). | Today they only differ by their name. | S + migration |
| J2 | **Filtre par période / année d'examen** on the list ("P2", "2024"). | Useful once a student has many exam sessions. | S |
| J3 | **Compare with the real exam**: on the stats page, "ta note sur 20" with the faculty's scale. | Students think in /20 for exams. | S |
| J4 | **One shared "Anciennes sessions" page** with both kinds and a tab, if the owner prefers it later. | One entry point. | S |
