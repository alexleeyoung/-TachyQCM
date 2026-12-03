# Admin Panel – Part 1: View switcher, admin shell and question workspace

First part of the staff tools. It adds no content tools yet. It gives staff a clear way to move between the **student view** (the app as students see it) and **their work area**, and it builds the frames that every later part plugs into.

Staff do two different jobs, so they get two different work areas:

| Role | Work area | Route | Switcher |
| ---- | --------- | ----- | -------- |
| **Admin** | Admin panel: content, sales, users, reports, audit | `/admin` | **Étudiant \| Admin** |
| **Sub admin** | Question workspace ("Gestion des questions"): their own questions only | `/redaction` | **Étudiant \| Questions** |

A sub admin's job is managing questions, so they **never enter the admin panel**: no admin nav, no sales or user screens, not even greyed out.

**Owner decisions (2026-12-03):** every recommended item kept (A1–A7, A9, A10); A5 shows unbuilt items as "Bientôt"; A11 route `/redaction`; A8 (`Alt + A`) dropped; A12 staff keep the subscription bypass.

## Current state

- The only staff entry is "Panneau admin" in the user menu (`UserMenu.tsx`), shown to admins and sub admins.
- `(admin)/layout.tsx` is a minimal header (logo, "Admin" tag, "Retour à l'app", theme toggle) with no navigation.
- `/admin` redirects to `/admin/payments`, which calls `requireRole("ADMIN")`. **A sub admin who opens the panel gets refused**: this part fixes it by sending sub admins to their own workspace.
- The proxy (`auth.config.ts`) lets every staff role into `/admin/*`; pages check the role again on the server.
- There is no `src/lib/permissions.ts` yet (the overview plans it).

## 1. The view switcher (the core of Part 1)

A segmented control in the **top bar**, visible **only to staff**, in every shell. Its second segment depends on the role:

```
Admin:      [ 🎓 Étudiant | 🛡 Admin ⁽³⁾ ]
Sub admin:  [ 🎓 Étudiant | ✏️ Questions ⁽²⁾ ]
```

- **Étudiant** (`GraduationCap`) → the student app. **Admin** (`ShieldCheck`) → `/admin`. **Questions** (`FilePenLine`) → `/redaction`. The current view is highlighted; the other is a link.
- Rendered on the server from the session role: students never get the markup (not hidden with CSS).
- **Badge** on the second segment, hidden at 0:
  - Admin: pending receipts + open reports.
  - Sub admin: open reports on their own questions (+ questions sent back by an admin, once admin-5 exists).
  - Replaces the badge on "Panneau admin" in the user menu.
- **Remembers where you were**: switching returns to the last page visited in the other view (`tq_last_student` / `tq_last_work` cookie, path only, validated like `safeCallbackUrl` and checked to belong to that view). Defaults: `/dashboard`, `/admin`, `/redaction`.
- Uses the existing loading pattern (`LinkPendingIcon`): spinner in the segment while the other shell loads.
- **Mobile (< 768px)**: a single icon button showing the *other* view ("Passer en vue étudiant" / "Passer en vue admin" / "Passer à mes questions" as its accessible name). The user menu also gets the same item ("Vue admin" or "Gestion des questions" in place of "Panneau admin").
- **Keyboard shortcut (desktop)**: `Alt + A` toggles the view (`kbd` hint in the tooltip). Ignored while typing in a field.

### Making it obvious which view you're in

Staff will switch often; they must never wonder where they are.

- Each work area gets its own accent through a `data-view` attribute on the shell (`student` / `admin` / `editor`), so it stays a token-only change in `globals.css`: e.g. indigo for admin, teal for the question workspace, the student red unchanged.
- A thin colored bar at the very top of the page and a pill next to the logo: "Mode admin" or "Gestion des questions".
- Page `<title>` prefixed with "Admin · …" or "Questions · …".

## 2. Admin shell (admins only)

Replaces the minimal admin layout. Same building blocks as the student shell (shadcn `sidebar`, top bar, `ThemeToggle`, `UserMenu`, sheet drawer below 1024px), with its own navigation.

```
┌──────────────┬───────────────────────────────────────────────┐
│ 🛡 Admin      │  Bonjour Amine 👋 · Mode admin                │
│              │                                                │
│ Accueil      │  ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│ CONTENU      │  │ 3 reçus  │ │ 7 signa- │ │ 5 brouil-│       │
│  Structure   │  │en attente│ │ lements  │ │ lons     │       │
│  Examens     │  └──────────┘ └──────────┘ └──────────┘       │
│  Questions   │                                                │
│  Import      │  Raccourcis                                    │
│ VENTES       │  + Nouvel examen  + Nouvelle question          │
│  Paiements ³ │  + Générer des codes                           │
│  Codes       │                                                │
│ UTILISATEURS │                                                │
│  Utilisateurs│                                                │
│  Signalements│                                                │
│  Journal     │                                                │
└──────────────┴───────────────────────────────────────────────┘
```

- Nav grouped in sections: **Contenu** (Structure, Examens, Questions, Import), **Ventes** (Paiements, Codes), **Utilisateurs** (Utilisateurs, Signalements, Journal d'audit).
- Sections not built yet: shown **disabled with a "Bientôt" tag** (recommended, so the roadmap is visible) or hidden (choice A5).
- No year switcher (content screens will pick the year themselves).
- Collapsible to icons, separate `admin_sidebar_state` cookie.
- Mobile: drawer only, no bottom nav (admin work on a phone is occasional).
- `loading.tsx`, `error.tsx`, `not-found.tsx`, `AdminShellSkeleton`.

### Admin home `/admin`

Replaces the redirect to `/admin/payments`.

- Greeting + "Mode admin".
- **"À traiter" cards**, real counts, each a link (greyed when the target page isn't built yet): reçus en attente (exists), signalements ouverts, questions en brouillon à relire.
- **Raccourcis**: main create actions (disabled "Bientôt" until their part exists).

## 3. Question workspace `/redaction` (sub admins)

A small, focused area, closer to a writing tool than to a back office.

```
┌──────────────┬───────────────────────────────────────────────┐
│ ✏️ Questions  │  Bonjour Yasmine 👋 · Gestion des questions   │
│              │                                                │
│ Accueil      │  ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│ Mes questions│  │12 brouil-│ │48 publi- │ │2 signale-│       │
│ Nouvelle     │  │ lons     │ │ ées      │ │ ments    │       │
│ Signalements²│  └──────────┘ └──────────┘ └──────────┘       │
│              │                                                │
│              │  Continuer la saisie                           │
│              │  Cardiologie · Externat Alger 2024 P2  18 q ▶  │
└──────────────┴───────────────────────────────────────────────┘
```

- Nav: **Accueil**, **Mes questions** (list, admin-4), **Nouvelle question** (admin-4), **Signalements** on their questions (admin-8), and **Import** if bulk import is opened to sub admins (admin-11). Unbuilt items show "Bientôt".
- Home cards from their own questions: brouillons, publiées, signalements ouverts (later: renvoyées par un admin, with the admin's comment).
- **"Continuer la saisie"**: the last exam they added questions to, one tap to keep typing (empty state until admin-4).
- Same shell components as the admin shell (one `WorkShell` taking a nav config and an accent), so it costs little to build.
- **Admins can open `/redaction` too** (it's the same question tools, filtered to their own questions) but their switcher points to `/admin`; the admin panel's "Questions" entry shows everyone's questions. Choice A10.

### Routing rules

- `/admin/*` becomes **admin only** in the proxy (`isAdminRoute` → `role === "ADMIN"`). A sub admin is redirected to `/redaction`, a student to `/dashboard`.
- `/redaction/*` is staff only. A student is redirected to `/dashboard`.
- The question editor (admin-4) is built once in `src/components/questions/editor/` and mounted under both `/admin/questions` and `/redaction`; services enforce ownership (`role === "ADMIN" || createdById === user.id`), never the route.

## 4. Permissions foundation

The nav filters and the routing above need it now; every later part needs it too.

- `src/lib/permissions.ts` (pure, tested): actions from the overview table (`question.create`, `question.editOwn`, `question.editAny`, `question.publish`, `structure.manage`, `users.manage`, `codes.generate`, `reports.handleOwn`, `reports.handleAny`, `audit.view`, `payments.review`, `admin.access`) and `can(role, action)`.
- `requirePermission(action)` in `src/server/auth.ts`, next to `requireRole`, used by work-area pages and actions.
- Nav items declare their permission; navs and home cards filter with `can`.
- `/admin/payments` switches to `requirePermission("payments.review")` (same result: admin only).

## Architecture

- `src/components/layout/ViewSwitcher.tsx` (client: links, pending state, shortcut), placed in `TopBar` and the work-area top bar; takes the target view from the role.
- `src/components/work/`: `WorkShell`, `WorkSidebar`, `WorkTopBar`, `WorkShellSkeleton` (shared by admin and question workspace, config-driven).
- `src/lib/work-navigation.ts`: `ADMIN_NAV` and `EDITOR_NAV` sections with `href`, icon, permission, `ready` flag; `workAreaFor(role)` → `/admin` or `/redaction`.
- `src/lib/view.ts` (pure): which view a path belongs to, last-path validation.
- Route groups: `(admin)/admin/…` and new `(editor)/redaction/…`.
- `src/server/staff.ts`: `getAdminHomeData`, `getEditorHomeData(userId)`, `getStaffBadgeCount(user)` (React `cache`, shared by the switcher and the home page; one round trip each).
- Vitest: `can` for every role × action, `workAreaFor`, nav filtering per role, last-path validation (rejects absolute and cross-view URLs).

## Acceptance checks

- [ ] A student never receives the switcher markup; `/admin` and `/redaction` redirect them to `/dashboard`.
- [ ] An admin sees "Étudiant | Admin"; a sub admin sees "Étudiant | Questions". Both switch both ways from any page and land on their last page of the other view.
- [ ] A sub admin opening any `/admin/*` URL is redirected to `/redaction`, and never sees admin nav items.
- [ ] Each view is visually distinct (bar, pill, accent) in light and dark.
- [ ] Badge counts match the database per role; hidden at 0.
- [ ] 375px: no horizontal scroll, the compact switcher works, drawers open.
- [ ] `npm run lint`, `npm test`, `npm run build` pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| A1 | Switcher in the top bar: Étudiant \| Admin for admins, Étudiant \| Questions for sub admins (§1) | small | **yes** |
| A2 | Badge of pending items on the second segment (§1) | small | **yes** |
| A3 | Return to last page of each view (§1) | small | yes |
| A4 | Distinct accent + mode pill per view (§1) | small | **yes** |
| A5 | Admin sidebar, unbuilt items shown "Bientôt" (§2) (or hidden?) | medium | **yes** (show "Bientôt") |
| A6 | Admin home with "À traiter" cards and shortcuts (§2) | medium | **yes** |
| A7 | `permissions.ts` + `requirePermission` (§4) | small | **yes** |
| A8 | `Alt + A` keyboard shortcut (§1) | small | optional |
| A9 | Compact switcher on mobile + user-menu item (§1) | small | yes |
| A10 | Question workspace `/redaction` for sub admins, `/admin` admin only (§3) | medium | **yes** |
| A11 | Route name: `/redaction`, `/questions-studio` or `/gestion-questions`? | – | `/redaction` (short, French) |
| A12 | Sub admins keep free access to every year in the student view? Today all staff bypass subscriptions. | – | **decide** (see below) |

**About A12:** sub admins are often students themselves. Free access to every year is a fair reward for typing questions, and lets them check how their questions look in a session. The alternative: give them only the years they work on (via an `ADMIN_GRANT` subscription), so the role isn't a way to get free access. Recommended: keep the bypass for now, revisit with L5.

## Proposed roadmap for the next parts

> **Superseded** by @context/features/admin-roadmap.md (admin-2 … admin-14, new numbering). The table below is the first draft, kept for history.

| Part | Feature | Where |
| ---- | ------- | ----- |
| admin-2 | Structure: study years (name, price, order, active), modules, courses, sources (with kind) | `/admin` |
| admin-3 | Exams: list, create (module + source + year + period), edit, free-sample flag | `/admin` |
| admin-4 | Question editor: QCM / QCS / QROC, options A–E, explanation, image upload to R2, clinical cases, course ↔ exam module check; "Mes questions" list | `/admin` + `/redaction` |
| admin-5 | Review workflow: drafts queue, preview as a student, publish / send back with a comment, soft delete, duplicate warning (`pg_trgm`) | `/admin` (sub admin sees the outcome) |
| admin-6 | Approval codes: batches, CSV export, used / unused list | `/admin` |
| admin-7 | Users: search, subscriptions, grant a year, promote to sub admin, devices / `maxDevices` | `/admin` |
| admin-8 | Reports inbox: grouped by question, fix / reject | `/admin` (all) + `/redaction` (own) |
| admin-9 | Audit log viewer (before / after diff) | `/admin` |
| admin-10 | Dashboard numbers: subscriptions per year, revenue, codes used, activity | `/admin` |
| admin-11 | Bulk CSV / Excel import with row-by-row preview | `/admin` (+ `/redaction`?) |

Payments review already exists (`/admin/payments`); it moves into the new admin shell in this part.

## Later ideas (not in Part 1)

| # | Idea | What it brings |
| - | ---- | -------------- |
| L1 | **"Voir comme un étudiant de 3A"** | Staff bypass access, so the student view shows every year. A preview mode applying one year's subscription shows what a real student sees (locked sessions, empty states). |
| L2 | **Command palette (`Ctrl + K`)** in the work areas | Jump to any exam, question or user by typing. |
| L3 | **"Modifier" on questions in the player** for staff | From the student view, open the question in the editor when a mistake is spotted (sub admins: only their own). |
| L4 | **Notifications** | Staff get an in-app notice when a receipt, a report or a sent-back question arrives. |
| L5 | **Assign sub admins to modules** | An admin gives each sub admin the modules they cover; their workspace and exam pickers only show those. Avoids two people typing the same exam. |
| L6 | **"En relecture" status** | Today a question is `DRAFT` or `PUBLISHED`. A sub admin could mark a draft "prête à relire", so admins only review finished work (new enum value, admin-5). |
| L7 | **Sub admin contribution stats** | Questions typed, published, reports received per sub admin: useful for the admin, motivating for the sub admin. |
| L8 | **Request an exam** | Sub admins can't create exams; a "Demander un examen" form lets them ask an admin to add the one they want to type. |
