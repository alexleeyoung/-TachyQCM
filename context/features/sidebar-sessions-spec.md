# Student sidebar: sessions menus, Flashcards, no modules, year picker in the sidebar

> Status: spec, not built. Client changes plus one small server cleanup. No migration.

## Why

The student sidebar today has one "Mes sessions" item (it opens "Session par QCM" and "Session par examen") and a long "Modules" list with every course of the selected year. Students start sessions from two separate places, will want to find their past sessions later, and don't use the module list (it isn't clickable: courses aren't links). The owner wants one menu per kind of session, a Flashcards entry for later, and no modules in the sidebar.

## Current sidebar (before)

```
Tableau de bord
Mes sessions ▸        → Session par QCM / Session par examen
Favoris
Mes commentaires      (only when comments are open to the student)
Statistiques
Abonnement
Autres facultés       (visits, part 2 of cross-faculty)
─────────
MODULES
Cardiologie ▸         → courses with question counts
Pédiatrie ▸
…
─────────
Subscription status (footer)
```

Files: `src/lib/navigation.ts` (`MAIN_NAV`, `NEW_SESSION_NAV`, `MODULE_ICON_CLASSES`), `src/components/layout/SidebarNav.tsx`, `SidebarNavSubmenu.tsx`, `SidebarModules.tsx`, `AppSidebar.tsx`.

## New sidebar (after)

```
Tableau de bord
Sessions par questions ▸
    Nouvelle session        → /<faculty>/sessions/new/qcm   (today's QCM builder)
    Anciennes sessions      Bientôt (disabled)
Sessions par examen ▸
    Nouvelle session        → /<faculty>/sessions/new/exam  (today's exam catalog)
    Anciennes sessions      Bientôt (disabled)
Flashcards                  Bientôt (disabled)
Favoris
Mes commentaires
Statistiques
Abonnement
Autres facultés
─────────
Year card (footer): 3ème année ⌄ · expire le …   ← now also picks the year
```

The top bar loses its year select (section 6).

### 1. Remove "Mes sessions"

The "Mes sessions" item and its two children go away. `NEW_SESSION_NAV` is replaced by the two menus below.

### 2. "Sessions par questions" (dropdown)

- Icon `ListChecks`, color `text-qcm` (same as the current "Session par QCM").
- Clicking it opens / closes its sub-list (same behavior as "Mes sessions" today: chevron rotating, open by default when the current page is one of its children).
- **Nouvelle session**: links to `/sessions/new/qcm` (with `?year=` through `withYear`, as today). It opens exactly the page that "Session par QCM" opens now. Nothing changes on that page.
- **Anciennes sessions**: disabled, with a "Bientôt" badge. Not a link.

### 3. "Sessions par examen" (dropdown)

- Icon `FileText`, color `text-qcs` (same as the current "Session par examen").
- Same open / close behavior.
- **Nouvelle session**: links to `/sessions/new/exam` (with `?year=`). It opens exactly the page that "Session par examen" opens now. Nothing changes on that page.
- **Anciennes sessions**: disabled, with a "Bientôt" badge.

### 4. "Flashcards"

- New top-level item under the two session menus, icon `Layers` or `GalleryVerticalEnd` (implementer's choice; not a color already used next to it), disabled with a "Bientôt" badge. Not a link, no page.

### 5. Remove the "Modules" section

- `SidebarModules` is no longer rendered in `AppSidebar`. The nav takes the space (the footer subscription status stays at the bottom).
- Delete `SidebarModules.tsx` and `MODULE_ICON_CLASSES` (only used there).
- Cleanup (S1, recommended): `getShellData` stops loading the year modules (`modules` in `ShellData`, the `getModules` call and the `loadModules` parameter), since nothing else reads them. That is one query less on every student page. The `dashboard:check` script passes `loadYearModules` to `getShellData`; update it. `getYearModules` itself stays (the exam catalog and the QCM builder use it).

### 6. Year picker moves into the sidebar's year card

Today the year is chosen with a select in the top bar (`YearSwitcher`: "3ème année ▾"), and the sidebar footer shows a separate card (`SubscriptionStatus`):

```
3ème année
expire le 17/02/2027
[⚠ 12 j restants]  Renouveler     (only under 30 days)
```

The top bar select is **deleted** and the footer card **becomes the year picker**:

```
┌────────────────────────────┐
│ 3ème année              ⌄  │  ← the whole top part is a button
│ expire le 17/02/2027       │
│ ⚠ 12 j restants  Renouveler│  ← unchanged, only under 30 days
└────────────────────────────┘
```

- Clicking the card (name + expiry line) opens a menu (shadcn `DropdownMenu`, opening upwards, `side="top"`, as wide as the card) listing the student's open years of this faculty. Each row: year name, and under it its own line: "expire le …", "via Alger" for a visit (`visitLabel`), or nothing for staff; a check on the current year.
- Picking a year does exactly what `YearSwitcher` does today: `setYear(slug)` inside the shared `usePendingTransition`, `useOptimistic` so the new name shows at once, spinner in the card while the page loads (page dimmed by `PendingContent`, as today). The menu closes; on phones the drawer stays open so the student sees the change, then closes it themselves (Y4).
- "Renouveler" stays a separate link under the button (never a link inside a button). The warning badge is unchanged.
- Visit years keep today's line "Accès via 3A · Alger · jusqu'au …" and "Renouveler" to the home faculty.
- Only one open year: the card is not a button (no chevron, no menu), it looks like today's card.
- No subscription row for the year (staff bypass): the card shows the year name and "Accès équipe" instead of the expiry, and still opens the menu. Today `SubscriptionStatus` renders nothing then, so staff would lose the picker without this.
- No open year in this faculty: the card shows "Aucune année" (disabled), like today's disabled select; the page already shows `NoActiveYearCard`.
- Accessible name of the button: "Année d'étude : 3ème année, changer" (`aria-haspopup` from the menu trigger).

Where the card shows:

- **Desktop expanded sidebar**: in the footer, as today.
- **Desktop sidebar collapsed to icons**: today the card is hidden. Now a single icon button in the footer (`GraduationCap`, tooltip "3ème année · expire le 17/02/2027") opens the same menu to the right (`side="right"`), like the collapsed session menus.
- **Tablet and phone (< 1024px)**: the sidebar is a drawer, so the year is changed by opening the drawer (☰) and tapping the card at the bottom (Y1).

Code:

- New `SidebarYearCard` (`src/components/layout/`) replacing `SubscriptionStatus` in `AppSidebar`'s footer; the year-change logic of `YearSwitcher` moves into it (or into a small `useYearChange()` hook shared by the card and the collapsed icon).
- Delete `YearSwitcher.tsx`; remove it from `TopBar`, and its `h-8 w-34` placeholder from `ShellSkeleton`. The top bar gets a little room back (no other change to it; the `max-[359px]` tweaks made for the select can stay).
- `useSelectedYear` and the `?year=` URL are unchanged.

## "Bientôt" items

Same look as the work sidebar's `SoonItem` (`src/components/work/WorkSidebar.tsx`): dimmed (`opacity-55`), `cursor-not-allowed`, `aria-disabled="true"`, a small uppercase "Bientôt" badge, `sr-only` " (bientôt disponible)", tooltip "… · Bientôt" when the sidebar is collapsed. Clicking does nothing and doesn't close the mobile drawer.

- In the sub-lists ("Anciennes sessions"): the same treatment on a `SidebarMenuSubButton`.
- Collapsed to icons (desktop): the session menus keep today's dropdown beside the icon; "Anciennes sessions" shows as a disabled `DropdownMenuItem` with the "Bientôt" badge. "Flashcards" is a disabled icon with the tooltip "Flashcards · Bientôt".

Data: add `soon?: boolean` to `NavItem` in `src/lib/navigation.ts`. A `soon` item has no working link (keep an `href` only as a React key, e.g. `"#flashcards"`, or make `href` optional for soon items: implementer's choice, but `isActivePath` must never mark a soon item active).

## Sub-item labels

Both menus have a child called "Nouvelle session", so:

- Keys must not rely on the label (use `href`).
- In the collapsed dropdown the menu label (`DropdownMenuLabel`) already says "Sessions par questions" / "Sessions par examen", so the children can keep the short name.
- Screen readers: give each sub-link an accessible name with its parent ("Nouvelle session par questions", "Nouvelle session par examen") via `aria-label`, so the two links aren't announced the same.

## Active state

- On `/<faculty>/sessions/new/qcm`: "Sessions par questions" is open and highlighted, its "Nouvelle session" is active. "Sessions par examen" is closed.
- On `/<faculty>/sessions/new/exam`: the reverse.
- On a player page (`/sessions/[id]`): no sidebar (player shell), nothing to do.
- Fix while there: today the parent's active test uses `href="/sessions"`, which matches both builders. Each new parent's `href` must be specific (`/sessions/new/qcm` and `/sessions/new/exam`) so only the right one lights up.

## Things that stay

- Bottom nav on phones (Accueil, Sessions, Stats, Profil) unchanged. Note: its "Sessions" item links to `/sessions`, which has no page yet (404). Out of scope here; it can point to the future "Anciennes sessions" page later.
- Dashboard "Nouvelle session" cards unchanged (they link to the same two builders).
- Staff work sidebars (`/admin`, `/redaction`) unchanged.
- Other items (Tableau de bord, Favoris, Mes commentaires, Statistiques, Abonnement, Autres facultés) unchanged.
- Rest of the top bar (faculty logo, "En visite" chip, faculty switcher, bell, theme, user menu) unchanged.

## Not in this feature

- The "Anciennes sessions" pages (list of a student's past sessions per mode, resume / results / redo). Own spec later.
- Flashcards. Own spec later.
- Any change to the QCM builder or the exam catalog.

## Owner decisions

- **S1** Remove the module loading from `getShellData` along with the sidebar section. Recommended: yes (one query less per page, nothing else uses it).
- **S2** Name of the first menu: "Sessions par questions" (owner's wording) or "Sessions par QCM" (the builder page's own title). Recommended: "Sessions par questions", as asked; the builder page keeps its title.
- **S3** Flashcards icon: `Layers` (was the module icon, now free) or `GalleryVerticalEnd`. Recommended: `Layers`.
- **Y1** Phones and tablets: the year is only in the drawer (as asked: 2 taps instead of 1), or keep a small "3A ▾" chip in the top bar below 1024px only. Recommended: drawer only, as asked; the dashboard greeting could name the year later if students get lost.
- **Y2** Menu rows show each year's expiry ("expire le …" / "via Alger"). Recommended: yes.
- **Y3** One open year: plain card, no menu. Recommended: yes.
- **Y4** On phones, keep the drawer open after picking a year. Recommended: yes (the student sees the card change; closing it at once would hide the spinner).

## Tests

- Vitest (pure code only): `tests/navigation/sidebar.test.ts`: `MAIN_NAV` has the two session menus in order, each with "Nouvelle session" (right `href`) and a `soon` "Anciennes sessions"; "Flashcards" is `soon`; no item links to `/sessions` alone; `isActivePath` lights only the matching parent for each builder path.
- Update any existing test that reads `NEW_SESSION_NAV` or "Mes sessions".
- `npm run dashboard:check` if S1 is built (shell without modules).
- If the year-card texts are built by a pure helper (e.g. `yearCardLines(year, subscription, role)` in `src/lib/`), test it: direct, visit, staff without subscription, under 30 days.
- Browser (short, per `context/ai-interaction.md`): desktop expanded + collapsed-to-icons dropdown, change year from the card (page reloads with the new year, `?year=` updated, no select left in the top bar); 375px drawer (open each menu, "Nouvelle session" navigates and closes the drawer, "Bientôt" items do nothing, change year from the card).
- `npm test`, lint and `npm run build` pass.
