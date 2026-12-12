# Question comments – Part 3: Replies, team answers and pinned comment

Needs: parts 1 and 2. Rules: @context/features/comments-roadmap.md.

"Why B?" needs an answer under it, not a new comment lost further down. This part adds **replies** (one level), lets the **team answer officially**, and lets the team **pin** the best comment on top.

## 1. Replies (migration `comment_replies`)

- **Every student** who can read the comments of a question (rules of part 1: access + already corrected) can reply to any comment, not only the team. Same content rules, rate limit and verified email as a comment; a student edits or deletes their own reply at any time.
- `QuestionComment` gets `parentId String?` (self relation, `onDelete: Restrict`) and `replyCount Int @default(0)`. **One level only**: a reply to a reply attaches to the same parent and starts with "@Amine B." (CHECK in the service: the parent has no parent).
- Under a comment: "Répondre" and "Voir les 4 réponses" (oldest first, 5 then "Voir plus"). The parent keeps its place by its own votes; replies don't change the parent's order.
- Replies can be voted ▲ and reported like comments.
- Deleting a comment that has replies: its text becomes "Commentaire supprimé" and the replies stay; without replies it disappears (part 1 rule).

## 2. Team answers

- A comment or reply written by an **admin**, or by a **sub admin of the question's faculty**, shows a badge **"Équipe TachyQCM"** (accent color, check icon) instead of the level.
- The question's author (`createdById`) gets **"Auteur de la question"** when they comment.
- Optional sort rule: a team reply always shows first among the replies.

## 3. Pinned comment

- Staff (admin; sub admin on their own questions) can **Épingler** one comment per question (`QuestionComment.pinnedAt`, `pinnedById`; pinning another one unpins the first). Shown first with "📌 Épinglé par l'équipe", whatever the sort.
- Useful when a student's explanation is better than the official one, or to say "La correction a été corrigée le 12/12".
- Audit row on pin / unpin.

## 4. "Avant la correction" tag

When an admin changes the correct options of a question (`correctionChanged` in the editor, part 5 admin), comments posted **before** that change get a grey tag **"Avant la modification de la correction (12/12/2026)"**, since they may defend the old answer. Read from the question's latest correction-change audit row (no new column), or a `Question.correctionChangedAt` column if the query is simpler.

## Architecture

- Pure: `threadOf` helpers, `badgeFor(author, question, faculty)`, `isBeforeCorrection(commentAt, changedAt)`.
- Service: `listReplies`, `postReply` (parent of the same question, not deleted, not hidden), `pinComment` / `unpinComment` (ownership + faculty), `replyCount` updated in the same transaction.
- UI: `ReplyList`, `ReplyComposer` (inline, focused, "@Nom" prefilled), `TeamBadge`, `PinnedTag`.
- `script/check-comments-3.ts`: a student replies to another student's comment, a student without access or not yet corrected is refused, reply to a reply attaches to the parent, counters, team badge only for staff of that faculty, pin one per question, sub admin can't pin on another author's question, deleted parent with replies, "avant la correction" tag after a correction change.

## Acceptance checks

- [ ] A reply never creates a second level.
- [ ] The team badge never shows for a student or a sub admin of another faculty.
- [ ] Only one pinned comment per question, always first.
- [ ] Lint, tests, build pass; 375px usable.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| R1 | Replies by every student, one level (§1) | medium | **yes** |
| R2 | "Équipe TachyQCM" and "Auteur de la question" badges (§2) | small | **yes** |
| R3 | Pinned comment (§3) | small | yes |
| R4 | "Avant la modification de la correction" tag (§4) | small | yes |
| R5 | Mention option letters as chips ("B", "D" turn into small colored labels) | small | optional |
