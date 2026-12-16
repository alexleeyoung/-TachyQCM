# Intro splash: the cat walks from 0/20 to 20/20

Builds on the faculty travel splash (@context/features/faculty-travel-splash-spec.md): same night sky, planet, toon style and cat.

## Overview

When someone **enters the website**, a short **full-screen splash** plays before the page shows: the same night sky with the moon and stars, the same round planet, and **two houses** on it:

- **Left: a ruined house, "Échec · 0/20"**: crooked, cracked grey-brown walls, a broken roof with a missing tile, boarded window, door hanging, a trash can, green **smell lines** rising and wobbling, two flies circling. Red name tag "Échec", sign "0/20".
- **Right: a beautiful house, "Réussite · 20/20"**: bigger and brighter, warm lit windows, a flower garden and a little fence, a flag or star on the roof, sparkles. Green name tag "Réussite", sign "20/20".

The **TachyQCM cat** walks over the planet from the ruin to the beautiful house, goes in, the door lights up and sparkles burst. **Above everything: the TachyQCM name** (cat badge logo + wordmark). Under the planet: "De 0/20 à 20/20" then "Prêt(e) pour ton 20/20 ?" (exact texts: decision I5).

It tells the app's promise in two seconds: past exams take you from failing to top marks.

Client only: no server data, no migration.

## Shared splash kit (owner: "the same design for every splash")

Both splashes are built from one kit, so every future splash (seasonal, end of session, 404…) uses the same pieces. The travel splash looks exactly the same after the move.

- `src/components/brand/splash/` (as built)
  - `SplashSky` (from `TravelSky`), `SplashCat` (from `TravelCat`), `SplashStage` (defs, planet, `PLANET` / `HOUSE_ANGLE`, `OnPlanet` and `abovePlanet` helpers, the composited cat orbit layer; houses are its children), `SplashFrame` (full-screen dialog layer: focus, scroll lock, Escape / tap to skip, fade, optional header, text block).
  - Houses: `FacultyHouse` (+ shared `DoorLight`), `RuinHouse`, `DreamHouse`; `NameTag` with a `tone` (faculty color / danger / success).
- `src/components/brand/intro/`: `IntroScript` (the inline `<head>`-time script, placed first in `<body>`), `IntroSplash`.
- `globals.css`: the `travel-*` classes and keyframes renamed `splash-*` (one palette), plus the new ones (smell, flies, sparkles, burst).
- The travel splash keeps its files under `src/components/faculty/travel/`, built on the kit.

## Owner decisions (recommended first)

- **I1 When it plays**
  - **(recommended)** Once per browser tab session: the first page opened (any URL: `/`, a faculty, a dashboard, a shared link), not again on reloads or navigations in that tab (`sessionStorage`).
  - Once per day per device (`localStorage`).
  - Every full page load (reloads included): can get tiring.
- **I2 Who sees it**
  - **(recommended)** Everyone (logged out and students); never in the staff areas (`/admin`, `/redaction`) and never on the print page of codes.
  - Only logged-out visitors (picker, landings, login).
- **I3 How long**
  - **(recommended)** The walk lasts **2.2 s** (same as the travel splash), "20/20" at ~2.5 s, then fade 200 ms. Tap / click / Escape skips at once. Hard limit 4 s.
  - Shorter (1.5 s walk).
- **I4 No flash of the page before the splash**
  - **(recommended)** The splash is in the server HTML of the root layout, hidden before the first paint by a tiny script when it was already seen (so the page never flashes, and nothing flashes when it is skipped). The page loads under it meanwhile, so no time is lost.
  - Client only (simpler, but the page shows for a split second first).
- **I5 Texts** (French like the rest of the app)
  - Name tags: **"Échec"** / **"Réussite"**; signs **"0/20"** / **"20/20"**.
  - Walking line: **"De 0/20 à 20/20…"**; arrival line: **"Réussite · 20/20"**; small line: "Touche l'écran pour passer".
  - Top: the logo badge + **"TachyQCM"**, and a tagline under it: **"Les annales de ta faculté, corrigées."** (or none).
- **I6 Reduced motion**: still scene, cat at the lit door of the beautiful house, closes after 1 s (or on tap).

## Ideas (pick any, not in the recommended version)

- **N1 Score counter**: under the planet, the score counts up while the cat walks: 0/20 → 5 → 12 → 20/20 (pure function of the walk progress).
- **N2 The cat's mood**: worried face (sweat drop) near the ruin, big smile and closed happy eyes at the beautiful house.
- **N3 Rain cloud** above the ruin, a little sun with rays above the beautiful house: the sky itself tells failure vs success.
- **N4 Graduation cap / diploma**: the cat puts on a mortarboard (or a stethoscope) when it reaches the 20/20 house.
- **N5 Confetti** in the faculty / brand colors at arrival instead of plain sparkles.
- **N6 Faculty touch**: when the URL is a faculty, the beautiful house wears that faculty's color and code (e.g. "ALG · 20/20").
- **N7 Seasonal skins** (later): exam period, Ramadan lantern, snow.
- **N8 Sound** (soft "meow" at arrival), off by default.

## The scene

- Same viewBox and sizes as the travel scene (planet center 200 / 270, radius 140, houses at ±40°), so the kit places everything the same way.
- **Title block** above the planet: logo badge (`LogoMark`) + wordmark in white, a slight rise-in; tagline in white/75.
- **Ruin** (scale ~1.9, tilted 4°): cracked walls (darker, desaturated), broken roof edge, boarded window (two crossed planks), door half-open, trash can with a lid tipped, 3 green smell lines (wavy paths rising and fading in a loop, staggered), 2 flies (dots with blurred wings on small circular paths).
- **Beautiful house** (scale ~2.1): cream walls, roof in the brand green, two lit windows, flower bed (pink / yellow dots), small fence, flag or star on the roof, gentle sparkles; at arrival the door lights up, the house pops and a sparkle burst plays.
- **Cat**: the same `TravelCat`, same walk and orbit.

## Timing change (owner, 2026-12-16, after the first try)

The intro is slower than the travel splash: the walk lasts **3 s** (`INTRO_WALK_MS`, `.splash-intro` CSS overrides), "Réussite · 20/20" at ~3.3 s, held until **5 s**, fade 200 ms; hard limit 6.5 s; reduced motion 1.5 s. The JavaScript timers count from the layer's own CSS animation clock (`splash-intro-out`), not `performance.now()`: that counted the wait for the server, and on a slow load the intro closed before the cat got home. The table below is the first version (2.2 s walk).

## Timeline

| Time | What happens |
| ---- | ------------ |
| 0 ms | Sky, title, planet rise in; smell and flies already moving; cat at the ruin's door |
| 150 ms | Cat walks |
| ~2 350 ms | Cat reaches the beautiful house and goes in |
| ~2 500 ms | Door lit, pop, sparkles, "Réussite · 20/20" |
| ~3 100 ms | Fade out (200 ms) |
| 4 000 ms | Closes anyway |

CSS keyframes only (`transform`, `opacity`), composited layer for the cat (as in the travel splash).

## How it works

- `IntroSplash` in the root layout, inside `<body>`, rendered on the server (static, fine with Cache Components): the full scene, `role="dialog"`, `aria-modal`, label "Bienvenue sur TachyQCM".
- A tiny inline script in `<head>` adds `tq-intro-seen` to `<html>` when `sessionStorage` says it was seen or the path is a staff / print page; CSS `html.tq-intro-seen [data-intro]` hides it before the first paint (same no-flash trick as the theme). The script is passed like the next-themes one so React 19 doesn't warn.
- A small client part starts the timers, handles skip / Escape / reduced motion, writes `sessionStorage`, then removes the layer and gives the scroll and focus back.
- The travel splash and the intro never show together (the intro is done before any menu click is possible).
- Pure `src/lib/brand/intro.ts`: `shouldShowIntro(path, seen)`, `introDelays({ skipped, reduced, elapsed })`, timing constants.

## Accessibility and SEO

- Reduced motion: still scene (I6). Focus on the layer, Escape skips, focus and scroll restored after.
- The SVGs are `aria-hidden`; the text lines are the accessible content.
- The page content is in the HTML under the layer, so search engines read it as before. The layer should not become the page's LCP element for long: check the Lighthouse score before / after once on a production build.

## Tests

- Vitest `tests/brand/intro.test.ts`: `shouldShowIntro` (seen, staff paths, print page, public and student paths), delays (walk, skip, reduced motion, hard limit). The travel tests keep passing after the kit move. No component tests (project rule).

## Browser (short, per `ai-interaction.md`)

- 375px: open `/` in a new tab → splash plays once, lands on the picker; reload → no splash.
- Desktop: open `/alger/dashboard` in a new tab → splash; then switch to Oran → the travel splash looks unchanged.

## Out of scope

- A setting to turn it off; analytics on skips; a different splash for the installed PWA start.
