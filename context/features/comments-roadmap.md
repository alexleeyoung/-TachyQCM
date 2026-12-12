# Question comments – Roadmap and shared rules

Students revise alone. On Facebook groups they argue about every past-exam question: "why B and not C?", "the 2019 correction was changed", "this is in the Harrison chapter 12". This roadmap brings that discussion **under each question, inside the player**: students read what others say, post their own comment, and press **"Utile" (▲ up)** on the good ones. The most useful comments come first.

Built in small parts, one spec each.

## Order and why

| # | Part | Needs | Why here |
| - | ---- | ----- | -------- |
| 1 | `comments-1-spec.md` Comments and "Utile" votes in the player | – | The core: read, post, vote, sort by votes, delete own |
| 2 | `comments-2-spec.md` Reporting comments and moderation | 1 | Must ship **before launch to everyone**: an open text box needs a way to remove abuse |
| 3 | `comments-3-spec.md` Replies, team answers and pinned comment | 1, 2 | Turns comments into real discussions; the team can give the official word |
| 4 | `comments-4-spec.md` Notifications and contributor profile | 3 | Brings people back when someone answers them |
| 5 | `comments-5-spec.md` Comments that improve the content (optional) | 2 | Students' comments feed explanations and reports |
| 6 | `comments-6-spec.md` Name, profile picture and public profiles | 1 (4 for reputation) | Comments feel like a community: click a name → "Voir le profil" |

Parts 1 and 2 are the minimum: **don't open comments to all students without part 2** (we can ship part 1 behind a flag to staff and a few students first). Part 6 can come right after part 2. Parts 3–5 are optional, build them as the community grows.

## Shared rules (all parts)

- **No spoilers.** A question's comments are shown **only once its correction is shown** to the student: in practice mode after "Valider" (or "Voir les réponses" for a clinical case), in exam mode only in review after the session is finished. The server never returns comments (nor their count) for a question the student hasn't been corrected on in that session. Comments often contain the answer ("C'est B évidemment").
- **Who can read and write**: a student who has the question in one of their own sessions, of a faculty year they can still open (same check as favorites / notes / reports: `canUse` in `src/server/question-extras.ts`). Free-sample exams: every logged-in user. Staff (admin, sub admin of the faculty) can read and write on every question of their faculties, from the player and from the admin screens (part 2).
- **Per question, so per faculty**: a question belongs to one exam of one faculty; comments never cross faculties.
- **Identity**: like on social media, every comment and reply shows the author's **name and profile picture** (uploaded photo, else Google photo, else initials on `avatarColor`), the faculty year level ("3A") and a relative date; never the email or the user id. Clicking the name or picture opens a card with "Voir le profil" (part 6). The student can choose to show "Amine B." instead of their full name.
- **Writes**: Server Actions with Zod, `requireActiveUser` / `assertActiveSession` (one device at a time), verified email required to post, rate-limited (`comment` bucket). Votes and comments of a replaced device are refused like the other student writes.
- **Content**: plain text, 3–1000 characters, line breaks kept, shown through `FormattedText` without the formatting markers. **No links, no phone numbers, no approval codes** (`TQ-…` pattern): refused with a clear message (stops spam and code reselling).
- **Never whole models**: explicit `select`s; a comment payload has id, body, public author, level, ups, `votedByMe`, `mine`, dates, flags. Never the author's id or email to other students.
- **Counters**: `upCount` (and later `replyCount`) cached on the comment, updated in the same transaction as the vote row, like `UserCourseStat`.
- **Deletion rules**: user deleted → their comments and votes deleted (Cascade, like notes). Question soft-deleted → its comments stay in the database, hidden with it. Comments are soft-deleted (`deletedAt`) so moderation and replies keep working.
- **Audit**: staff actions on comments (hide, restore, delete, pin, ban) write `AuditLog` rows with `facultyId` (entity type `comment`). Students' own posts / votes are not audited.
- **Design**: player style (calm, mobile-first, 375px first), French "tu", light and dark, skeletons while loading, toasts for actions.
- **Checks**: one `script/check-comments-<n>.ts` per part (dev branch only, cleans up) testing refusals too (no access, not corrected yet, exam mode before the end, another faculty, replaced device).
