# Question comments – Part 1: Comments and "Utile" votes in the player

Needs: session player. Rules: @context/features/comments-roadmap.md.

Under each corrected question, a **Commentaires** section: the student reads what others wrote, sorted by the number of "Utile" votes, posts their own comment, and presses **▲ Utile** on the comments that helped.

## 1. Data model (migration `comments`)

```prisma
model QuestionComment {
  id         String    @id @default(cuid())
  questionId String    @map("question_id")
  userId     String    @map("user_id")
  body       String    @db.Text
  upCount    Int       @default(0) @map("up_count")
  createdAt  DateTime  @default(now()) @map("created_at")
  editedAt   DateTime? @map("edited_at")
  deletedAt  DateTime? @map("deleted_at")

  question Question      @relation(fields: [questionId], references: [id], onDelete: Restrict)
  user     User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  votes    CommentVote[]

  @@index([questionId, deletedAt, upCount(sort: Desc), createdAt])
  @@index([userId, createdAt])
  @@map("question_comments")
}

model CommentVote {
  userId    String   @map("user_id")
  commentId String   @map("comment_id")
  createdAt DateTime @default(now()) @map("created_at")

  user    User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  comment QuestionComment @relation(fields: [commentId], references: [id], onDelete: Cascade)

  @@id([userId, commentId])
  @@index([commentId])
  @@map("comment_votes")
}
```

Hand-added SQL: `CHECK (char_length(body) BETWEEN 3 AND 1000)`, `CHECK (up_count >= 0)`.

## 2. Where it shows in the player

- **Standalone question**: below the `CorrectionPanel`, a button **"Commentaires (12)"** (or "Commenter" when there are none). Tapping it opens the section inline (desktop) / a bottom sheet (below 768px, vaul `Drawer`, like the QCM builder sheets). Closed by default so the correction stays the focus; the open / closed choice is remembered on the device.
- **Clinical case**: one section per question row (`CaseQuestionItem`), shown once the case is corrected. (A comment on the case statement itself: see C6.)
- **Exam mode**: hidden during the session; in the review after "Terminer", every question has its section.
- **Before the correction**: nothing, not even the count (no spoiler, rule of the roadmap).
- Keyboard: `C` opens / closes the section (added to `shortcuts.ts` and the shortcuts help).

## 3. The section

- Header: "12 commentaires" + sort toggle **Les plus utiles** (default) / **Récents**.
- **Les plus utiles**: `upCount` desc, then newest first. A comment of the last 24 h with 0 votes is shown as "Nouveau" so new comments are seen.
- Each comment: the author's **profile picture and name** like on social media (Google photo or initials until part 6 adds uploads; the click opening the profile card comes with part 6), "Amine Benali · 3A · il y a 2 j" (+ "modifié"), body (`FormattedText`, long ones folded after 6 lines with "Lire la suite"), and **▲ Utile 14** button (filled when voted, `aria-pressed`). Own comment: "Toi" tag, ⋮ Modifier / Supprimer, available at any time.
- 10 comments at first, "Voir plus de commentaires" loads 10 more (cursor on the sort keys).
- Composer at the top (sticky at the bottom of the sheet on phones): textarea "Partage une explication, une source, un piège…", counter "120 / 1000", **Publier** (Ctrl + Enter). The new comment appears at once (optimistic) at the top of the list for its author.
- Empty state: "Personne n'a encore commenté cette question. Sois le premier à aider les autres."
- Skeleton while loading.

## 4. Rules

- **Vote**: one ▲ per student per comment, tap again to remove it. Not on one's own comment (button disabled, "Tu ne peux pas voter pour ton commentaire"). Optimistic, rolled back if refused.
- **Edit**: own comment, any time. Shows "modifié" (with `editedAt`). Votes already received stay.
- **Delete**: own comment, any time (soft delete, gone from the list).
- **Limits** (`comment` rate-limit bucket): 10 comments per hour, 200 votes per hour per student.
- **Refused content** (pure `checkCommentBody`): fewer than 3 / more than 1000 characters after trim, links (`http`, `www.`, `xxx.com`), phone numbers (Algerian formats), approval codes (`TQ-` pattern). French messages.
- **Verified email** required to post (not to read or vote).

## Architecture

- Pure `src/lib/comments/` : `checkCommentBody`, `publicIdentity(user)` (name, picture URL or initials; no name → "Étudiant TachyQCM"; extended by part 6), `commentSort` / cursor helpers.
- Zod `src/lib/validations/comments.ts`.
- Service `src/server/comments.ts`: `listComments(userId, { sessionId, questionId, sort, cursor })` (access check + **correction check**: the `SessionQuestion` is answered and, in exam timing, the session is completed), `postComment`, `editComment`, `deleteComment`, `toggleVote` (insert / delete the vote row and `upCount ± 1` in one transaction; `ON CONFLICT DO NOTHING` so a double tap counts once), `countComments(questionIds)` returned with the correction payload (`submitAnswer`, `submitCaseAnswers`, review data) so the button shows the count without an extra request.
- Actions `src/actions/comments.ts` (`requireActiveUser`, rate limit).
- UI `src/components/sessions/player/comments/`: `CommentsSection`, `CommentsSheet`, `CommentList`, `CommentItem`, `CommentComposer`, `UpvoteButton`, `CommentsSkeleton`.
- Demo seed: a few comments with votes on Alger 3A questions (kept small).
- `script/check-comments-1.ts`: listing refused before the answer / in exam mode before the end / without access / other faculty; post, edit and delete own (any time), edit / delete someone else's refused; vote twice = 1, own vote refused, `upCount` matches the vote rows; sort and cursor pages complete; refused bodies; replaced device refused.

## Acceptance checks

- [ ] No comment or count reaches a student before their correction (practice, case, exam).
- [ ] The most-voted comment is first; a vote changes the order on the next load.
- [ ] `upCount` always equals the number of vote rows.
- [ ] 375px sheet usable with the keyboard open; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| C1 | Model, list sorted by votes, post / edit / delete own at any time (§1–4) | medium | **yes** |
| C2 | ▲ Utile vote with cached counter | small | **yes** |
| C3 | "Récents" sort and "Nouveau" tag | small | yes |
| C4 | Count on the correction button + `C` shortcut | small | yes |
| C5 | Comment count dot in the question map (`QuestionMap`) after correction | small | optional |
| C6 | Comments on the clinical case statement itself (not only its questions) | small | optional |
| C7 | ▼ "Pas utile" vote (score = up − down) | small | no (keeps it positive, the user asked only for up) |
| C8 | Ship behind a flag (staff + chosen students) until part 2 is done | small | yes |
