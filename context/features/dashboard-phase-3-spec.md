# Dashboard UI Phase 3 Spec

## Overview

This is phase 3 of 3 for the TachyQCM student dashboard.

Phase 3 fills the **main area** with the dashboard content. It uses mock data only.

Re-read `context/research/dashboard-references.md` and apply the relevant patterns for session entry points, progress and weak topics.

## Requirements for phase 3

All content respects the year selected in the top bar (`?year=`).

### 1. Greeting

- "Bonjour {prénom} 👋" and a short subtitle such as "Prêt pour une session ?"

### 2. New session cards (the two main actions)

Two large cards, side by side on desktop and stacked on mobile:

- **Session par QCM**: icon, short description ("Choisis tes cours, tes années et tes types de questions"), button → `/sessions/new/qcm`
- **Session par examen**: icon, short description ("Refais un examen complet : P1 à P6, rattrapage"), button → `/sessions/new/exam`

These are the most important elements on the page and must be visible without scrolling on mobile.

### 3. Continue your sessions

- The 3–4 most recent unfinished sessions from mock data.
- Each row shows:
  - the session name
  - a mode badge (QCM / Examen)
  - a progress bar with "34/80"
  - the last-activity date (relative, in French: "il y a 2 h")
  - a "Reprendre" button
- A locked session (its year's subscription expired) shows a lock icon and a "Renouveler" link instead of "Reprendre".
- Empty state: a friendly message and a button to create the first session.

### 4. Quick stats

Three or four small stat cards:

- Questions répondues
- Taux de réussite global
- Sessions terminées
- Série de jours (streak)

### 5. Weakest courses

- The 5 courses with the lowest success rate (only courses with at least 10 answered questions).
- Each row shows: course name, module, success % with a colored bar (red < 50%, orange < 70%, green ≥ 70%), and a "S'entraîner" button that will later create a session for that course.

### 6. Subscriptions

- A small card listing the student's active years with expiry dates, and a "Activer un code" button → `/subscription`.

### General

- Use `skeleton` loading states for every section, so the layout is ready for real data later.
- Use the question-type and correct/wrong colors defined in phase 1.
- Layout: two columns on desktop (main content + a narrower right column for stats and subscriptions), one column on mobile.
- All text in French.
- Keep components small and placed in `src/components/dashboard/`, each receiving its data through props so mock data can later be swapped for real queries.

## Out of scope for phase 3

- The session creation pages and the session player
- Real data, auth, database, Server Actions

## Done when

- The dashboard looks complete with mock data at 375px, 768px and 1280px, in light and dark mode
- The empty states and locked-session states render correctly. Add a quick toggle in mock data to test them.
- `npm run build` and `npm run lint` pass

## References

- @context/medecine-overview.md
- @context/research/dashboard-references.md
- @src/lib/mock-data.ts
- @context/features/dashboard-phase-1-spec.md
- @context/features/dashboard-phase-2-spec.md
