# current feature

Dashboard UI Redesign: modern, calm visual redesign of `/dashboard` and its shell (sidebar, top bar, bottom nav). **Design only**: every element, text, link and behavior from phases 1–3 stays the same.

Full spec: @context/features/dashboard-redesign-spec.md

## status

In progress

## Goals

- Use the screenshots in `context/screenshot/` for the **feel** only (tinted backgrounds, large rounded cards, hairline borders, icon chips, uppercase eyebrow labels, bold headings, generous spacing). Do not copy their logo, name, slogan, illustrations or text.

### Do not change

- Sections and order: greeting, two new-session cards, "Reprendre mes sessions", "Cours à retravailler", quick stats, "Mes abonnements".
- Sidebar, top bar and bottom nav content.
- French texts, links, `?year=` behavior, locked / empty / loading states, `MOCK_EMPTY_STATE`.
- Component props, `mock-data.ts`, `mock-dashboard.ts`, types, and the `src/components/dashboard/` structure.
- Breakpoints: drawer < 1024px, bottom nav < 768px, two columns ≥ 1280px.

### Design tokens (`globals.css` only)

- Tinted app background; cards one step lighter so they float.
- Radius: cards `rounded-2xl`, buttons/inputs `rounded-xl`, chips `rounded-lg`.
- Hairline low-opacity borders; soft card shadow in light mode, none in dark.
- More spacing: card padding 20–24px desktop / 16px mobile, 24–32px between sections.
- Geist with a clear type scale: title 28–32px bold, card title 16–18px semibold, 11–12px uppercase eyebrows, `tabular-nums` for numbers.
- Keep phase 1 brand and question-type colors; color used sparingly (accents, icon chips, progress, status).
- Dark mode as polished as light: deep tinted background, lighter cards, muted borders, AA contrast.

### Component styling (same elements, new look)

- Shell: tinted sidebar, active nav item as a soft filled pill; top bar transparent with blur and hairline border.
- Greeting: uppercase eyebrow with today's date in French, large bold title.
- New-session cards: hero style, soft tinted gradient, large icon chip, clear primary button.
- Session rows: mode icon tile on the left, name + meta, progress, action on the right, subtle hover.
- Quick stats: label top-left, tinted icon chip top-right, big number.
- Weakest courses: colored dot + course, module underneath, percent on the right, thin rounded bar.
- Subscriptions: clean list with a warning chip for years expiring soon.
- One consistent style for buttons, badges and chips.

### Motion and accessibility

- 150–200ms ease-out transitions, slight card lift on hover (desktop), short staggered fade-in, shimmer skeletons, `prefers-reduced-motion` respected.
- Visible focus rings, WCAG AA contrast in both themes, no information by color alone.

### Out of scope

- New sections, widgets, data or features (only approved optional suggestions)
- Session creation pages, session player
- Real data, auth, database

### Done when

- Every element from phases 1–3 is still present and works the same
- Modern and consistent at 375px, 768px and 1280px, light and dark
- Empty, locked and loading states restyled too
- `npm run build` and `npm run lint` pass

## Notes

- **No optional suggestions approved yet**: none are ticked in the spec, so none will be built. Tick them in @context/features/dashboard-redesign-spec.md to add any.
- **Open decision, accent color**: keep Tachy red as the UI accent, or use a calm teal/green accent and keep red only for the logo and "wrong" states. Until decided, the redesign keeps red as the brand accent. All UI accents go through `--primary`, `--ring` and `--sidebar-accent*` in `globals.css`, so switching is a token-only change.
- **Tokens**: warm tinted background (light and dark), white / lighter cards with hairline borders, `--radius` 0.75rem, `shadow-card` / `shadow-card-hover` (light only), `eyebrow` utility, `animate-rise-in` (staggered section entrance, `motion-safe:` only) and `animate-shimmer` (skeletons, hidden with reduced motion).
- **shadcn primitives restyled**: `card.tsx` (rounded-2xl, border, soft shadow, 20px padding from md), `badge.tsx` (rounded-md instead of pill), `skeleton.tsx` (shimmer instead of pulse).
- **One prop added**: `Greeting` takes `now` to show the date eyebrow ("mercredi 2 décembre") required by the spec. New `formatLongDate` in `src/lib/format.ts`.
- Restyles with icons only (no new texts or elements): mode icon tile on session rows (lock tile when locked), colored dot on weak courses, graduation-cap chip on subscriptions, logo mark in a tinted chip.
- Related specs: @context/features/dashboard-phase-1-spec.md, @context/features/dashboard-phase-2-spec.md, @context/features/dashboard-phase-3-spec.md

## History

<!--keep this updated earliest to latest -->

- **2026-12-02 – Dashboard UI Phase 1 (completed)**: Foundation for the student dashboard (spec: @context/features/dashboard-phase-1-spec.md). Initialized shadcn/ui (Radix, CSS variables) and installed the base components (button, card, badge, avatar, dropdown-menu, sheet, separator, scroll-area, tooltip, progress, skeleton, select, sidebar, sonner). Added light/dark theming with `next-themes` (light by default) and the brand and question-type colors in `globals.css`, adjusted per mode for WCAG AA contrast. The root layout is in French with the Geist font, `ThemeProvider`, `TooltipProvider` and `Toaster`. Added the `/dashboard` route in the `(student)` group with the empty shell: top bar, a sidebar hidden below 768px, and the main area. Typed mock data in `src/lib/mock-data.ts` (3ème + 4ème année). Research notes in `context/research/dashboard-references.md`: Quizy and AMBOSS could not be opened, so they rely on the screenshots and general knowledge. Rewrote shadcn's `use-mobile.ts` with `useSyncExternalStore` to pass lint.
- **2026-12-02 – Dashboard UI Phase 2 (completed)**: Navigation for the student dashboard (spec: @context/features/dashboard-phase-2-spec.md). Sidebar collapsible to icons (state remembered via the `sidebar_state` cookie, read inside `<Suspense>` for Cache Components), with tooltips when collapsed. It holds the main nav (Tableau de bord, Mes sessions, Favoris, Statistiques, Abonnement), the selected year's modules expanding to their courses in a `scroll-area`, and a subscription status block with a warning badge and "Renouveler" link under 30 days. Top bar: heartbeat-and-check logo, year switcher (active years only, stored in `?year=`), light/dark/system theme toggle, and user menu. Below 1024px the sidebar is a sheet drawer (breakpoint moved from 768px in `use-mobile.ts` and `sidebar.tsx`). Below 768px there is a fixed bottom nav with iOS safe-area insets (`viewportFit: "cover"`). The shell moved to `(student)/layout.tsx`. New `useSelectedYear` hook and `src/lib/navigation.ts`; added the shadcn `collapsible` component. The 4ème année mock subscription expires on 2026-12-20 to show the warning. Links to `/sessions`, `/favorites`, `/statistics`, `/subscription` and `/settings` 404 until those pages exist.
- **2026-12-02 – Dashboard UI Phase 3 (completed)**: Dashboard content (spec: @context/features/dashboard-phase-3-spec.md). Greeting ("Bonjour {prénom} 👋"), two new-session cards (QCM / examen) in the static shell so they show instantly, "Reprendre mes sessions" (mode badge, progress "34/80", relative French date, "Reprendre"; locked sessions from expired years show a lock and "Renouveler"), quick stats (questions répondues, taux de réussite global, sessions terminées, série de jours), "Cours à retravailler" (5 lowest, ≥ 10 answers, red/orange/green bars, "S'entraîner"), and "Mes abonnements" ("Activer un code"). Every section has a skeleton and empty state; `MOCK_EMPTY_STATE` in `mock-data.ts` toggles empty states. Two columns from 1280px. Components in `src/components/dashboard/` take props; `src/lib/mock-dashboard.ts` derives data per `?year=` and is what real queries will replace. Added `src/lib/format.ts` and `src/types/dashboard.ts`; shadcn `Progress` now passes `value` to Radix. Fix: `await connection()` before `Date.now()` so Cache Components renders the dashboard data per request. Streak is mock-only (no Prisma field yet). Added the redesign spec @context/features/dashboard-redesign-spec.md for the next feature.
