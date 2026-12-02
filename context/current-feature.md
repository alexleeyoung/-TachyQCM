# current feature

Dashboard UI Phase 3: dashboard content (phase 3 of 3). Fills the main area of `/dashboard` with the student's widgets, using mock data only.

Full spec: @context/features/dashboard-phase-3-spec.md

## status

In progress

## Goals

- Re-read `context/research/dashboard-references.md` and apply its patterns for session entry points, progress and weak topics.
- All content respects the year selected in the top bar (`?year=`).

### 1. Greeting

- "Bonjour {prénom} 👋" with a short subtitle such as "Prêt pour une session ?"

### 2. New session cards (the two main actions)

- Two large cards, side by side on desktop, stacked on mobile, visible without scrolling on mobile:
  - **Session par QCM**: icon, "Choisis tes cours, tes années et tes types de questions", button → `/sessions/new/qcm`
  - **Session par examen**: icon, "Refais un examen complet : P1 à P6, rattrapage", button → `/sessions/new/exam`

### 3. Continue your sessions

- The 3–4 most recent unfinished sessions.
- Each row: session name, mode badge (QCM / Examen), progress bar with "34/80", relative last-activity date in French ("il y a 2 h"), "Reprendre" button.
- Locked session (year's subscription expired): lock icon and a "Renouveler" link instead of "Reprendre".
- Empty state: friendly message and a button to create the first session.

### 4. Quick stats

- 3–4 small cards: Questions répondues, Taux de réussite global, Sessions terminées, Série de jours (streak).

### 5. Weakest courses

- 5 courses with the lowest success rate, only courses with ≥ 10 answered questions.
- Each row: course name, module, success % with a colored bar (red < 50%, orange < 70%, green ≥ 70%), "S'entraîner" button (wired to session creation later).

### 6. Subscriptions

- Small card listing active years with expiry dates, and an "Activer un code" button → `/subscription`.

### General

- `skeleton` loading states for every section.
- Use the question-type and correct/wrong colors from phase 1.
- Two columns on desktop (main content + narrower right column for stats and subscriptions), one column on mobile.
- All text in French.
- Small components in `src/components/dashboard/`, each receiving data through props.

### Out of scope

- Session creation pages and the session player
- Real data, auth, database, Server Actions

### Done when

- The dashboard looks complete with mock data at 375px, 768px and 1280px, in light and dark mode
- Empty states and locked-session states render correctly, with a quick toggle in mock data to test them
- `npm run build` and `npm run lint` pass

## Notes

- **Locked sessions vs the year filter**: "Reprendre mes sessions" shows the selected year's unfinished sessions plus locked sessions from expired years (their year can't be selected in the switcher).
- **Mock data**: added an expired 2ème année subscription with a locked session, more course stats (two under 10 answers, to check the filter), `dashboardStats.streakDays`, and the `MOCK_EMPTY_STATE` toggle in `src/lib/mock-data.ts`.
- **Mock query layer**: `src/lib/mock-dashboard.ts` derives everything per year (`getDashboardData`, `resolveYear`, active years). `useSelectedYear` now imports from it. This file is what real `src/server` queries will replace.
- **Streak** is not in the Prisma schema. It is mock-only for now and will need a field or a computed query later.
- **Page structure**: the greeting and the dashboard body read `searchParams` inside `<Suspense>` with skeleton fallbacks. The two new-session cards are static, so they are in the prerendered shell and show instantly.
- Two columns start at 1280px (`xl`), not 1024px: with the sidebar open, 1024px leaves too little width for a second column.
- Added `src/lib/format.ts` (French date + relative time) and `src/types/dashboard.ts`. The shadcn `Progress` now passes `value` to Radix so screen readers get the value.
- `/sessions/new/qcm`, `/sessions/new/exam` and the "Reprendre" links will 404 until those pages are built.
- Related specs: @context/features/dashboard-phase-1-spec.md, @context/features/dashboard-phase-2-spec.md

## History

<!--keep this updated earliest to latest -->

- **2026-12-02 – Dashboard UI Phase 1 (completed)**: Foundation for the student dashboard (spec: @context/features/dashboard-phase-1-spec.md). Initialized shadcn/ui (Radix, CSS variables) and installed the base components (button, card, badge, avatar, dropdown-menu, sheet, separator, scroll-area, tooltip, progress, skeleton, select, sidebar, sonner). Added light/dark theming with `next-themes` (light by default) and the brand and question-type colors in `globals.css`, adjusted per mode for WCAG AA contrast. The root layout is in French with the Geist font, `ThemeProvider`, `TooltipProvider` and `Toaster`. Added the `/dashboard` route in the `(student)` group with the empty shell: top bar, a sidebar hidden below 768px, and the main area. Typed mock data in `src/lib/mock-data.ts` (3ème + 4ème année). Research notes in `context/research/dashboard-references.md`: Quizy and AMBOSS could not be opened, so they rely on the screenshots and general knowledge. Rewrote shadcn's `use-mobile.ts` with `useSyncExternalStore` to pass lint.
- **2026-12-02 – Dashboard UI Phase 2 (completed)**: Navigation for the student dashboard (spec: @context/features/dashboard-phase-2-spec.md). Sidebar collapsible to icons (state remembered via the `sidebar_state` cookie, read inside `<Suspense>` for Cache Components), with tooltips when collapsed. It holds the main nav (Tableau de bord, Mes sessions, Favoris, Statistiques, Abonnement), the selected year's modules expanding to their courses in a `scroll-area`, and a subscription status block with a warning badge and "Renouveler" link under 30 days. Top bar: heartbeat-and-check logo, year switcher (active years only, stored in `?year=`), light/dark/system theme toggle, and user menu. Below 1024px the sidebar is a sheet drawer (breakpoint moved from 768px in `use-mobile.ts` and `sidebar.tsx`). Below 768px there is a fixed bottom nav with iOS safe-area insets (`viewportFit: "cover"`). The shell moved to `(student)/layout.tsx`. New `useSelectedYear` hook and `src/lib/navigation.ts`; added the shadcn `collapsible` component. The 4ème année mock subscription expires on 2026-12-20 to show the warning. Links to `/sessions`, `/favorites`, `/statistics`, `/subscription` and `/settings` 404 until those pages exist.
