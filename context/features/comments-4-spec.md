# Question comments – Part 4: Notifications and contributor profile

Needs: part 3. Rules: @context/features/comments-roadmap.md.

Someone pressed ▲ Utile on your comment, or replied to it: the student should know, and come back. This part adds **in-app notifications** and a small **contributor profile**.

## 1. Notifications (migration `notifications`)

- New `Notification` (`userId` = who receives it, `actorId?` = who did it (SetNull), `kind` enum `COMMENT_UPVOTE | COMMENT_REPLY | COMMENT_PINNED | COMMENT_REMOVED | TEAM_REPLY`, `commentId?`, `questionId?`, `facultyId`, `actorCount Int @default(1)`, `readAt?`, `createdAt`, `updatedAt`; index `(user_id, read_at, updated_at)`). Cascade on user delete.
- **Every ▲ Utile and every reply notifies the comment's author**, with the name and photo of the person who did it (profiles, part 6): "Amine Benali a trouvé ton commentaire utile", "Sara K. a répondu à ton commentaire : « … »". Created by the comment services in the same transaction as the vote / reply. Also: pin and removal by the team.
- **No flood**: while a notification is still **unread**, a new vote (or reply) on the same comment updates it instead of adding a row: "Amine Benali et 4 autres ont trouvé ton commentaire utile" (latest actor shown, `actorCount` + 1, moved to the top). Once read, the next vote starts a new notification. Every action is still notified, just merged in one line.
- Removing a vote doesn't delete the notification. A vote removed and added again by the same person doesn't notify twice (unique per actor, comment and kind in the last 24 h).
- Replies of a thread (part 3): the parent's author is notified of every reply; someone who already replied in the thread is notified too ("… a aussi répondu"), unless they turn it off.
- **Bell** in the student top bar with the unread count; popover (sheet on phones) listing the last 30, newest first; "Tout marquer comme lu".
- Opening one goes to the question: a **read-only question page** `/<faculty>/questions/[id]/discussion` (statement, correction, explanation, comments open on the comment), allowed only when the student was already corrected on that question in one of their sessions (no-spoiler rule), else "Réponds d'abord à cette question dans une session".
- Settings `/settings/notifications`: turn off each kind. No email by default (optional N4).
- The bell reads the count with the shell data (one indexed count), no polling; refreshed by the existing `SessionWatch` tick if cheap.

## 2. Contributor profile

- "Mes commentaires" page `/<faculty>/comments` (sidebar under Favoris): own comments with question excerpt, votes, replies, status (Masqué / Épinglé), link to the discussion page.
- Small **reputation**: total ▲ received in the faculty; levels "Contributeur" (10 ▲), "Contributeur confirmé" (50), "Référence" (200) shown as a small tag next to the name in comments and on the public profile (part 6). Computed from `upCount` sums (cached per user with `user_comment_stats` if too slow).

## Architecture

- Pure `src/lib/notifications/` (merge rule for unread ones, labels, links), `src/lib/comments/reputation.ts`.
- Services `src/server/notifications.ts` (`notify` called inside the comment transactions, `listNotifications`, `markRead`, `unreadCount`), `src/server/comments.ts` additions (`listMyComments`, `getDiscussion`).
- `script/check-comments-4.ts`: every vote and every reply notifies the author (not oneself), unread ones merged with the right count and latest actor, a read one followed by a new vote gives a new row, vote removed and re-added notifies once, kinds turned off, discussion page refused before correction, reputation levels.

## Acceptance checks

- [ ] A student is never notified of their own action.
- [ ] Every vote and every reply reaches the author; 100 votes while unread show as one line "… et 99 autres".
- [ ] The discussion page never shows a correction to a student who didn't answer the question.
- [ ] Lint, tests, build pass; 375px usable.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| N1 | In-app notifications + bell, on every vote and every reply (§1) | medium | **yes** |
| N2 | Read-only discussion page | small | **yes** (needed by N1) |
| N3 | "Mes commentaires" + reputation tags (§2) | small | yes |
| N4 | Weekly email digest ("3 réponses à tes commentaires") through Resend | small | optional |
| N5 | PWA push notifications | medium | later (with the PWA work) |
