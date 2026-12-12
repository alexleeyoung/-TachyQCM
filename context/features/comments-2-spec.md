# Question comments – Part 2: Reporting comments and moderation

Needs: part 1, admin part 12 (reports inbox pattern). Rules: @context/features/comments-roadmap.md.

An open text box gets insults, spam, wrong medicine stated with confidence, and people selling shared accounts. Students **alert** ("Signaler") a bad comment, too many alerts hide it automatically, and the team moderates from a comments inbox.

## 1. Data model (migration `comment_moderation`)

- `QuestionComment` gets `hiddenAt DateTime?`, `hiddenById String?` (null = hidden automatically), `hiddenReason String?`, `reportCount Int @default(0)`.
- New `CommentReport` (`commentId`, `userId`, `reason` enum `INSULT | SPAM | WRONG_INFO | SPOILER | OTHER`, `message?`, `status` `OPEN | ACCEPTED | REJECTED`, `handledById?`, `handledAt?`, `createdAt`; unique `(commentId, userId)`: one alert per student per comment).
- `User.commentBannedUntil DateTime?` (posting refused until then; reading and voting still allowed).

## 2. Student side

- ⋮ on someone else's comment → **Signaler** → small dialog with the reasons as chips + optional message → "Merci, l'équipe va vérifier." Already reported: "Déjà signalé".
- **Auto-hide**: at **5 open alerts** from 5 different students (or 1 alert from a staff member), the comment is hidden for everyone except its author (who sees "Masqué en attente de vérification"). Threshold in a constant.
- Hidden / deleted by the team: the author sees "Ton commentaire a été retiré : {raison}".
- Banned: composer replaced by "Tu ne peux plus commenter jusqu'au 20/12/2026." 
- Rate limit: 20 alerts per day per student.

## 3. Team side: `/admin/[faculty]/comments` and `/redaction/[faculty]/comments`

Same master / detail pattern as the reports inbox (part 12), mounted in both areas (`useWorkPaths`):

- Tabs **Signalés (n)** (open alerts, hidden first, then by alert count) / **Masqués** / **Tous les commentaires** (latest first, search, filters level, module, exam) / **Traités**.
- Detail: the comment with its author (admin: link to the user page), its alerts with reasons, the question as students see it with the correction (`StudentPreview`) so the moderator can judge "wrong info", the other comments of the question.
- Actions: **Garder** (alerts rejected, comment shown again), **Masquer** (with a reason chip; alerts accepted), **Supprimer** (soft delete), **Bannir des commentaires** 7 j / 30 j / définitif (admin only), keyboard `J` / `K` / `G` / `M`.
- **Sub admins**: comments on their own questions only (`ownerId`, like `reports.handleOwn`); ban is admin only.
- Sidebar "Commentaires" with the open alert count (`getStaffCounts`), card on the faculty home.
- Staff in the player: ⋮ on any comment also offers Masquer / Supprimer directly.
- Every decision: one `AuditLog` row (entity `comment`, `facultyId`), readable in the audit log (part 13 summarizer).

## 4. Automatic filter (cheap, before any human)

- A short list of insults / slurs (French, Darija in Latin letters, Arabic) in `src/lib/comments/blocklist.ts`: refused at posting ("Ton commentaire contient un mot interdit").
- Same comment body posted 3 times in an hour by one student → refused (copy-paste spam).

## Architecture

- Pure `src/lib/comments/moderation.ts` (`shouldAutoHide`, `banUntil`, reason labels, `containsBlockedWord` accent- and case-insensitive).
- Service `src/server/comments-moderation.ts` (`reportComment`, `listCommentQueue(facultyId, { ownerId })`, `keepComment`, `hideComment`, `deleteCommentByStaff`, `banCommenter`), all checking the faculty (`assertStaffFaculty`) and ownership; `listComments` (part 1) filters hidden comments except for their author.
- Actions in `src/actions/admin/comments.ts` (`facultyAction`, new permissions `comments.moderate` (admin) / `comments.moderateOwn` (sub admin)) and `src/actions/comments.ts` (student report).
- `script/check-comments-2.ts`: one alert per student, auto-hide at 5 (still shown at 4), author still sees it, keep / hide / delete / ban, banned student can't post but can vote, sub admin refused on another author's question and on ban, other faculty refused, audit rows with the faculty.

## Acceptance checks

- [ ] A comment with 5 alerts disappears for everyone but its author, without staff action.
- [ ] Moderators see the question and correction next to the comment.
- [ ] Sub admins moderate only comments on their own questions.
- [ ] 375px inbox usable; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| M1 | Student "Signaler" + auto-hide at 5 alerts (§1–2) | small | **yes** |
| M2 | Comments inbox for admins and sub admins (§3) | medium | **yes** |
| M3 | Ban from comments (7 j / 30 j / définitif) | small | yes |
| M4 | Blocklist + copy-paste spam filter (§4) | small | yes |
| M5 | New students (account < 3 days or no subscription) can't post yet | small | optional |
| M6 | AI pre-check of new comments (flags insults / spoilers for the queue, never publishes or deletes alone) | medium | later |
