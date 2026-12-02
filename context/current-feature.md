# current feature

Dashboard UI Phase 1: foundation for the student dashboard (phase 1 of 3). Sets up shadcn/ui, theming, global styles, the `/dashboard` route and the empty layout shell. No real features yet.

Full spec: @context/features/dashboard-phase-1-spec.md

## status

In progress

## Goals

- **Research first**: summarize 5–10 dashboard patterns worth reusing from Quizzy, MedSpace, AMBOSS, UWorld, Lecturio, Anki and Quizlet (sidebar, "new session" action, progress and weak topics, mobile). Ideas only, no copied logos, colors, illustrations or text. Do not invent details about a site that can't be opened. Save to `context/research/dashboard-references.md`.
- **shadcn/ui** initialized (Tailwind CSS v4, CSS variables enabled).
- **Install shadcn components**: `button`, `card`, `badge`, `avatar`, `dropdown-menu`, `sheet`, `separator`, `scroll-area`, `tooltip`, `progress`, `skeleton`, `select`, `sidebar`, `sonner`.
- **Theme**:
  - Light mode by default, class-based dark mode with `next-themes`. Dark mode must look as good as light mode.
  - Brand and question-type colors as CSS variables in `globals.css`, usable from Tailwind: `--color-brand` #ef4444, `--color-qcm` #3b82f6, `--color-qcs` #8b5cf6, `--color-qroc` #f97316, `--color-cas-clinique` #ec4899, `--color-correct` #10b981, `--color-wrong` #ef4444. Adjust shades for contrast in both modes.
- **Root layout**: `<html lang="fr">`, one sans-serif font via `next/font`, `ThemeProvider` and the sonner `Toaster`.
- **Dashboard route**: `src/app/(student)/dashboard/page.tsx` with its own `layout.tsx`.
- **Layout shell**:
  - Sidebar area on the left (fixed width on desktop), hidden below 768px (placeholder only; drawer and bottom nav come in phase 2).
  - Top bar: **TachyQCM** on the left, placeholders for the year switcher and user menu on the right.
  - Main content area.
  - Placeholders: an `<h2>` "Sidebar" in the sidebar and "Main" in the main area. Nothing else.
- **Mock data**: `src/lib/mock-data.ts` with typed data matching the Prisma models: one student, two active subscriptions (e.g. 3ème and 4ème année) with expiry dates, modules and courses for those years, four recent sessions (mix of `BY_QCM` / `BY_EXAM`, with progress), per-course stats with some weak courses. Not used in any component yet.

### Out of scope

- Real sidebar content and navigation (phase 2)
- Dashboard widgets: new-session cards, recent sessions, stats (phase 3)
- Auth, database queries, Server Actions

### Done when

- `npm run dev` shows `/dashboard` with the empty layout shell in light and dark mode
- Layout does not break at 375px, 768px and 1280px
- `npm run build` and `npm run lint` pass

## Notes

- `src/lib/mock-data.ts` updated to the spec: active subscriptions for 3ème and 4ème année, modules and courses for both.
- Research: Quizy (403) and AMBOSS (404) could not be opened; MedSpace is an empty JS shell. Notes rely on the screenshots plus general knowledge, marked as such.
- Brand/question-type colors use darker shades in light mode and lighter ones in dark mode for WCAG AA text contrast.
- shadcn's generated `src/hooks/use-mobile.ts` was rewritten with `useSyncExternalStore` to pass the `react-hooks/set-state-in-effect` lint rule.
- Related specs: @context/features/dashboard-phase-2-spec.md, @context/features/dashboard-phase-3-spec.md

## History

<!--keep this updated earliest to latest -->
