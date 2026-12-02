# current feature

Dashboard UI Phase 2: navigation for the student dashboard (phase 2 of 3). Builds the sidebar, the top bar and mobile navigation, using mock data only.

Full spec: @context/features/dashboard-phase-2-spec.md

## status

In progress

## Goals

- Re-read `context/research/dashboard-references.md` and apply its sidebar and navigation patterns.

### Sidebar (desktop ≥ 1024px)

- shadcn `sidebar`, collapsible to icons only, collapsed state remembered.
- **Main navigation** (lucide icons, active item highlighted): Tableau de bord → `/dashboard`, Mes sessions → `/sessions`, Favoris → `/favorites`, Statistiques → `/statistics`, Abonnement → `/subscription`.
- **Modules section**: modules of the currently selected study year (mock data), each expandable to its courses, scrollable with `scroll-area`.
- **Bottom**: subscription status for the selected year, e.g. "3ème année · expire le 14/09/2027". Under 30 days left: warning badge + "Renouveler" link.

### Top bar

- **Left**: TachyQCM logo or wordmark (simple SVG placeholder: heartbeat line ending in a ✓).
- **Right**:
  - **Year switcher** (`select`): only years with an active subscription. Changing it updates the sidebar modules. Selected year stored in the URL (`?year=3a`) so it survives refresh.
  - **Theme toggle**: light / dark / system.
  - **User menu** (`avatar` + `dropdown-menu`): name, email, Paramètres, Appareils connectés, Se déconnecter (placeholder links).

### Tablet (768–1023px)

- Sidebar becomes a `sheet` drawer, opened from a menu button in the top bar.

### Mobile (< 768px)

- Fixed bottom navigation with 4 items: Accueil, Sessions, Stats, Profil.
- Modules list reachable from the drawer.
- Respect iOS safe-area insets.

### General

- Every interactive element is keyboard accessible with visible focus styles.
- Tooltips on icon-only items when the sidebar is collapsed.
- Main area still shows only the "Main" placeholder.

### Out of scope

- Dashboard widgets (phase 3)
- Real data, auth, database

### Done when

- Navigation works at 375px, 768px and 1280px, in light and dark mode
- Switching the year updates the sidebar modules and the URL
- `npm run build` and `npm run lint` pass

## Notes

- Drawer breakpoint moved to 1024px: `useIsMobile` uses 1024 and the desktop sidebar in `sidebar.tsx` uses `lg:` instead of `md:`.
- The shell moved from `(student)/dashboard/layout.tsx` to `(student)/layout.tsx` so future student pages share the navigation.
- Collapsed state: the shadcn `sidebar_state` cookie is read with `cookies()` inside a `<Suspense>` (required by Cache Components). `/dashboard` is now a partial prerender.
- Selected year: `useSelectedYear` (`src/hooks/use-selected-year.ts`) reads `?year=`, falls back to the first active year, and nav links keep the `year` param.
- Mock data: the 4ème année subscription now expires on 2026-12-20 so the "Renouveler" warning can be seen.
- Added the shadcn `collapsible` component for expandable modules.
- `/sessions`, `/favorites`, `/statistics`, `/subscription` and `/settings` don't exist yet, so those links 404 until their pages are built.
- Related specs: @context/features/dashboard-phase-1-spec.md, @context/features/dashboard-phase-3-spec.md

## History

<!--keep this updated earliest to latest -->

- **2026-12-02 – Dashboard UI Phase 1 (completed)**: Foundation for the student dashboard (spec: @context/features/dashboard-phase-1-spec.md). Initialized shadcn/ui (Radix, CSS variables) and installed the base components (button, card, badge, avatar, dropdown-menu, sheet, separator, scroll-area, tooltip, progress, skeleton, select, sidebar, sonner). Added light/dark theming with `next-themes` (light by default) and the brand and question-type colors in `globals.css`, adjusted per mode for WCAG AA contrast. The root layout is in French with the Geist font, `ThemeProvider`, `TooltipProvider` and `Toaster`. Added the `/dashboard` route in the `(student)` group with the empty shell: top bar, a sidebar hidden below 768px, and the main area. Typed mock data in `src/lib/mock-data.ts` (3ème + 4ème année). Research notes in `context/research/dashboard-references.md`: Quizy and AMBOSS could not be opened, so they rely on the screenshots and general knowledge. Rewrote shadcn's `use-mobile.ts` with `useSyncExternalStore` to pass lint.
