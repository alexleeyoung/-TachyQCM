# Dashboard UI Phase 2 Spec

## Overview

This is phase 2 of 3 for the TachyQCM student dashboard.

Phase 2 builds the **navigation**: the sidebar, the top bar and mobile navigation. It uses mock data only.

Re-read `context/research/dashboard-references.md` from phase 1 and apply the relevant sidebar and navigation patterns.

## Requirements for phase 2

### Sidebar (desktop ≥ 1024px)

Use the shadcn `sidebar` component. It is collapsible to icons only, and the collapsed state is remembered.

**Main navigation** (with lucide icons, active item highlighted):

- Tableau de bord → `/dashboard`
- Mes sessions → `/sessions`
- Favoris → `/favorites`
- Statistiques → `/statistics`
- Abonnement → `/subscription`

**Modules section**:

- Lists the modules of the **currently selected study year**, from mock data.
- Each module expands to show its courses.
- Scrollable with `scroll-area` when the list is long.

**Bottom of the sidebar**:

- A small subscription status block for the selected year, e.g. "3ème année · expire le 14/09/2027".
- If the year expires in less than 30 days, show a warning badge and a "Renouveler" link.

### Top bar

- **Left**: TachyQCM logo or wordmark. A heartbeat line ending in a ✓ is fine as a simple SVG placeholder.
- **Right**:
  - **Year switcher** (`select`): lists only the years the student has an active subscription for. Changing it updates the modules in the sidebar. Store the selected year in the URL (`?year=3a`) so it survives refresh.
  - **Theme toggle** (light / dark / system).
  - **User menu** (`avatar` + `dropdown-menu`): name, email, Paramètres, Appareils connectés, Se déconnecter. Links can be placeholders.

### Tablet (768–1023px)

- The sidebar becomes a `sheet` drawer, opened from a menu button in the top bar.

### Mobile (< 768px)

- A fixed **bottom navigation bar** with 4 items: Accueil, Sessions, Stats, Profil.
- The modules list is reachable from the drawer.
- Respect the safe-area insets on iOS.

### General

- Every interactive element is keyboard accessible and has visible focus styles.
- Add tooltips on icon-only items when the sidebar is collapsed.
- The main area still shows only the "Main" placeholder.

## Out of scope for phase 2

- Dashboard widgets (phase 3)
- Real data, auth, database

## Done when

- Navigation works at 375px, 768px and 1280px, in light and dark mode
- Switching the year updates the sidebar modules and the URL
- `npm run build` and `npm run lint` pass

## References

- @context/medecine-overview.md
- @context/research/dashboard-references.md
- @src/lib/mock-data.ts
- @context/features/dashboard-phase-1-spec.md
- @context/features/dashboard-phase-3-spec.md
