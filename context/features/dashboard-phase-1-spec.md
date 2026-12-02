# Dashboard UI Phase 1 Spec

## Overview

This is phase 1 of 3 for the TachyQCM student dashboard.

Phase 1 sets up the foundation only: shadcn/ui, theming, global styles, the `/dashboard` route and the empty layout shell. No real features yet.

## Before you start: research similar apps

Before writing any code, look at how existing medical QCM / question-bank apps lay out their student dashboard, and write a short summary (5–10 bullet points) of the patterns worth reusing. Do this research only once; phases 2 and 3 reuse the same notes.

Look at:

- **Quizzy** and **MedSpace**: Algerian QCM apps for medical students, our direct competitors
- **AMBOSS**, **UWorld**, **Lecturio**: international medical question banks with mature dashboards
- **Anki** / **Quizlet**: for "continue where you left off" and progress patterns

Focus on:

- how the sidebar is organized
- how the "start a new session" action is shown
- how progress and weak topics are displayed
- how they handle mobile

Rules:

- Take **ideas and patterns only**. Do **not** copy logos, brand colors, illustrations or text from any of these products.
- If you cannot open a site, say so and continue with what you know. Do not invent details about it.
- Save the summary to `context/research/dashboard-references.md`.

## Requirements for phase 1

- **shadcn/ui initialization** (Tailwind CSS v4, CSS variables enabled)
- **Install these shadcn components** (installed now, used in phases 2 and 3):
  `button`, `card`, `badge`, `avatar`, `dropdown-menu`, `sheet`, `separator`, `scroll-area`, `tooltip`, `progress`, `skeleton`, `select`, `sidebar`, `sonner`
- **Theme**:
  - Light mode by default, with dark mode available (class-based, using `next-themes`). Students revise at night, so dark mode must look as good as light mode.
  - Add our brand and question-type colors as CSS variables in `globals.css`, usable from Tailwind:

    ```css
    --color-brand: #ef4444;        /* Tachy red, heartbeat */
    --color-qcm: #3b82f6;          /* Blue */
    --color-qcs: #8b5cf6;          /* Purple */
    --color-qroc: #f97316;         /* Orange */
    --color-cas-clinique: #ec4899; /* Pink */
    --color-correct: #10b981;      /* Emerald */
    --color-wrong: #ef4444;        /* Red */
    ```

    Adjust shades if needed so text on them passes contrast in both light and dark mode.
- **Root layout**:
  - `<html lang="fr">` (the UI is in French)
  - one clean sans-serif font via `next/font`
  - `ThemeProvider` and the `Toaster` (sonner)
- **Dashboard route** at `/dashboard`, inside a `(student)` route group: `src/app/(student)/dashboard/page.tsx` with its own `layout.tsx`.
- **Main dashboard layout**:
  - a sidebar area on the left (fixed width on desktop)
  - a top bar with the app name **TachyQCM** on the left, and placeholders for the year switcher and user menu on the right
  - the main content area
  - Mobile-first: below 768px, the sidebar is hidden. Only a placeholder for it is needed now; the drawer and bottom navigation come in phase 2.
- **Placeholders**: just an `<h2>` with "Sidebar" in the sidebar area and "Main" in the main area. Nothing else.
- **Mock data file**: create `src/lib/mock-data.ts` with typed mock data for phases 2 and 3. Its shapes must match the Prisma models in the project overview.
  - Include: one student, two active subscriptions (e.g. 3ème année and 4ème année) with expiry dates, modules and courses for those years, four recent study sessions (mix of `BY_QCM` and `BY_EXAM`, with progress), and per-course stats with some weak courses.
  - Do not use it in any component yet.

## Out of scope for phase 1

- Real sidebar content and navigation (phase 2)
- Dashboard widgets: new-session cards, recent sessions, stats (phase 3)
- Auth, database queries, Server Actions

## Done when

- `npm run dev` shows `/dashboard` with the empty layout shell in both light and dark mode
- The layout does not break at 375px, 768px and 1280px widths
- `npm run build` and `npm run lint` pass

## References

- @context/medecine-overview.md (project overview: UI/UX guidelines, layout sketch, colors, data models)
- @context/research/dashboard-references.md (created in this phase)
- @src/lib/mock-data.ts (created in this phase)
- @context/features/dashboard-phase-2-spec.md
- @context/features/dashboard-phase-3-spec.md
