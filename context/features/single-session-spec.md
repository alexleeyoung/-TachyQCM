# One Device at a Time (Single Active Session) Spec

## Overview

Replace the **device limit** (2 devices per account, `user_devices` table, `maxDevices`, `/settings/devices`, 5-minute re-check) with a simpler rule: **an account can be used on only one device at a time.**

- We no longer care **which** devices a student uses. Any phone or computer is fine.
- We only care that **two people can't use the same account at the same time**.
- When someone logs in while the account is already in use elsewhere, they are asked whether to continue. If they continue, the other device is logged out and told why.

This is the owner's anti-sharing rule: one account, one person at a time.

## Current state (to remove)

| Piece | Where |
| --- | --- |
| `UserDevice` model / `user_devices` table, `Platform` enum, `User.maxDevices` | `prisma/schema.prisma` |
| Device limit at login (`DeviceLimit` error, `findUserWithDevices`, `canSignInFromDevice`, `registerDevice`) | `src/lib/auth.ts`, `src/server/devices.ts`, `src/lib/auth/credentials.ts` |
| 5-minute re-check in the `jwt` callback (`DEVICE_RECHECK_MS`, `revalidateDeviceSession`, `checkedAt`) | `src/lib/auth.ts`, `src/lib/auth/devices.ts` |
| Client device id (`useDeviceId`, `DeviceIdField`, `tq_device` cookie + localStorage, `deviceId` form field) | `src/hooks/use-device-id.ts`, `src/components/auth/DeviceIdField.tsx`, login / register forms, `src/lib/auth/validation.ts` |
| Devices page and menu link | `src/app/(account)/settings/devices/page.tsx`, `UserMenu.tsx` ("Mes appareils"), `removeDeviceAction` |
| Sign-out frees the device, password reset deletes devices | `signOutAction`, `src/server/account.ts` |
| `deviceId` on the session / JWT types | `src/types/next-auth.d.ts`, `auth.config.ts`, `SessionUser` |
| Seeds, check scripts, tests that use devices | `prisma/seed-demo/*`, `script/test-db.ts`, `tests/auth/devices.test.ts`, `tests/auth/credentials.test.ts` |

> Note for the owner: the "5 minutes" isn't stored in the database. It's a rule in the code (`DEVICE_RECHECK_MS`). It runs **one small query every 5 minutes per user**, so it was not what makes the site slow. It is removed anyway, because the new rule replaces it.

## Requirements

### 1. Data model (one migration)

Add to `User` (snake_case columns):

```prisma
activeSessionId    String?   @map("active_session_id")     // random id of the one session allowed right now
activeSessionAt    DateTime? @map("active_session_at")     // when that session was started
activeSessionLabel String?   @map("active_session_label")  // "Android – Chrome", shown in the "already connected" screen
```

Remove: `UserDevice` model and `user_devices` table, `Platform` enum (only used by devices), `User.maxDevices`.

- `describeDevice(userAgent)` (pure, in `src/lib/auth/devices.ts`) is kept and renamed/moved (e.g. `src/lib/auth/session-label.ts`) to build `activeSessionLabel`.
- Migration with `prisma migrate dev --name single_session`. Never `db push`. Applied on the dev branch first.
- Data: no backfill. After the deploy every existing JWT has no session id, so **every user is logged out once** and logs in again (acceptable, announce it if needed).

### 2. Session id in the JWT

- At sign-in (credentials or Google), the `jwt` callback creates a new random `sid` (`randomUUID()`) and puts it in the token, with `role` as today.
- The token also gets `status`: `"active"` or `"pending"` (see §3).
- `SessionUser` loses `deviceId` and gets `sessionId`.

### 3. Login when the account is already in use

Rule at sign-in, in the `jwt` callback (one SQL statement, race-safe):

- **No active session** (`active_session_id IS NULL`) → claim it at once: write `active_session_id = sid`, `active_session_at = now()`, label. Token `status: "active"`. Normal redirect.
- **Another session is active** → do **not** claim. Token `status: "pending"`. The user is sent to **`/login/confirm`** (both for password and Google, so one flow for both).

`/login/confirm` page (French, mobile first):

> **Ce compte est déjà connecté sur un autre appareil**
> Android – Chrome · connecté depuis le 3 déc. à 21:40
> Si tu continues, l'autre appareil sera déconnecté.
>
> [ Continuer ici ]   [ Annuler ]

- **Annuler** → sign out (clears the pending token) → `/login`. Nothing changes for the other device.
- **Continuer ici** → Server Action `takeOverSessionAction`: re-reads the token, writes `active_session_id = sid` (the old session is now invalid), updates the token to `status: "active"`, redirects to the original `callbackUrl` (or `/continue`).
- While `status` is `"pending"`, the proxy (`authorized` callback, no database: it reads the token only) allows only `/login/confirm`, the sign-out action and `/api/auth/*`. Every other page redirects to `/login/confirm`.
- Pending tokens expire after **10 minutes** (`pendingSince` in the token): after that the confirm page sends to `/login`.
- ⚠️ Updating the JWT from a Server Action: check the current Auth.js v5 API (`unstable_update` / `update`) **with Context7 before coding**. If it can't change the token cleanly, fallback: the confirm action writes the claim, then calls `signIn` again with a one-time "takeover" ticket (short-lived, hashed, single use) that the `jwt` callback accepts as `active`.

### 4. The other device is logged out

The old device's token still says `sid = A`, but the database now says `active_session_id = B`.

**Decision S1 (owner): no check on page loads**, so pages stay exactly as fast as today. The check is done in three cheap places only:

1. **Client check every 60 s** (below): the main way the old device learns it was replaced. Delay: at most 60 s, or immediate when the student comes back to the tab.
2. **Writing Server Actions** of the student (submit an answer, create a session, finish a session, favorite / note / report, redeem a code, upload a receipt): compare the token's `sid` with `users.active_session_id`. Where the action already runs a query on the user or inside a transaction, the comparison is added to it (no extra round trip); otherwise one primary-key lookup, only when the student clicks something, never on page loads. Mismatch → the action returns a "session ended" error and the client goes to **`/login?reason=replaced`**. So a replaced device can't keep answering or creating sessions, even with the 60 s delay.
3. **`GET /api/session/status`** (used by the client check).

Page renders (`getSessionUser`) read the token only, as today, with no database query.

**Role changes:** the old 5-minute role refresh is removed. Students' role never matters for access beyond `USER`. Staff pages (`requirePermission` / `requireFacultyAccess`, admin and `/redaction` only, never student pages) re-read the role with the query they already make for the staff faculties, so a demoted sub admin loses access on their next staff page. A student promoted to sub admin gets the new role at their next login (admin part 11 can clear their `active_session_id` to force it).

**Client check (so the student sees it even if they stay on one page):** a tiny client component in the student, player and account shells (not the work shells: staff are not concerned, S2):

- On tab focus / `visibilitychange` to visible, and every **60 s while the tab is visible**, calls a light Route Handler `GET /api/session/status` → `{ ok: true }` or `{ ok: false }` (one primary-key query, `Cache-Control: no-store`).
- Hidden tabs never poll (no battery or server cost on phones in a pocket).
- On `ok: false` → a blocking dialog (no close button):

> **Tu as été déconnecté**
> Ton compte vient d'être connecté sur un autre appareil. Un compte ne peut être utilisé que sur un seul appareil à la fois.
> [ Se reconnecter ]

  then `/login?reason=replaced`. The login page shows the same sentence as an alert when `reason=replaced`.

**Nothing is lost:** answers are saved on the server at each "Valider", and the exam timer uses server time, so a kicked student resumes exactly where they stopped when they come back.

### 5. Logout and password reset

- **Logout** clears the claim only if it is still ours: `UPDATE users SET active_session_id = NULL WHERE id = $1 AND active_session_id = $sid`. The next login (any device) is then not asked anything.
- **Password reset** clears `active_session_id` (logs out everywhere), replacing today's "delete every device".
- **Closing the browser without logging out** keeps the session active: the next login from another device sees the confirm screen (with the label and date, so the student recognises their own old device). That's expected.

### 6. Who the rule applies to

- **Students (`USER`)**: always.
- **Staff (`ADMIN`, `SUB_ADMIN`)**: never (decision S2). Their logins never claim `active_session_id`, never see `/login/confirm`, are never logged out by another login, and their actions skip the `sid` comparison. They can be logged in on any number of devices at once.

### 7. Remove the devices UI

- Delete `/settings/devices` (page, action, `listDevices`, `removeDevice`) and the "Mes appareils" item in `UserMenu`.
- `(account)` group: keep it only if another page lives there; otherwise delete it and remove `isAccountRoute` uses / tests accordingly. (The old URL `/settings/devices` simply 404s.)
- Login / register forms: remove the hidden `deviceId` field and the `DeviceLimit` message.

### 8. Docs

- `context/medecine-overview.md`: Feature F (anti-sharing), Business Rule 6, ER diagram (users), Prisma schema copy, deletion rules (no devices), Roles table if S2 changes staff.
- `context/features/admin-11-spec.md` (Users): remove "devices 1/2", `DeviceList`, `removeDevice`, `setMaxDevices`, U4; replace with "Session active: label, since, [Déconnecter]" (see idea I3).
- README: remove device-limit mentions.

## Owner decisions (2026-12-04)

| # | Question | Decision |
| --- | --- | --- |
| S1 | How fast must the other device be logged out? | **The option that doesn't affect site speed**: no check on page loads. Client check every 60 s while the tab is visible (and on focus) + check inside the student's writing Server Actions (§4). The old device is logged out within 60 s at most. |
| S2 | Apply the rule to staff? | **Students only.** Staff are never limited (§6). |
| S3 | When the old session is old (e.g. browser closed weeks ago), still ask? | **Yes, always ask** (the screen shows the device label and date). |
| S4 | Send an email on each takeover? | **No.** No email is sent (idea I1 dropped). |

## More ideas (not in scope unless approved)

| # | Idea | Size | Value |
| --- | --- | --- | --- |
| I1 | ~~Email on takeover~~ | — | **Dropped (S4)** |
| I2 | **Takeover counter + "partage suspect" flag**: count takeovers per account (`takeover_count_30d` or a tiny `session_events` table: user, at, label). Accounts with more than N (e.g. 10) takeovers in 30 days are flagged in the admin Users list (fits admin part 11, U10) | small | High: catches two people taking turns on one account |
| I3 | **Admin "Déconnecter" button** on the user page (clears `active_session_id`), for support ("I lost my phone") | tiny | Medium |
| I4 | **Cooldown after takeovers**: after N takeovers in a day, the next one asks to confirm by email code. Only if I2 shows real abuse | medium | Later |
| I5 | **"Ce n'était pas moi" link** on the kicked-device dialog → password reset page with the email pre-filled | tiny | Medium |
| I6 | **Same browser, several tabs**: all tabs share the cookie, so they are one session. Nothing to build, just a test to keep it that way | none | — |

## Testing

- **Vitest (pure)**: session label from the user agent, the claim decision (`no active` → claim, `other active` → pending), pending expiry (10 min), proxy rule for pending tokens (only `/login/confirm` allowed), `reason=replaced` message.
- **Check script** `npm run session:check` (dev branch only, `assertDemoSeedAllowed`, temporary users deleted after): login A claims; login B gets pending; cancel B → A still valid; login B + continue → A invalid, B valid; A's answer / create-session actions refused after the takeover; logout B clears the claim only if still B; password reset clears; two simultaneous takeovers → exactly one wins; a staff account logged in twice → neither is pending or refused.
- **Speed**: page loads make no new query (compare the query count of the dashboard before / after, e.g. with `dashboard:check`).
- **Browser (short, per `ai-interaction.md`)**: two browsers (normal + private) with one student account, desktop and 375px: B sees the confirm screen, "Continuer ici" → A shows the dialog within 60 s (or at once on focus) → `/login?reason=replaced`; "Annuler" → B back on `/login`, A untouched. Google login once if a Google test account is available.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test`.

## Out of scope

- Admin Users page itself (admin part 11): only its spec is updated here.
- Native mobile apps (the rule works the same for the installed PWA: it is a browser).
- Limiting how many different devices an account uses over time (explicitly not wanted).
