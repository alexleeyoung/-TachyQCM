# Question comments – Part 6: Name, profile picture and public profiles

Needs: part 1 (part 4 for reputation and the discussion page). Rules: @context/features/comments-roadmap.md. Can be built right after part 2.

Like on social media: every comment shows **who wrote it, with their name and profile picture**. Clicking the name or the picture opens a small card with a **"Voir le profil"** button, which goes to that student's profile page.

## 1. Name and picture on every comment and reply

- **Picture**: the photo the student uploaded (§4), else their Google photo (`User.image`), else their initials on `avatarColor` (today's avatar). Round, 36px on comments, 28px on replies, `next/image` with lazy loading.
- **Name**: the student's display name (§4), by default their account name (`User.name`). No name → "Étudiant TachyQCM".
- Next to the name: level in this faculty ("3A"), reputation tag (part 4), "Équipe TachyQCM" / "Auteur de la question" badges (part 3), then the date.
- Deleted account: "Utilisateur supprimé", grey avatar, not clickable.
- Same display in notifications (part 4): actor's picture and name.

## 2. Profile card (click on the name or the picture)

- Name and picture are one button (`aria-haspopup="dialog"`). Desktop: a popover under it; below 768px: a small bottom sheet.
- The card shows: picture (64px), name, "3A · Alger", member since ("Membre depuis sept. 2026"), reputation tag, **▲ reçus** and **commentaires** counts, bio first line, and the button **"Voir le profil"**.
- Own card: "Voir mon profil" + "Modifier mon profil" (→ settings).
- Staff viewing a student: extra link "Ouvrir dans l'admin" (`/admin/users/[id]`, admins only).
- Card data loaded on open (one small request, cached for the page), skeleton meanwhile.

## 3. Profile page `/<faculty>/profil/[handle]`

- **Header**: big picture (96px), name, "3A · Alger", member since, reputation tag, team badge for staff, bio (≤ 160 characters).
- **Numbers** in this faculty: comments, ▲ reçus, replies received, best comment's votes.
- **Their comments** in this faculty, tabs **Les plus utiles** / **Récents**, 10 then "Voir plus": exam label ("Cardiologie 2024 · P2 · Externat"), comment text, ▲ count, replies count, date; tap → the discussion page (part 4) open on that comment.
- **No spoilers** (roadmap rule): a comment on a question the visitor hasn't been corrected on yet shows only its exam label and "Réponds à cette question pour voir ce commentaire" (text never sent to the browser).
- Hidden / deleted comments never listed (the owner sees their hidden ones with "Masqué").
- Who can open it: logged-in users who can enter this faculty (students with access, staff). Not public on the web: `noindex`, not in the sitemap. Other faculty's URL → their profile under the visited faculty shows only that faculty's comments.
- ⋮ on someone else's profile: **Signaler le profil** (photo, name or bio inappropriate) → goes to the moderation inbox of part 2 (new reason kind `PROFILE`).
- Empty profile: "Amine n'a pas encore commenté."
- Title "Amine Benali · Alger · TachyQCM".

## 4. Edit my profile `/settings/profile`

- **Photo**: upload (camera or gallery on phones), cropped square in the browser, resized to 256px WebP, ≤ 300 KB, magic-byte check, stored in the **public** R2 bucket at `avatars/<userId>/<sha256>.webp` (same pipeline as faculty emblems); "Utiliser ma photo Google" / "Supprimer la photo" (back to initials). Without the public bucket configured: upload disabled with the reason.
- **Nom affiché**: 2–40 characters, same content rules as comments (no links, phone numbers, codes, blocked words); can't contain "TachyQCM", "Admin", "Équipe" (impersonation). Changeable once every 30 days.
- **Bio**: optional, ≤ 160 characters, same rules.
- **Afficher mon nom complet** switch (default on): off → "Amine B." everywhere.
- Live preview of how a comment will look.

## 5. Moderation (extends part 2)

- Staff (admin; sub admin of the faculty) from the profile or the inbox: **Retirer la photo**, **Réinitialiser le nom** (back to "Étudiant TachyQCM" + 30-day lock), **Effacer la bio**; audit rows (entity `user`, no faculty).
- Profile reports appear in the comments inbox with tab "Profils".

## Data model (migration `public_profiles`)

`User` gets: `handle String? @unique` (URL id, generated "amine-benali-7k2p" at first comment / profile edit, never the cuid or the email), `displayName String?`, `displayNameChangedAt DateTime?`, `bio String?`, `avatarKey String?` (public R2 key), `showFullName Boolean @default(true)`. Hand SQL: `CHECK (char_length(bio) <= 160)`, `CHECK (char_length(display_name) BETWEEN 2 AND 40)`.

## Architecture

- Pure `src/lib/profile/` (`publicIdentity(user)` → name, picture URL, initials: one function used by comments, replies, notifications, cards, profile; `makeHandle`, `checkDisplayName`, `canRenameAt`).
- Service `src/server/profiles.ts` (`getProfileCard`, `getProfilePage(viewerId, facultyId, handle, { sort, cursor })` with the spoiler check per comment, `updateProfile`, `uploadAvatar`, staff `clearAvatar` / `resetName` / `clearBio`).
- Actions `src/actions/profile.ts` (`requireActiveUser`, rate limit `profile`), Zod `src/lib/validations/profile.ts`.
- UI: `UserAvatarButton`, `ProfileCard` (popover / sheet), `src/app/[faculty]/(student)/profil/[handle]/page.tsx` + `loading.tsx`, `ProfileHeader`, `ProfileComments`, `src/app/settings/profile/page.tsx`, `AvatarUpload`.
- Comment payloads (part 1) carry `author: { handle, name, avatarUrl, initials, level, badges }`, never the user id or email.
- `script/check-comments-6.ts`: identity fallbacks (upload > Google > initials, no name), handle never the id, comment texts hidden on the profile for an uncorrected question, other faculty's comments not listed, hidden comments not listed, name rules and 30-day lock, full-name switch, staff reset audited, profile of a deleted user 404.

## Acceptance checks

- [ ] Every comment, reply and notification shows the author's picture and name.
- [ ] Clicking the name or picture opens the card; "Voir le profil" opens the profile page.
- [ ] A profile never reveals the text of a comment on a question the visitor hasn't answered, nor an email or user id.
- [ ] 375px card (sheet) and profile page usable; lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| P1 | Name + picture on comments, replies, notifications (§1) | small | **yes** |
| P2 | Profile card with "Voir le profil" (§2) | small | **yes** |
| P3 | Profile page with their comments, spoiler-safe (§3) | medium | **yes** |
| P4 | Edit profile: photo upload, display name, bio, full-name switch (§4) | medium | **yes** |
| P5 | Profile moderation (§5) | small | **yes** (needed once photos can be uploaded) |
| P6 | "Masquer ses commentaires" (mute a student for yourself) | small | optional |
| P7 | "Suivre" a student and get notified of their new comments | medium | later |
