# Dashboard Real Data Spec

## Overview

Replace the mock data of the student dashboard with real data from the Neon database, through Prisma.

Today the shell (sidebar, top bar, bottom nav) and the dashboard sections (phases 1–3 + redesign) read from `src/lib/mock-data.ts` and `src/lib/mock-dashboard.ts`. After this task, every value comes from the database. Logged in as a demo account from the seed (`npm run seed:demo`), you see that account's real data.

**Keep the current design.** Layout, components, texts and styles stay as they are. This task changes where the data comes from, plus one small visual addition on session rows (section 6).

## Current state

- `src/app/(student)/dashboard/page.tsx`: calls `getDashboardData(year)` from `mock-dashboard.ts` inside two `<Suspense>` boundaries (greeting, body), after `await connection()`.
- `src/hooks/use-selected-year.ts` (client): reads `?year=` and resolves it against the mock `ACTIVE_YEARS` / `ACTIVE_SUBSCRIPTIONS`. Used by `YearSwitcher`, `SidebarNav`, `SidebarModules`, `SubscriptionStatus`, `BottomNav`.
- `SidebarModules` imports `modules` and `UserMenu` imports `currentUser` from `mock-data.ts`.
- Prop types live in `src/types/dashboard.ts` (`ContinueSession`, `DashboardStats`, `WeakCourse`, `ActiveSubscription`).
- `src/lib/prisma.ts` exists (server-only, Neon adapter). There is no `src/server/` folder, no auth and no test framework yet.

## Requirements

### 1. Data layer: `src/server/`

The overview says `src/server/` is the only place that queries Prisma.

- Every file starts with `import "server-only"` and uses the client from `src/lib/prisma.ts`.
- Every query has an explicit `select`. Never return whole models.
- Keep the prop types in `src/types/dashboard.ts`, which the components already use. The queries return those shapes, and the types are adjusted where this spec adds fields.

**`src/server/access.ts`**: `getAccessibleStudyYearIds(userId)`, as in the overview (**Business Rules → Access to a study year**):

- Students: years of their active subscriptions; a Résidanat subscription (`unlocksAllYears`) unlocks every active year.
- **Admins and sub admins bypass the check**: every active year is accessible, with or without a subscription. This is the overview rule, but it's only implemented here, not tested: the admin dashboard and views are a later feature.

**`src/server/dashboard.ts`**:

| Function | Returns | Used by |
| --- | --- | --- |
| `getShellData(userId)` | user (first name, name, email, image), accessible years (`id`, `slug`, `name`, sorted by `sortOrder`), active subscriptions, and the modules + courses of the accessible years | Layout → sidebar, top bar, user menu |
| `getContinueSessions(userId, yearId, accessibleYearIds)` | see section 6 | "Reprendre mes sessions" |
| `getDashboardStats(userId, yearId)` | `answeredCount`, `successRate`, `completedSessions`, `streakDays` | Quick stats |
| `getWeakestCourses(userId, yearId)` | the 5 weakest courses of the year | "Cours à retravailler" |

**Active subscriptions**:

- These are the rows with `expiresAt > now`. If a user has several for the same year, keep the latest `expiresAt`.
- Each subscription carries `yearName`, `expiresAt` and `daysLeft`, as in the current `ActiveSubscription` type.

### 2. Current user (no auth yet)

Create `getCurrentUserId()` in `src/server/auth.ts`.

- Auth.js isn't built, so for now it returns the id of the user whose email is `DEV_USER_EMAIL`, with default **`demo@tachyqcm.test`** (the main seeded student). Never default to an admin or sub admin: the admin views come in a later feature. This makes it possible to test every demo account by changing one line in `.env`.
- Only when `NODE_ENV !== "production"`. In production it throws ("Authentification non configurée").
- If no user has that email, throw a clear error telling the developer to run `npm run seed:demo`.
- Mark it `// TODO(auth): replace with the Auth.js session`. When auth exists, only this function changes.
- Add `DEV_USER_EMAIL=` to `.env.example` with a comment.

### 3. Shell: layout → client provider

`(student)/layout.tsx` can't read `?year=`, and the sidebar and top bar are client components. So:

- `StudentShell` (already async, inside `<Suspense>`) calls `getCurrentUserId()` and `getShellData(userId)` in parallel with the cookie read.
- It passes the result to a new client provider, `DashboardShellProvider` (`src/components/layout/`), that wraps the shell.
- `useSelectedYear()` reads from that provider instead of `mock-dashboard.ts`. Its API stays the same (`activeYears`, `year`, `subscription`, `daysLeft`, `setYear`, `withYear`), so `YearSwitcher`, `SidebarNav`, `SubscriptionStatus` and `BottomNav` don't change.
- `SidebarModules` gets the modules of the selected year from the provider. Modules of all accessible years are loaded once; the list is small.
- `UserMenu` gets the user from the provider.
- **Subscription of the selected year**: the year's own subscription or, if there is none, the user's Résidanat subscription that unlocks it. This keeps the "expire dans N jours" warning correct for Résidanat users.

### 4. Selected year

- The URL (`?year=3a`) is only a request. Validate it on the server against the accessible years, and on the client in `useSelectedYear()` with the same list.
- An unknown or inaccessible slug falls back to the first accessible year.
- **No accessible year** (e.g. `free@`, `expired@`):
  - The year-dependent sections (quick stats, weakest courses) are replaced by one card: "Aucune année active", the text "Active un code pour accéder aux examens de ton année. Les examens gratuits restent disponibles.", and an "Activer un code" button → `/subscription`.
  - "Reprendre mes sessions" still shows the user's locked sessions.
  - The year switcher shows a disabled "Aucune année" state.

### 5. Dashboard page

- `page.tsx` keeps its structure: the greeting and the body each in their own `<Suspense>`, with the phase 3 skeletons. `NewSessionCards` stays static, outside any boundary.
- Inside a boundary: `await searchParams`, `await connection()` (the data is per user and per request, so never cached across users), then `getCurrentUserId()`.
- The body fetches its sections with `Promise.all`. No query inside a `.map()` over sessions or courses: the dashboard runs the same number of queries whatever the user's data.
- Add `src/app/(student)/dashboard/error.tsx` (client), using the dashboard card styles: "Impossible de charger ton tableau de bord." and a "Réessayer" button that calls `reset()`.

### 6. "Reprendre mes sessions": data + type colors

**Which sessions** (same rule as the mock today):

- Unfinished sessions (`completedAt` null) of the selected year, plus locked unfinished sessions of years that are no longer accessible.
- Up to 4, most recent `updatedAt` first.
- Not-started sessions count as unfinished.

**Fields**:

- `name`, `mode`, `questionsCount`.
- `answeredCount`: the number of `SessionQuestion` rows with `answeredAt` set, through `_count` with a `where` in the same query.
- `updatedAt`: last activity, shown with the existing `src/lib/format.ts` helpers.
- `isLocked`: `studyYearId` is not in the accessible year ids. Locked rows keep the current lock tile and "Renouveler" link.

**New: type colors and icons**:

- **Type of each question**: a question with a `clinicalCaseId` counts as `CAS_CLINIQUE`; any other counts as its `questionType`.
- **Left border color**: the session row gets a left border in the color of the most frequent type, using the existing `--color-qcm`, `--color-qcs`, `--color-qroc` and `--color-cas-clinique` tokens. On a tie, the order is `CAS_CLINIQUE > QCM > QCS > QROC`.
- **Type icons**: one small icon per type present, colored, each with a tooltip "QCM · 14".
- **Constants**: icons and labels come from a new `src/lib/constants/question-types.ts` with `TYPE_FILTER_META`, as defined in the overview (UI/UX → Icon Mapping), using the CSS tokens rather than hex values.
- **Pure functions**: `countTypes(questions)` and `getDominantType(counts)` live in `src/lib/question-types.ts`, with no Prisma import.
- **Query**: the type counts for the (at most 4) sessions come from the same query: `questions: { select: { question: { select: { questionType: true, clinicalCaseId: true } } } }`, counted in JS. Never one query per session.

### 7. Stats and weakest courses

The quick stats stay **per selected year**, as today, except the streak:

| Stat | Computed from |
| --- | --- |
| Questions répondues | Sum of `UserCourseStat.answeredCount` for the year's courses |
| Taux de réussite | Correct ÷ answered for the same rows, as a whole percentage. Show "—" when nothing is answered (no division by zero) |
| Sessions terminées | `StudySession` of the year with `completedAt` set |
| Série de jours | All years. See below |

**Streak**:

- The streak is the number of consecutive days with at least one answer, ending today, or yesterday if there is no answer yet today.
- Days are in **Africa/Algiers** time.
- Fetch the `answeredAt` values of the last 365 days in one query.
- A pure function `computeStreak(dates, today)` in `src/lib/streak.ts` turns them into a count. Use `Intl.DateTimeFormat` with `timeZone: "Africa/Algiers"` to get the calendar day; no new dependency.

**Weakest courses**:

- From `UserCourseStat`, limited to courses of the selected year, with `answeredCount >= 10`.
- Sorted by success rate ascending, top 5, with the module name.
- Bar colors and the empty message stay as they are today.

### 8. Clean up

- Delete `src/lib/mock-data.ts` and `src/lib/mock-dashboard.ts`. Only the dashboard uses them.
- Remove `MOCK_EMPTY_STATE`. The empty states are now tested with real accounts (`free@`, `devices@`).
- `src/lib/format.ts` and `src/types/dashboard.ts` stay.

## Out of scope

- Auth.js, login pages, the device limit (only the temporary `getCurrentUserId()`).
- Admin and sub admin views and the admin dashboard (a later feature). The dashboard is only checked with student accounts.
- Session creation, the session player, the "S'entraîner" and "Reprendre" actions (links stay as they are).
- Whether a session built on a free-sample exam should stay unlocked without a subscription. Today the rule is "locked when the year isn't accessible", so `free@`'s session shows as locked. This is decided with the session player.
- A test framework. Verification uses a script, like `script/check-seed.ts`.

## Verification

Add `script/check-dashboard.ts` (`npm run dashboard:check`). It calls the `src/server/dashboard.ts` functions directly against the seeded dev branch, with no UI, and checks:

- `computeStreak`: no answers → 0, today only → 1, yesterday + today → 2, a gap breaks the streak, yesterday without today still counts, and an answer at 23:30 UTC counts as the next day in Algiers.
- `getDominantType`: a clear winner, each tie rule, and empty counts.
- The expected values per demo account in the table below.

To load `server-only` modules outside Next, run the script with `tsx --conditions=react-server`. Add a short comment in the script explaining why.

| Account (`DEV_USER_EMAIL`) | Expected |
| --- | --- |
| `demo@` (default) | Years 3ème + 5ème année, 3A selected by default. 3A: "Cardio – révision P2" (about half answered) and "Cas cliniques cardio" (0 answered, pink border); weakest courses = HTA, Insuffisance cardiaque, Asthme (all < 50 %). 5A: "Gynéco – P1 + rattrapage". Streak ≥ 1. |
| `expiring@` | 3ème année only; sidebar shows "expire dans 10 jours" with "Renouveler". |
| `expired@` | No accessible year → "Aucune année active"; "Pédiatrie – révision" shown **locked**. |
| `residanat@` | All 7 years in the switcher; 1ère année stats include the completed "Anatomie 1A – révision" session. |
| `free@` | "Aucune année active"; "Cardio – examen gratuit" shown locked (see Out of scope). |
| `devices@` | 1ère année only; empty states for sessions and weakest courses. |

Then check the pages by hand in the browser, switching `DEV_USER_EMAIL`, at 375px, 768px and 1280px, in light and dark mode.

## Done when

- No file imports `mock-data` or `mock-dashboard`, and both files are deleted.
- Every account in the table shows the expected dashboard, and `npm run dashboard:check` passes.
- The number of queries per dashboard load is fixed: checked once with `log: ["query"]` on the Prisma client in development, then removed.
- `npm run build` and `npm run lint` pass.

## References

- @context/medecine-overview.md (business rules: access, sessions; UI colors and icon mapping)
- @context/features/dashboard-phase-3-spec.md and @context/features/dashboard-redesign-spec.md (current design)
- @context/features/seed-spec.md (demo accounts)
- @src/lib/mock-dashboard.ts (logic being replaced), @src/types/dashboard.ts
- @prisma/schema.prisma
