# current feature

<!-- Feature name and a short description -->

## status

<!--Not Started | in progress | completed -->

## Goals

<!-- Goals and requirements -->

## Notes

<!-- any extra notes-->

## History

<!--keep this updated earliest to latest -->

- **2026-12-02 – Dashboard UI Phase 1 (completed)**: Foundation for the student dashboard (spec: @context/features/dashboard-phase-1-spec.md). Initialized shadcn/ui (Radix, CSS variables) and installed the base components (button, card, badge, avatar, dropdown-menu, sheet, separator, scroll-area, tooltip, progress, skeleton, select, sidebar, sonner). Added light/dark theming with `next-themes` (light by default) and the brand and question-type colors in `globals.css`, adjusted per mode for WCAG AA contrast. The root layout is in French with the Geist font, `ThemeProvider`, `TooltipProvider` and `Toaster`. Added the `/dashboard` route in the `(student)` group with the empty shell: top bar, a sidebar hidden below 768px, and the main area. Typed mock data in `src/lib/mock-data.ts` (3ème + 4ème année). Research notes in `context/research/dashboard-references.md`: Quizy and AMBOSS could not be opened, so they rely on the screenshots and general knowledge. Rewrote shadcn's `use-mobile.ts` with `useSyncExternalStore` to pass lint.
