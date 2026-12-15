# Visiting other faculties Part 2: Student screens ("Autres facultés")

Roadmap, decisions V1–V9 and shared rules: @context/features/cross-faculty-roadmap.md. Needs part 1.

## Overview

The student sees and uses their visits: an **"Autres facultés"** menu lists the same level in every faculty, the visited faculty's shell shows where the access comes from, and offers never sell a level the student already has. Client and services only, no migration.

## Data for the screens

New `getVisitableFaculties(userId, now)` in `src/server/faculties.ts` (one query, React `cache`):

```ts
interface VisitableFaculty {
  faculty: { id: string; slug: string; name: string; code: string; color: string; emblemKey: string | null };
  levels: { facultyYearId: string; levelShort: string; via: "direct" | "residanat" | "visit"; fromLabel: string | null }[];
  isHome: boolean; // has a direct subscription there
}
```

Built from the same pure `facultyAccess` rule as part 1 (no second copy of the rule). Visible faculties only, in picker order; home faculties first.

## "Autres facultés" menu (V6)

- **Desktop (≥ 768px)**: the top bar `FacultySwitcher` shows as soon as the student can open **2 faculties or more** (today: 2 subscribed faculties). Button: emblem + current faculty name. Popover with two groups:
  - **Ma faculté**: "3ème année · Alger" (+ "Résidanat · Alger" …)
  - **Visiter**: "3ème année · Oran", "3ème année · Constantine"; each row with the faculty emblem / monogram and its color dot
  - footer link "Toutes les facultés…" (picker `/`)
- Clicking a row opens `/<slug>/dashboard?year=<level slug>` (keeps the page like today's switcher when that page exists there, else the dashboard).
- **Phones (< 768px)**: the same list in the user menu ("Autres facultés") and a sidebar / drawer item "Autres facultés" under "Abonnement"; bottom nav unchanged.

## Inside a visited faculty

- **"En visite" chip** next to the faculty name under the logo: "En visite · via Alger" (tooltip: "Ton abonnement 3ème année · Alger t'ouvre la 3ème année d'Oran jusqu'au 12/09/2027."). Not shown when the student also has a direct subscription there.
- **Year switcher**: lists the accessible years of this faculty, visited ones included; visited years carry a small "via Alger" line.
- **Sidebar subscription block**: for a visited year, "Accès via 3A · Alger · jusqu'au …", "Renouveler" links to the **home** faculty's subscription page (`/alger/subscription#year-…`).
- **Shell subscription list** (`getActiveSubscriptions` → shell data): add visited years with `via: "visit"` and `fromLabel`; the expiry is the source subscription's latest expiry.
- **Dashboard, builders, player, favorites, comments, profiles**: nothing to change, they read the accessible years (part 1). Check each page once with a visiting account.
- `NoActiveYearCard` in a faculty with no access: also lists "Ta 3ème année est ouverte à : Oran, Constantine" when visits exist elsewhere.

## Subscription page and offers (V5)

- `/oran/subscription` offers: a level covered by a visit shows **"Inclus avec ton abonnement 3ème année · Alger"** (check icon, no price, no buy button), with "Gérer" → `/alger/subscription`. Other levels unchanged.
- The receipt drawer can't be opened for a covered level (part 1 refuses it on the server too).
- The code field stays (a code may renew the home faculty).
- `OtherFaculties` ("Tes autres facultés") lists the faculties the student visits as well, marked "en visite".
- Faculty landing `/<slug>` when logged in: same "Inclus" label on the offer card.

## Picker `/`

- Personal block: "Continuer avec …" unchanged (last faculty, V7).
- Cards: "Abonné" (direct) or **"Accès 3A"** (visit) badge. A hidden faculty never gets a visit badge (V3).

## Comments level tag (V8)

- `authorLevels(authorIds, facultyId, now)` keeps returning the running level **in this faculty** (direct or Résidanat); authors without one get the visitor tag below. Staff keep the team badge. The profile card follows the same rule.
- **"Visiteur" tag** (owner, 2026-12-15): in any faculty that isn't their home faculty (see below), an author gets the tag **"Visiteur · Oran"** next to their name (Oran = their home faculty), on comments, replies and the profile card, instead of the level tag. Tooltip: "Étudiant de la faculté d'Oran". Not shown when the author has a direct or Résidanat subscription in this faculty (they are at home here too) nor for staff (team badge).

## Home faculty (owner, 2026-12-15)

- A student's **home faculty** ("faculté principale") is the faculty of their **first subscription ever** (earliest `subscriptions.created_at`, any source). Every other faculty they open is a visit.
- Computed, not stored: pure `homeFacultyOf(subscriptions)` in `src/lib/faculty/access.ts`, one query `getHomeFaculties(userIds)` in `src/server/faculties.ts` (batched for comment pages).
- A student who later buys a level in a second faculty is at home there too for that faculty's content (direct subscription), but their "Visiteur · …" tag elsewhere always names the **first** faculty.
- Used for: the "Visiteur · Oran" tag, the "Ma faculté" group of the switcher (home faculty first, then other faculties with a direct subscription), the "En visite · via …" chip.

## "Nouveau à …" banner

- Unchanged for the current faculty: a visit counts as access (`getNewExamsSince` reads accessible years), so a visitor sees "Nouveau à Oran" in Oran. Cross-faculty "Nouveau ailleurs" is idea X5 (not here).

## Files

- `src/server/faculties.ts`: `getVisitableFaculties`; `getUserFacultyIds` and `getPickerPersonal` built on it.
- `src/server/dashboard.ts`: visited years in the shell data (`ShellSubscription.via`, `fromLabel`, `fromFacultySlug`).
- `src/lib/faculty/labels.ts`: `visitLabel("Alger")` → "via Alger", `includedLabel(level, faculty)`.
- `src/components/faculty/FacultySwitcher.tsx` (groups), new `VisitChip.tsx`; sidebar subscription block, `YearSwitcher`, `YearOffers`, `OtherFaculties`, `NoActiveYearCard`, picker cards.
- `src/types/dashboard.ts` / shell types.

## Tests

- Pure: `visitLabel`, `includedLabel`, grouping and order of `VisitableFaculty` (home first, picker order, hidden out), offer state (`included` / `buy` / `active`).
- `npm run cross-faculty:check` extended: visitable list for 3 accounts, shell data of a visited faculty, author level "3A · Alger" in Oran.

## Browser (short, per `ai-interaction.md`)

- 375px: user menu → Autres facultés → Oran 3A → build a QCM session → answer one question.
- Desktop: switcher groups, "En visite" chip, Oran subscription page "Inclus".

## Out of scope

Admin numbers (part 3), ideas X1–X10.
