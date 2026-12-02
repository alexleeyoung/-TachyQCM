# current feature

**Database Setup: Prisma 7 + Neon PostgreSQL**. Set up Prisma ORM with a serverless Neon PostgreSQL database and create the initial schema (spec: @context/features/database-spec.md).

## status

in progress

## Goals

- Use Neon PostgreSQL (serverless): pooled `DATABASE_URL` at runtime, direct `DIRECT_URL` for the Prisma CLI and migrations
- Use **Prisma 7**: `prisma-client` generator with a required `output` (`src/generated/prisma`, git-ignored), no `url` in the datasource block, connection in `prisma.config.ts`, `@prisma/adapter-neon` at runtime
- Create the initial schema from the data models in @context/medecine-overview.md (it will evolve)
- Include the Auth.js models (`Account`, `VerificationToken`; JWT strategy, so no `Session` table unless needed)
- Add the indexes and cascade / restrict / set-null deletes from the overview's deletion rules
- Add the hand-written constraints to the first migration (`--create-only`, edit, then apply): subscription source/date checks, exam-year range check, option label check, `pg_trgm` extension and statement trigram index
- Prisma client singleton in `src/lib/prisma.ts`
- Seed study years and sources (`prisma/seed.ts`)
- Add `.env.example` with `DATABASE_URL` and `DIRECT_URL`

## Notes

- `DATABASE_URL` points to the Neon **development** branch; a separate **production** branch is used later.
- **Always create migrations** (`prisma migrate dev`); never `prisma db push` unless explicitly asked.
- Prisma 7 has breaking changes: read the upgrade guide (https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7) and the quickstart (https://www.prisma.io/docs/getting-started/prisma-orm/quickstart/prisma-postgres) before implementing.
- Keep only one Prisma config file (`prisma.config.ts`; recent releases may scaffold `prisma7.config.ts`).
- Soft delete for questions uses a Prisma Client extension (`$use` middleware was removed in Prisma 7).
- Follow the database standards in @context/coding-standards.md (`prisma migrate status` before committing).

## History

<!--keep this updated earliest to latest -->

- **2026-12-02 – Dashboard UI Phase 1 (completed)**: Foundation for the student dashboard (spec: @context/features/dashboard-phase-1-spec.md). Initialized shadcn/ui (Radix, CSS variables) and installed the base components (button, card, badge, avatar, dropdown-menu, sheet, separator, scroll-area, tooltip, progress, skeleton, select, sidebar, sonner). Added light/dark theming with `next-themes` (light by default) and the brand and question-type colors in `globals.css`, adjusted per mode for WCAG AA contrast. The root layout is in French with the Geist font, `ThemeProvider`, `TooltipProvider` and `Toaster`. Added the `/dashboard` route in the `(student)` group with the empty shell: top bar, a sidebar hidden below 768px, and the main area. Typed mock data in `src/lib/mock-data.ts` (3ème + 4ème année). Research notes in `context/research/dashboard-references.md`: Quizy and AMBOSS could not be opened, so they rely on the screenshots and general knowledge. Rewrote shadcn's `use-mobile.ts` with `useSyncExternalStore` to pass lint.
- **2026-12-02 – Dashboard UI Phase 2 (completed)**: Navigation for the student dashboard (spec: @context/features/dashboard-phase-2-spec.md). Sidebar collapsible to icons (state remembered via the `sidebar_state` cookie, read inside `<Suspense>` for Cache Components), with tooltips when collapsed. It holds the main nav (Tableau de bord, Mes sessions, Favoris, Statistiques, Abonnement), the selected year's modules expanding to their courses in a `scroll-area`, and a subscription status block with a warning badge and "Renouveler" link under 30 days. Top bar: heartbeat-and-check logo, year switcher (active years only, stored in `?year=`), light/dark/system theme toggle, and user menu. Below 1024px the sidebar is a sheet drawer (breakpoint moved from 768px in `use-mobile.ts` and `sidebar.tsx`). Below 768px there is a fixed bottom nav with iOS safe-area insets (`viewportFit: "cover"`). The shell moved to `(student)/layout.tsx`. New `useSelectedYear` hook and `src/lib/navigation.ts`; added the shadcn `collapsible` component. The 4ème année mock subscription expires on 2026-12-20 to show the warning. Links to `/sessions`, `/favorites`, `/statistics`, `/subscription` and `/settings` 404 until those pages exist.
- **2026-12-02 – Dashboard UI Phase 3 (completed)**: Dashboard content (spec: @context/features/dashboard-phase-3-spec.md). Greeting ("Bonjour {prénom} 👋"), two new-session cards (QCM / examen) in the static shell so they show instantly, "Reprendre mes sessions" (mode badge, progress "34/80", relative French date, "Reprendre"; locked sessions from expired years show a lock and "Renouveler"), quick stats (questions répondues, taux de réussite global, sessions terminées, série de jours), "Cours à retravailler" (5 lowest, ≥ 10 answers, red/orange/green bars, "S'entraîner"), and "Mes abonnements" ("Activer un code"). Every section has a skeleton and empty state; `MOCK_EMPTY_STATE` in `mock-data.ts` toggles empty states. Two columns from 1280px. Components in `src/components/dashboard/` take props; `src/lib/mock-dashboard.ts` derives data per `?year=` and is what real queries will replace. Added `src/lib/format.ts` and `src/types/dashboard.ts`; shadcn `Progress` now passes `value` to Radix. Fix: `await connection()` before `Date.now()` so Cache Components renders the dashboard data per request. Streak is mock-only (no Prisma field yet). Added the redesign spec @context/features/dashboard-redesign-spec.md for the next feature.
- **2026-12-02 – Dashboard UI Redesign (completed)**: Design-only redesign of `/dashboard` and its shell (spec: @context/features/dashboard-redesign-spec.md); every element, text and behavior from phases 1–3 kept. New tokens in `globals.css`: warm tinted background in light and dark, cards one step lighter with hairline borders, `--radius` 0.75rem, `shadow-card` / `shadow-card-hover` (light only), `eyebrow` utility, `animate-rise-in` (staggered section entrance, `motion-safe:` only) and `animate-shimmer` for skeletons. Red stays the accent (no decision made); all accents go through `--primary`, `--ring` and `--sidebar-accent*`, so switching to teal is a token-only change. Restyled shadcn `card` (rounded-2xl, border, soft shadow), `badge` (rounded-md) and `skeleton` (shimmer). Shell: blurred top bar, logo in a tinted chip, card-style year switcher, active nav as a soft pill, colored sidebar nav icons (blue, purple, orange, green, pink) and module icons cycling the same palette. Dashboard: date eyebrow on the greeting (`Greeting` gets a new `now` prop, `formatLongDate` in `format.ts`), tinted hero new-session cards, mode icon tiles on session rows (lock tile when locked), stat icon chips, colored dots on weak courses, tiled subscriptions. No optional suggestions from the spec were built (none approved). The mobile bottom nav keeps uncolored icons.
