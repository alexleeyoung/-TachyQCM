# Admin Panel – Part 12: Reports inbox

Needs Part 5 (editor). Rules: @context/features/admin-roadmap.md.

Students report questions from the player (wrong answer, typo, outdated, missing image, other). A wrong correction memorized by hundreds of students is the worst bug of the app, so the inbox must make fixing fast. Sidebar item "Signalements". Built role-aware: the sub admin workspace will show the same inbox filtered to their own questions.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- The inbox is **per faculty**: `/admin/[faculty]/reports` (sidebar "Signalements" in the faculty's Suivi section). A report belongs to the faculty of its question (question → exam → module → faculty year).
- The sidebar badge counts this faculty's open reports when inside a faculty; the `/admin` faculty cards get an "N signalements" line, and the view-switcher badge keeps the all-faculties total.
- Sub admins (later, `/redaction/[faculty]/reports`): their own questions **in their assigned faculties** (`getStaffFacultyIds`), as faculty spaces 5 already does for the badge.
- Filters: niveau (this faculty's years), module, type d'examen, reason, question author.
- `listReportGroups(facultyId, filters)` and `closeReports(actor, facultyId, questionId, …)` check the question with `assertQuestionIn` (part 5).
- The "Merci" email (G3) links to the question's faculty (`/oran/…`), built with `facultyPath`.

## 1. Inbox `/admin/[faculty]/reports`

Reports are **grouped by question** (10 students reporting the same question = one item with "10 signalements").

```
┌──────────────────────────────────┬──────────────────────────────────────┐
│ Ouverts (14) · Corrigés · Rejetés│ QCM · Cardiologie 2024 P2 · Q7        │
│ ● Q7 Cardio 2024 P2   🔴 Réponse ×6│ [question with correct answer shown] │
│   il y a 2 h                     │ Statistiques: 61 % ont choisi B       │
│ ○ Q12 Pneumo 2023 P1  ✏ Faute ×1 │ (marquée fausse)                      │
│                                  │ Signalements (6)                      │
│                                  │ "La réponse B est juste selon…" Sarah │
│                                  │ [ Modifier la question ] [ Corrigé ✓ ]│
│                                  │ [ Rejeter… ]                          │
└──────────────────────────────────┴──────────────────────────────────────┘
```

- List: question label, main reason with count, number of reports, newest report time, author of the question. Sorted by **priority**: wrong-answer reports first, then by count, then age.
- Filters: status (Ouverts / Corrigés / Rejetés), reason, niveau, module, type d'examen, question author.
- Detail: the question as stored (correction and explanation visible), the **option statistics** of all students (existing `question-extras` stats: "61 % ont choisi B", a strong hint when the correction is wrong), and every report with its message, student and date.

## 2. Actions

- **Modifier la question**: opens the editor (Part 5) and comes back to the inbox; after saving, the "Corrigé" button is highlighted.
- **Marquer corrigé**: closes every open report of this question (`FIXED`, `handledById`, `handledAt`).
- **Rejeter**: closes them as `REJECTED` with an optional note ("La correction est conforme au cours du Pr …").
- Audit: `UPDATE question_report` rows (grouped per action).
- Keyboard: `J` / `K`, `E` edit, `F` fixed, `R` reject.

## 3. Telling the student

Decision G3: when reports are closed, each reporter gets a short message. Options: (a) nothing (today), (b) an email "Merci ! La question que tu as signalée a été corrigée", (c) an in-app notice on the dashboard (needs a small notifications table). Recommended: (b) for FIXED only, rate-limited, through the existing Resend setup.

## Architecture

- Services: `src/server/admin/reports.ts` (`listReportGroups` with one grouped query, `getReportGroup(questionId)`, `closeReports(questionId, status, note)`), ownership filter for the future sub admin view (`question.createdById`).
- Pure: priority ordering and grouping in `src/lib/admin/reports.ts`, with tests.
- UI: `src/components/admin/reports/` (`ReportInbox`, `ReportGroupDetail`, `RejectDialog`); reuse the player's option-stats bar.
- Faculty home card "signalements ouverts" (`/admin/[faculty]`) links here; the sidebar badge counts this faculty's open reports; `getStaffCounts` keeps the global total for the view switcher.

## Acceptance checks

- [ ] Multiple reports of one question show as one item; closing it closes them all.
- [ ] Wrong-answer reports come first.
- [ ] Fix flow: inbox → editor → back → "Corrigé" in under 4 clicks.
- [ ] Badge and home counts drop after closing.
- [ ] Lint, tests, build pass; `script/check-admin-reports.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| G1 | Inbox grouped by question with priority (§1) | medium | **yes** |
| G2 | Fix / reject actions with keyboard (§2) | small | **yes** |
| G3 | Tell the reporters: email on FIXED (§3) | small | yes |
| G4 | In-app notifications table (instead of / with emails) | medium | later |
| G5 | Auto-flag: questions where most students choose a wrong option, even without reports | small | yes (good safety net) |
| G6 | **Report reasons per faculty on the cards**: "Oran: 6 réponses fausses ouvertes" on the `/admin` cards, so the admin sees which faculty's content needs a sub admin | small | yes |
