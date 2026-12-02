# Dashboard UI Redesign Spec

## Overview

Visual redesign of the student dashboard (`/dashboard`) and its shell (sidebar, top bar, bottom nav).
The goal is a modern, calm, premium look.

**This is a design-only change.** Every element, section, text, link, data field and behavior built in phases 1–3 stays exactly as it is. Only styling changes: colors, spacing, typography, radius, shadows, icons, hover/focus states, and animations.

## Inspiration

Use the screenshots in `context/screenshot/` as the visual reference:

- `website-dahboared-ui.PNG`, `website-dahsboared-ui2.PNG`: dashboard look
- `website-qcms-ui.PNG`, `website-qcms2-ui.PNG`: overall visual language (cards, chips, soft tinted states)

Take the **feel**, not the content: soft tinted backgrounds, large rounded cards, hairline borders, icon chips, small uppercase labels above titles, big bold headings, generous spacing.
Do **not** copy their logo, name ("medqcm"), slogan, illustrations or text. Keep the TachyQCM brand.

## Do not change

- The sections and their order: greeting, the two new-session cards, "Reprendre mes sessions", "Cours à retravailler", quick stats, "Mes abonnements"
- Sidebar content: main nav, modules list per year, subscription status block
- Top bar content: menu button, logo, year switcher, theme toggle, user menu
- Bottom navigation items (mobile)
- All French texts, links, `?year=` behavior, locked / empty / loading states, `MOCK_EMPTY_STATE`
- Component props, data files (`mock-data.ts`, `mock-dashboard.ts`), types, and the `src/components/dashboard/` structure
- Breakpoints: drawer below 1024px, bottom nav below 768px, two columns from 1280px

## Design requirements

### Design tokens (in `globals.css`, `@theme` / CSS variables only)

- **Surfaces**: app background slightly tinted (not pure white / pure black); cards one step lighter (light) or lighter gray-green (dark), so cards float on the page.
- **Radius**: cards `rounded-2xl`, buttons and inputs `rounded-xl`, chips `rounded-lg`.
- **Borders**: 1px hairline borders at low opacity instead of strong rings.
- **Shadows**: very soft shadow on cards in light mode; none in dark mode (use border + surface contrast).
- **Spacing**: more breathing room (card padding 20–24px desktop, 16px mobile; 24–32px between sections).
- **Typography**: keep Geist. Clear scale: page title 28–32px bold, card title 16–18px semibold, eyebrow labels 11–12px uppercase with letter spacing, numbers with `tabular-nums`.
- **Color**: keep the brand and question-type colors from phase 1 (contrast-checked). Use color sparingly: neutral UI, color only for accents, icon chips, progress and status.

### Dark mode

Dark mode must look as polished as the screenshots: deep tinted background, slightly lighter cards, muted borders, accents that pass WCAG AA.

### Component styling (same elements, new look)

- **Shell**: sidebar on a tinted surface, active nav item as a filled soft pill with accent text; top bar transparent with blur and a hairline bottom border.
- **Greeting**: small uppercase eyebrow above the title (today's date in French), large bold "Bonjour {prénom} 👋".
- **New-session cards**: hero-style cards with a soft tinted gradient background, large icon chip, bold title, clear primary button.
- **Session rows**: icon tile per mode on the left, name + meta in the middle, progress, action on the right; subtle hover background.
- **Quick stats**: label top-left, tinted icon chip top-right, big number below.
- **Weakest courses**: colored dot + course name, module underneath, percent on the right, thin rounded bar.
- **Subscriptions card**: clean list with a warning chip for years expiring soon.
- **Buttons, badges, chips**: one consistent style across the page.

### Motion

- Transitions 150–200ms ease-out on hover and focus.
- Cards lift slightly on hover (desktop only).
- Sections fade in with a short stagger on first load.
- Skeletons use a soft shimmer.
- Respect `prefers-reduced-motion` (no movement, instant states).

### Accessibility

- Visible focus rings on everything interactive.
- Text contrast WCAG AA in both themes.
- No information conveyed by color alone (keep the percent text, badges and icons).

## Out of scope

- New sections, widgets, data or features (see "Optional suggestions" below; only build the ones I approve)
- Session creation pages, session player
- Real data, auth, database

## Done when

- Every element from phases 1–3 is still present and works the same
- The dashboard looks modern and consistent at 375px, 768px and 1280px, in light and dark mode
- Empty, locked and loading states are restyled too
- `npm run build` and `npm run lint` pass

## Optional suggestions (not part of this spec until approved)

Tick the ones to include:

- [ ] Brand accent: keep Tachy red as the main accent, or switch the UI accent to a calm teal/green like the screenshots and keep red only for the logo and "wrong" states
- [ ] Breadcrumb in the top bar: "Espace étudiant / Tableau de bord"
- [ ] Year card at the top of the sidebar (icon chip + year name + "Médecine · 2026–27") in addition to the top bar switcher
- [ ] User card pinned at the bottom of the sidebar (avatar, name, year · faculty)
- [ ] Small trend under each stat ("+12 % ce mois") once real data exists
- [ ] Accuracy chart (weekly success rate) in the right column
- [ ] Session score on the right of completed sessions ("82 % score")
- [ ] Daily goal ring ("12/20 questions aujourd'hui")
- [ ] Global search with ⌘K / Ctrl+K
- [ ] Notifications bell (new exams added, subscription expiring)
- [ ] Small line illustrations for empty states
- [ ] Bottom nav: active item as a pill with a filled icon, plus a central "+" button to create a session

## References

- @context/screenshot/website-dahboared-ui.PNG
- @context/screenshot/website-dahsboared-ui2.PNG
- @context/screenshot/website-qcms-ui.PNG
- @context/screenshot/website-qcms2-ui.PNG
- @context/research/dashboard-references.md
- @context/features/dashboard-phase-1-spec.md
- @context/features/dashboard-phase-2-spec.md
- @context/features/dashboard-phase-3-spec.md
