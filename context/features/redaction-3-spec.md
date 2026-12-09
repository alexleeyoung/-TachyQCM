# Sub admin workspace – Part 3: Reports on their own questions

Needs: part 1, admin part 12. Rules: @context/features/redaction-roadmap.md.

Students flag wrong answers, typos and missing images. The admin inbox (part 12) handles every question of the faculty; the sub admin who typed a question is usually the best person to fix it. This part gives them **the same inbox, limited to their own questions**. The services were built for it (`ownerId`, `reports.handleOwn`, `canEditQuestion` in `closeReports`).

## 1. Inbox `/redaction/[faculty]/reports`

The admin `ReportInbox` (master / detail, list then detail below 1024px, `J` / `K` / `E` / `F` / `R`) mounted with `ownerId = current user`:

- Tabs **Ouverts (n)** / **Corrigés** / **Rejetés** / **Suspectes (n)**, filters reason, level, module, exam kind, search. No "Auteur" filter.
- Detail: the question as students see it with the correction and option statistics, every report, past decisions.
- **Modifier la question** (`E`) → the workspace editor with `?from=reports`, back to the inbox after saving with "Corrigé" highlighted (the part 12 round trip, workspace links).
- **Corrigé** (`F`): closes the open reports they saw; the thank-you emails to students go out as for an admin (G3 rules, same rate limit).
- **Rejeter…** (`R`): requires a note when a sub admin rejects (R1 below), so the admin can check the decision later in the audit log.
- **Suspectes**: their published QCM / QCS where a wrong option is chosen by ≥ 60 % of ≥ 20 answers; "Correction vérifiée" as in part 12.
- Sidebar "Signalements" `ready: true` with their open count (`getStaffCounts` already computes it for sub admins); home "Signalements ouverts" card links here.

## 2. Escalation (optional, R2)

A sub admin may disagree with a report or not know the answer:

- "Demander à un admin" in the detail: a short note; the group gets an "Escaladé" tag, stays open, and moves to the top of the **admin** inbox with the note. No new table: an `UPDATE question_report` audit row `{ escalated: true, note }` read by the inbox, like "Correction vérifiée".
- The admin inbox gets a filter "Escaladés".

## 3. What stays admin only

- Reports on other people's questions (not listed, refused by the service).
- Questions whose author was deleted or left the faculty: only admins see them (their `created_by_id` is null or another user).

## Architecture

- Page `src/app/(editor)/redaction/[faculty]/reports/page.tsx` reusing `src/components/admin/reports/*` with workspace paths (`useWorkPaths`, part 1).
- `reportEditorPath` / `reportsBackPath` / `reportsPath` take the area.
- Zod: rejection note required when the actor is a sub admin (`rejectReportsSchema` refined in the action, the service checks the role too).
- `script/check-redaction-3.ts`: reports on two authors' questions: each sub admin sees and closes only their own (other ids refused), emails through the fake sender, rejection without a note refused for a sub admin, escalation (R2) visible in the admin inbox.

## Acceptance checks

- [ ] A sub admin sees only reports on their own questions, and can't close others (UI and service).
- [ ] The edit round trip stays inside `/redaction`.
- [ ] The admin inbox shows the sub admin's decisions (history, audit log).
- [ ] 375px usable; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| R1 | Inbox on own questions with fix / reject (note required) / suspects, edit round trip (§1) | small | **yes** |
| R2 | "Demander à un admin" escalation (§2) | small | yes |
| R3 | Email the author when a new report arrives on their question (daily summary) | small | optional |
