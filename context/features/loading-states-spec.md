# Loading States Spec

## Overview

Whenever the app is waiting (a page loading, a section loading, a click that navigates or saves), the student sees it immediately:

- **Sections and pages** show a **skeleton** in the shape of the content that is coming.
- **Buttons and links** that wait show a small **spinner inside the button**.
- **Changing year** keeps the current content on screen, dimmed, instead of flashing skeletons.

The goal is "something reacts within 100 ms of every click", without flicker: fast actions show no loader at all.

**Keep the current design.** Skeletons reuse the existing `Skeleton` component (shimmer from the redesign); spinners use the existing tokens. No new dependency.

## Current state

- Dashboard sections already stream inside `<Suspense>` with matching skeletons: `GreetingSkeleton`, `ContinueSessionsSkeleton`, `QuickStatsSkeleton`, `WeakestCoursesSkeleton`, `SubscriptionsCardSkeleton` (`src/components/dashboard/`), combined in `DashboardBodySkeleton` (`src/app/(student)/dashboard/page.tsx`).
- The shell fallback (`ShellFallback` in `src/app/(student)/layout.tsx`) is three empty boxes: no sidebar items, no top bar content, no page skeleton.
- No `loading.tsx` anywhere: navigating to a dynamic page waits on the old page with no feedback.
- No spinner and no pending state on any button or link. Almost every "button" is a `<Link>` styled as a button (`Reprendre`, `S'entraîner`, `Créer une session`, `Choisir un examen`, `Renouveler`, `Activer un code`, sidebar and bottom nav items, sidebar courses).
- The year switcher changes `?year=` through the router; nothing shows while the new year's data loads.
- There are no forms or Server Actions yet; the first ones (redeem a code, create a session) come with the next features.

## Requirements

### 1. Shared building blocks (`src/components/shared/`)

**`Spinner`**

- Lucide `LoaderCircle` with `animate-spin`, size from a `size` prop (default `size-4`, matches button icons).
- `motion-reduce:animate-none` + reduced opacity: no spinning for users who ask for less motion.
- `aria-hidden` by default; the element that waits carries the accessible state (see below).

**`PendingLinkIndicator`** (client)

- Uses `useLinkStatus()` from `next/link`; must be rendered **inside** a `<Link>`.
- Always rendered at a fixed size, toggles `opacity` (spinner visible only when `pending`), so the link never changes width (no layout shift, per the Next docs).
- Shows only after a short delay (~150 ms, CSS `transition-delay`), so fast navigations show nothing.
- Variant for icon-only places (collapsed sidebar, bottom nav): the spinner replaces the icon instead of sitting next to it.

**`Button` `loading` prop** (`src/components/ui/button.tsx`)

- `loading?: boolean`: disables the button, sets `aria-busy="true"` and `aria-disabled`, and shows the `Spinner` in place of the leading icon (or before the label when there is none). The label stays, so the width doesn't jump.
- Prevents double submits: a loading button ignores clicks.
- For forms, a small `SubmitButton` (client) reads `useFormStatus()` and passes `loading` automatically. Server Actions called from a click use `useTransition` and pass `isPending`.
- Not used yet by any screen (no forms exist); it is ready for "Activer un code" and "Créer la session" in the next features.

### 2. Route skeletons: `loading.tsx`

- Add `src/app/(student)/dashboard/loading.tsx` rendering the same skeleton as today's page fallbacks (greeting + body), so navigating back to the dashboard from another page is instant.
- **Rule for every new student page** (`/sessions`, `/favorites`, `/statistics`, `/subscription`, `/settings`, the session player): it ships with a `loading.tsx` whose skeleton matches its layout, and each slow section inside the page has its own `<Suspense>` + skeleton, like the dashboard.
- Check `node_modules/next/dist/docs/` (`loading.js`, Cache Components) for how `loading.tsx` interacts with `cacheComponents` and partial prerendering before adding it.

### 3. Shell skeleton

Replace the empty `ShellFallback` with a real skeleton of the shell, shown on the very first load:

- Top bar: logo chip, year-switcher pill, theme and avatar circles.
- Sidebar (≥ 1024px): 5 nav rows (icon + label), a "MODULES" label and 4 module rows, the subscription block at the bottom. Respects the collapsed state when the cookie says so (icons only).
- Bottom nav (< 768px): 4 icon + label placeholders.
- Main area: the dashboard skeleton (greeting + body), so the first paint already looks like the page.

### 4. Pending feedback on links and buttons

Add `PendingLinkIndicator` to:

| Where | How it shows |
| --- | --- |
| Dashboard CTAs: `Créer une session`, `Choisir un examen`, `Reprendre`, `S'entraîner`, `Renouveler`, `Activer un code` | Spinner replaces the trailing/leading icon inside the button |
| Sidebar main nav and "Mes sessions" sub-items | Spinner replaces the item icon |
| Sidebar courses (under a module) | Small spinner at the end of the row |
| Bottom nav items | Spinner replaces the icon |
| Session rows (whole row is a link) | Spinner replaces the play/arrow icon |

- The clicked item also gets `aria-busy="true"` while pending.
- Only the last clicked link shows its pending state (Next behavior); that's expected.
- Links whose target is prefetched skip the pending state entirely: that is the desired behavior (instant = no loader).

### 5. Year switcher

- Switching year runs inside `startTransition`, so React keeps the current dashboard on screen instead of falling back to skeletons.
- While pending: the year-switcher shows the `Spinner` next to the year name and is `aria-busy`; the page content (the `<main>` area, not the shell) gets `opacity-60` + `pointer-events-none` with a 150 ms transition, delayed ~150 ms like the links.
- When the new year's data arrives, everything updates at once.

### 6. Accessibility

- One polite live region in the shell (`role="status"`, visually hidden) announces "Chargement…" when a navigation or a year switch is pending, and nothing when it finishes quickly.
- Skeleton containers have `aria-busy="true"` and an `sr-only` "Chargement de {section}…" label; the shimmer blocks themselves are `aria-hidden`.
- All motion (shimmer, spin, fade) respects `prefers-reduced-motion`.

## Out of scope

- A global top progress bar (thin bar under the top bar during navigation). Possible later if the inline indicators are not enough; not built now.
- Optimistic UI (showing the result before the server answers), e.g. ticking an answer in the session player: belongs to the session player feature.
- Loading states of pages that don't exist yet: they follow the rule in section 2 when they are built.

## Acceptance criteria

- Throttled network (DevTools "Slow 4G"):
  - first load of `/dashboard` shows the shell skeleton, then the section skeletons, then content, with no layout jump between steps;
  - clicking any link in section 4 shows the spinner inside it within ~150 ms, and the button/link keeps its size;
  - switching year keeps the old content dimmed with a spinner in the switcher, then swaps to the new year.
- Normal network on a prefetched link: no spinner flash.
- `Button loading` disables the button, shows the spinner, keeps the width, and a second click does nothing (checked on a temporary test button, removed before commit).
- With "reduce motion" on: no spinning, no shimmer movement; states are still visible.
- Screen reader: pending navigation announces "Chargement…" once; skeleton sections are announced as loading.
- Light and dark mode, at 375px, 768px and 1280px.
- `npm run lint` and `npm run build` pass.

## References

- @src/app/(student)/layout.tsx, @src/app/(student)/dashboard/page.tsx
- @src/components/ui/button.tsx, @src/components/ui/skeleton.tsx
- @src/components/dashboard/ (existing skeletons), @src/components/layout/ (sidebar, bottom nav, year switcher)
- Next docs: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-link-status.md`, `.../03-file-conventions/loading.md`
