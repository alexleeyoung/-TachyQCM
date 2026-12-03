# Faculty Spaces Part 2: Routing, faculty picker and branding

Roadmap and shared rules: @context/features/faculty-space-roadmap.md. Needs part 1.

## Overview

The faculty goes into every student URL: `/alger/dashboard`. The home page becomes the faculty picker, each faculty gets a public landing page, and the shell shows which faculty you are in. `getDefaultFaculty()` from part 1 is removed.

## Decisions to confirm at the start

| # | Question | Recommended |
|---|---|---|
| R1 | What `/` shows to a logged-in student | **Always the picker**, with a "Continuer avec Alger →" card on top for their last faculty. No surprise redirect, and changing faculty stays one click away. |
| R2 | Where login sends people | The last faculty's dashboard (`/alger/dashboard`); the picker `/` if they have none yet. |
| R3 | Old URLs (`/dashboard`, `/sessions/new/qcm`, `/subscription`, `/sessions/<id>`) | **Redirect** to the same page in the last faculty (`tq_faculty` cookie), else to `/`. Old bookmarks keep working. |
| R4 | Account pages (`/settings/devices`, later profile) | **Stay global**, outside any faculty: devices belong to the account. |

## Routes

```
src/app/page.tsx                                → faculty picker (public)
src/app/[faculty]/layout.tsx                    → resolves the faculty, 404 if unknown or inactive (staff may open inactive ones)
src/app/[faculty]/page.tsx                      → faculty landing (public)
src/app/[faculty]/(student)/layout.tsx          → student shell (moved from src/app/(student)/layout.tsx)
src/app/[faculty]/(student)/dashboard/…
src/app/[faculty]/(student)/sessions/new/qcm/…
src/app/[faculty]/(student)/sessions/new/exam/…
src/app/[faculty]/(student)/subscription/…
src/app/[faculty]/(player)/sessions/[id]/…      → player (moved from src/app/(player))
src/app/(account)/settings/devices/…            → global (R4)
```

- Static top-level routes (`/login`, `/admin`, `/redaction`, `/api`, …) win over `[faculty]`. `RESERVED_SLUGS` (part 1) stops a faculty from taking one of these names.
- Read the Next 16 docs on dynamic segments under Cache Components before writing `[faculty]/layout.tsx`: `params` is a promise, check whether `generateStaticParams` is needed to prerender the landing pages, and keep the `<Suspense>` boundaries working.
- **Player:** a session belongs to a faculty year. If the URL faculty isn't the session's faculty, redirect to the right URL; if the session isn't the user's, return 404 as today.

## Faculty context and links

- `resolveFaculty(slug)` (`src/server/faculties.ts`, cached): returns `{ id, slug, name, fullName }` or `notFound()`.
- `FacultyProvider` and `useFaculty()` (`src/components/faculty/`) give client components the current faculty.
- `facultyPath(slug, path)` and `useFacultyPath()` (`src/lib/faculty/paths.ts`) build every student link. Update:
  - `src/lib/navigation.ts`: nav items become paths relative to the faculty
  - `NewSessionCards` / `NewSessionYearLink`, session rows, "Reprendre", "Renouveler", "Activer un code", "S'entraîner", the bottom nav, the player's "back" link, error and empty states
  - `src/lib/auth/routes.ts`: `isStudentRoute` matches `/<slug>/(dashboard|sessions|subscription|favorites|statistics)`; `homeFor(role, lastFacultySlug)`; `DEFAULT_REDIRECT` and `AFTER_REGISTER_REDIRECT` become functions of the faculty
  - `src/lib/view.ts`: `lastPathFor` accepts faculty paths
- A small check script (or a Vitest test over the source) fails if a `href="/dashboard"`-style hard-coded student link remains.

## Remembering the faculty

- Entering `/[faculty]/…`: when the `tq_faculty` cookie differs from the URL faculty, a small client effect calls `rememberFacultyAction(slug)`, which sets the cookie and `User.lastFacultyId`. This writes once per change, never on every page.
- After login, the proxy and the login action read the cookie first. If it's missing (new device), they use `User.lastFacultyId` (R2).
- Register from a faculty landing page carries `?faculty=alger`, so the new account lands on `/alger/subscription`.

## Faculty picker (`/`)

- Title "Choisis ta faculté" and one card per active faculty, in order. Each card shows:
  - the faculty's monogram chip (code in its color, I1), the name and full name
  - the levels open, e.g. "1A → 6A + Résidanat"
  - the numbers of exams and questions
- A faculty with no open year shows "Bientôt" and isn't a link. Instead it has **"Me prévenir"** (I7):
  - an email field, pre-filled for a logged-in user, and one line saying what it's for: "On t'écrit une seule fois, quand la faculté ouvre."
  - `registerInterestAction` (`src/actions/faculties.ts`): Zod, honeypot field, rate limit bucket `faculty-interest` (5 per hour per IP); an existing email for the same faculty succeeds silently (no way to check whether an email is listed)
  - success: "C'est noté ✓", and the card remembers it on this device
- **Logged-in students:**
  - "Continuer avec Alger →" on top (R1)
  - their subscribed faculties marked "Abonné"
- Search box when there are more than 8 faculties (accent-insensitive, like the exam catalog search).
- Public and identical for everyone except the logged-in block: the faculty list is cached (`faculties` tag) and the personal block streams inside `<Suspense>`. At 375px, the cards are one column with large touch targets.

## Faculty landing (`/alger`)

- Logo **TachyQCM** with **Alger** under it, the monogram chip and "Faculté de médecine d'Alger", on a band tinted with the faculty color (I1).
- The faculty's offers: active `FacultyYear` rows with level, price "/ an" and what they unlock (Résidanat: "+ les 6 années d'Alger"). A launch price shows the old price struck through and "Prix de lancement jusqu'au 31 janvier" (I6, `currentPrice`).
- Numbers: modules, exams, questions, latest exam year.
- **Public content for Google (I2):** per level, the list of modules with their exam counts and the exam years covered ("Cardiologie · 8 examens · 2017–2025"). Never a question, an option or a correction.
- Buttons:
  - logged out: "Créer un compte" / "Se connecter"
  - logged in: "Accéder à mon espace" → `/alger/dashboard`
- "Changer de faculté" → `/`.
- Cached per faculty (`faculties` + `structure:<facultyId>` tags), so it loads instantly.

## Search engines (I2)

- `generateMetadata` on `/` and `/[faculty]`:
  - titles like "QCM médecine Alger – annales 1ère à 6ème année et Résidanat | TachyQCM"
  - a description, the canonical URL, Open Graph title and description
- `src/app/sitemap.ts`: `/` and every active faculty page (from the cached faculty list).
- `src/app/robots.ts`: allows `/` and the faculty landing pages; disallows `/admin`, `/redaction`, `/api`, `/settings` and the student routes under each faculty.
- The student pages and the player get `robots: { index: false }`.
- Read the Next 16 docs for `generateMetadata`, `sitemap.ts` and `robots.ts` first (metadata APIs changed across versions).

## Faculty colors (I1)

- `globals.css`: one palette of about 8 faculty colors (`--faculty-red`, `--faculty-teal`, `--faculty-violet`, `--faculty-amber`, `--faculty-blue`, `--faculty-green`, `--faculty-pink`, `--faculty-slate`), each with a light and a dark value that pass WCAG AA on cards, plus a `-foreground` value.
- `[faculty]/layout.tsx` sets `data-faculty-color="<key>"` on the student shell wrapper, which maps `--faculty` to the chosen color. A `FacultyColor` client component copies it to `<html>` for portals, like `ViewAccent`.
- The faculty color is used only for identity: the monogram chip, the faculty name under the logo, the landing band, the picker cards and a thin top border on the shell. The app's `--primary` (buttons, focus rings) and the question-type colors don't change, so meaning stays consistent across faculties.
- `FacultyEmblem` (`src/components/faculty/`), in sizes `sm` / `md` / `lg`:
  - the faculty's **regional emblem** image when `emblemKey` is set, through `next/image` from the public R2 URL (add the host to `images.remotePatterns`), with a fixed size so there is no layout shift and `alt` = "Emblème de la faculté d'Alger"
  - otherwise the monogram: the 3-letter code in a rounded chip of the faculty color
- Everywhere this spec says "monogram chip", use `FacultyEmblem`.

## Branding and switching

- `Logo` gets an optional `faculty` prop and shows "TachyQCM" with the faculty name below in small caps, in the faculty color. It is used in the student top bar, the auth pages when opened from a faculty, and the landing page.
- Page titles: "Tableau de bord · Alger · TachyQCM".
- **Faculty switcher** in the top bar, next to the year switcher. It appears only when the user can open more than one faculty:
  - it lists their faculties, then "Toutes les facultés…" → `/`
  - switching keeps the same page when it exists (dashboard → dashboard) and drops `?year=`
- The user menu gets "Changer de faculté" → `/`.
- The year switcher lists only the current faculty's years (data from part 3).

## Proxy

- `/[faculty]/(dashboard|sessions|subscription|…)` needs a session, like today's student routes. `/` and `/[faculty]` stay public.
- R3 redirects for the old paths, using the `tq_faculty` cookie (no database access in the proxy).
- `callbackUrl` keeps the faculty path (`/login?callbackUrl=/oran/sessions/new/qcm`).

## Tests and checks

- Vitest:
  - `facultyPath`
  - `isStudentRoute` with faculty paths
  - `homeFor` with and without a last faculty
  - R3 redirect mapping
  - `safeCallbackUrl` with faculty paths
  - slug validation against `RESERVED_SLUGS`
  - the interest form schema and the sitemap entries (only active faculties)
- Browser:
  - picker → Oran landing → login → `/oran/dashboard`
  - switch to Alger
  - an old `/dashboard` bookmark
  - a session opened with the wrong faculty in its URL
  - "Me prévenir" on Constantine, sent twice with the same email
  - each faculty's color in light and dark mode
  - `/sitemap.xml`, `/robots.txt` and the landing page's `<title>`
  - 375px

## Out of scope

Filtering the data itself by faculty (part 3; until then pages read the URL faculty but services may still be called with the default year lists), admin routes (part 4).
