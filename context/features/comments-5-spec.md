# Question comments – Part 5: Comments that improve the content (optional)

Needs: part 2 (part 3 for pinning). Rules: @context/features/comments-roadmap.md.

Comments are free feedback on the question bank: a student explains better than the missing explanation, many students argue the answer is wrong, a source is cited. This part sends that signal to the content team.

## 1. Signals in the admin and workspace screens

No "Questions discutées" view or comment filters in the question bank (owner decision).

- **Question editor**: a "Commentaires (n)" panel showing the top 5 comments by votes, read-only, with a link to the moderation inbox.
- **Reports inbox** (part 12) and suspects tab: a question with a report also shows its top comments in the detail.

## 2. Contested answer

- A comment can be posted with a tag **"Je pense que la correction est fausse"** (checkbox in the composer, only after correction). Those comments count as a soft report: at **5 students** with the tag (or tag votes), the question joins the **Suspectes** tab of the reports inbox with "Contestée en commentaires (5)".
- When the team fixes the correction, every student who tagged gets a notification (part 4) "La correction a été modifiée, merci !".

## 3. From comment to explanation

- In the editor panel and the moderation inbox: **"Utiliser comme explication"** copies the comment text into the explanation field of the editor (admin edits, then saves / publishes as usual; never published automatically).
- The comment author gets "Ton commentaire a servi d'explication officielle 🎉" (part 4) and the comment is pinned (part 3).
- Audit: the question UPDATE row carries `{ explanationFromComment: commentId }`.

## 4. Numbers

- Admin dashboard (part 14): comments per day (30 days), open alerts, top contributors of the faculty.

## Architecture

- Columns `QuestionComment.contestsCorrection Boolean @default(false)` (migration `comment_contest`).
- Services: top comments added to the editor data (`getQuestionForEdit`), `loadSuspects` extended with contested questions, `explanationFromComment` action (staff, ownership checked).
- `script/check-comments-5.ts`: contested threshold puts the question in Suspectes, fixing the correction notifies the taggers, explanation copied not published, sub admin limited to own questions, numbers vs direct counts.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| I1 | Top comments in the editor and the reports inbox (§1) | small | yes |
| I2 | "Correction contestée" tag feeding the suspects tab (§2) | small | yes |
| I3 | "Utiliser comme explication" (§3) | small | optional |
| I4 | Dashboard numbers (§4) | small | optional |
| I5 | AI summary of a long discussion for the admin ("12 étudiants pensent que C est juste car…"), reviewed by a human, never shown to students | medium | later (AI phase) |
