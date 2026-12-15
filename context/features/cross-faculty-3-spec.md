# Visiting other faculties Part 3: Admin and docs

Roadmap, decisions V1–V9 and shared rules: @context/features/cross-faculty-roadmap.md. Needs part 2.

## Overview

Small part, kept simple (owner, 2026-12-15): the admin is warned when the same level has different prices in two faculties (V4), sees a student's visits on their user page, and the project docs describe the new rule. Admin numbers are unchanged (V9). No migration.

## Price warning (V4: one price per level in every faculty)

- Années tab of `/admin/[faculty]/structure` and the faculty-year sheet: when the same level is open in another visible faculty at a **different current price** (`currentPrice`, launch price included), an amber note: "Attention : la 3ème année coûte 2 000 DA à Oran et 2 500 DA ici. Avec les visites, les étudiants achèteront là où c'est le moins cher."
- Pure `priceGaps(facultyYears)` in `src/lib/admin/faculties.ts` (per level: the faculties and their current prices when they differ), unit-tested.

## User page (`/admin/users/[id]`)

- `SubscriptionTimeline`: under each running period, one line "Ouvre aussi : 3A · Oran, 3A · Constantine" (from the pure `facultyAccess` rule of part 1).

## Docs

- `context/medecine-overview.md`:
  - Features A: "a subscription in Alger opens nothing in Oran" → "a subscription opens the same level in every other visible faculty (visit); sessions stay per faculty".
  - Business Rule 1: the three cases (direct, Résidanat of the same faculty, visit) and V2 / V3.
  - Monetization: one price per level in every faculty; the level is opened in every faculty where it is open.
- `faculty-space-roadmap.md` shared rule "Access": point to this roadmap.

## Tests

- `priceGaps` unit tests.
- `cross-faculty:check`, `admin-users:check` pass.

## Browser (short)

- Desktop: Oran Années tab with the warning (temporary price change, restored afterwards); a visiting student's user page.
- 375px: the Années tab without overflow.

## Out of scope

Visitor numbers (V9) and ideas X1–X10.
