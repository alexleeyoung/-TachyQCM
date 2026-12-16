# Faculty travel splash: the cat walks from one faculty to the other

Builds on the visits (@context/features/cross-faculty-roadmap.md, parts 1–3) and the cat badge logo (`src/components/brand/LogoMark.tsx`).

## Overview

When a student moves from one faculty to another (e.g. from **Alger** to **Oran**), a short **full-screen splash** plays while the new faculty loads: a night sky with the moon and twinkling stars, a whole round **planet** in the middle, **two houses** standing on it (the faculty being left on the left, the faculty being opened on the right, each with its **name in a tag above it**), and the **TachyQCM cat** walking over the top of the planet from the first house to the second. The cat goes into the second house, its door lights up, and the student lands in Oran.

It shows that a visit is a move to another faculty space (its own questions, sessions and comments), and gives the faculty change a friendly brand moment instead of a blank reload.

Client only: no server change, no data, no migration.

## Owner decisions

- **J1 When it plays (recommended, applied)**: every student faculty change made from the "Autres facultés" menu: top bar `StudentFacultySwitcher`, phone user menu `FacultyMenuItems`, sidebar / drawer `SidebarOtherFaculties` (both groups, "Ma faculté" and "Visiter"). Never from the picker `/`, login / `/continue`, the faculty landing pages, emails or notifications, the back button, staff work areas, a click on the current faculty, or a click that opens a new tab (modifier keys, middle click).
- **J2 How long (recommended, applied)**: the walk lasts **2.2 s** (owner: "a bit slower" than the first 1.45 s); the splash stays until the walk is done **and** the new page is there (pathname under `/<to-slug>/`), then fades out in 200 ms. Hard limit 8 s.
- **J3 How often (recommended, applied)**: every time; a tap / click anywhere or Escape skips to the arrival (cat at the door, door lit) and it closes as soon as the page is ready.
- **J4 Turning it off (recommended, applied)**: no setting; `prefers-reduced-motion` gets the still version.
- **Style (owner, 2026-12-16)**: a **3D cartoon** with good colors: toon shading (lit and shaded faces), thick dark ink outlines, contact shadows, gradients on the planet and the cat. **Full screen**, not a small card; **night sky with moon and stars** as the background (the same in light and dark mode); the planet is a **full circle**; faculty **names above the houses**.

## The scene

- **Sky** (`TravelSky`): the whole screen, deep blue radial gradient (`.travel-scene` background), 70 stars at fixed positions (4-point sparkles and dots, twinkling), a glowing full moon with craters in the top right corner.
- **Planet** (`TravelScene`, viewBox 400 × 440, center 200 / 270, radius 140): atmosphere glow, ocean radial gradient (light top-left, deep at the edge), cartoon continents with a light-to-shade gradient and ink outline, sphere shading toward the edge, a white shine, thick ink outline. Sized `min(92vw, 34rem, 58dvh)`, centered.
- **Houses** (at −40° and +40° on the planet, scale 1.9): cream front wall and gable (lit), shaded side wall with a window, roof and chimney in the faculty color (`data-faculty-color`, darker shade), roof trim, round attic window, sign with the faculty **code**, door; the destination's door lights up (warm yellow + light on the ground) and the house does a small squash "pop". A contact shadow under each.
- **Name tags**: a rounded tag in the faculty color with a little pointer, white bold name, above each house, kept upright, floating gently.
- **The cat** (`TravelCat`, scale 1.8): the logo's cat head (pointy ears) with eyes, glints, pink inner ears, nose, cheeks; a toon-shaded green body with a light belly; a travel backpack; the logo's ECG beat as its tail (wagging); four legs walking (two-frame swing), a small bob, a shadow.
- **Path**: the cat starts at the left door, walks over the top of the planet (CSS rotation around the planet's center) to the right door and goes in (shrinks and fades).
- **Text** under the planet, white (`aria-live="polite"`): "En route vers Oran…" then **"Bienvenue à Oran"**; for a visit a second line **"3ème année · via Alger"**; a small "Touche l'écran pour passer".
- **Direction**: always left (faculty left) → right (faculty opened), whatever the geography (map-true direction: idea Z1).

## Timeline

| Time | What happens |
| ---- | ------------ |
| 0 ms | Sky shows, planet rises in, cat at the left door |
| 150 ms | Cat steps out and walks |
| ~2 350 ms | Cat reaches the right door and goes in |
| ~2 500 ms | Door light on, house pop, "Bienvenue à Oran" |
| ready | When the new page is there (and ≥ 2 500 ms), fade out (200 ms) |
| 8 000 ms | Closes anyway (slow network, navigation error) |

CSS keyframes only (`transform`, `opacity`), no animation library; elements moved by CSS carry no SVG `transform` attribute.

## How it works

- `FacultyTravelProvider` in the root layout (above the `[faculty]` segment, which remounts when the faculty changes), `useFacultyTravel().start(travel)`.
- The menu rows call `travelOnClick(row)` (`useFacultyMenu`) and let the `<Link>` navigate as before.
- `TravelRun` (rendered only once a trip starts, so the root layout never reads the pathname while prerendering under Cache Components) watches `usePathname()` and the clock with the pure `arrivalDelay` / `closeDelay`.
- The layer is `fixed inset-0 z-100`, `role="dialog"`, `aria-modal`, label "Changement de faculté", takes focus, locks the page scroll, gives focus back after closing.

## Accessibility

- `prefers-reduced-motion: reduce`: nothing moves; the cat stands at the destination door, door lit, "Bienvenue à Oran"; closes as soon as the page is ready.
- The SVGs are `aria-hidden`; the text line is the accessible content. Escape and click / tap skip.

## Files

- `src/lib/faculty/travel.ts` (pure): `travelTexts`, `arrivalDelay`, `closeDelay`, `isPlainClick`, `startsTravel`, timing constants; `arrivedAt` in `src/lib/faculty/paths.ts`.
- `src/components/faculty/travel/FacultyTravelProvider.tsx`, `FacultyTravelSplash.tsx`, `TravelScene.tsx`, `TravelSky.tsx`; `src/components/brand/TravelCat.tsx`.
- `src/components/faculty/use-faculty-menu.ts` (`travelOnClick`), `FacultySwitcher.tsx`, `src/components/layout/SidebarOtherFaculties.tsx`, `src/app/layout.tsx`.
- `src/app/globals.css`: the `travel-*` palette, classes and keyframes.

## Tests

- Vitest `tests/faculty/travel.test.ts`: texts (visit / home faculty), arrival and close delays (walk, skip, reduced motion, hard limit), plain clicks, current faculty, `arrivedAt`. No component tests (project rule).

## Browser (short, per `ai-interaction.md`)

- 375px: user menu → Autres facultés → Oran 3A: the splash plays and lands on `/oran/dashboard?year=3a`; tap to skip once.
- Desktop: top bar switcher → Alger from Oran: houses the other way round.

## Out of scope / ideas (not built)

- **Z1** Geographic direction and a small map of Algeria with the faculties as dots.
- **Z2** The faculty emblem image on the house.
- **Z3** Sound (a soft "meow" / heartbeat), off by default.
- **Z4** The same splash for the very first faculty choice on the picker `/`.
- **Z5** A setting to turn it off.
- **Z6** Seasonal versions (Ramadan lantern, snow in winter); a day sky in light mode.
