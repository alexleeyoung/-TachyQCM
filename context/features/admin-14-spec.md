# Admin Panel – Part 14: Admin dashboard numbers

Needs Parts 9–12 (their data). Rules: @context/features/admin-roadmap.md.

The admin home (`/admin`, Part 1) shows what to handle today. This part adds **how the business and the content are doing**, on the same page below "À traiter", so the owner sees it every time they open the panel.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

Since faculty spaces 4.1, `/admin` is the faculty cards page and each faculty has its own home (`/admin/[faculty]`). The numbers follow the same split:

- **`/admin` (global)**: below the faculty cards, the KPI row for all faculties, then **a per-faculty breakdown** (subscribers, revenue, answers, one row per faculty, faculty color dot, sorted by revenue) instead of "par année". Hidden faculties are counted and tagged "Masquée"; "Bientôt" faculties show their interested people count (`FacultyInterest`), the demand signal for which faculty to open next.
- **`/admin/[faculty]` (faculty home)**: the same blocks for that faculty only: KPIs, subscribers per level, revenue per month, answers per day, expirations, content health per level.
- Definitions per faculty:
  - Abonnés actifs: distinct users with an active period on a year of the faculty (a student with 3A and Résidanat of Oran counts once). **Globally**, a student subscribed in Alger and Oran counts once in the total and once in each faculty row, so the rows can add up to more than the total; the table says so in a footnote.
  - Revenus: by the faculty year of the receipt / payment, at the amount paid (launch prices included).
  - Launch price on: the faculty row shows "Prix de lancement jusqu'au …" so a lower revenue per student is explained.
- Cache: `"use cache"` + `cacheLife("minutes")`, with the faculty id in the arguments (one entry for the global page, one per faculty).

## 1. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ Bonjour Admin 👋                         Période: [30 j | 12 mois]   │
│ À traiter   (Part 1 cards)                                           │
├──────────────────────────────────────────────────────────────────────┤
│ Abonnés actifs   Nouveaux (30 j)   Revenus (30 j)   Étudiants actifs │
│ 1 290  ▲ 8 %     214  ▲ 12 %       184 500 DA ▲ 5 %   743 (7 j)       │
├───────────────────────────────────┬──────────────────────────────────┤
│ Par faculté (bars) / par niveau   │ Revenus par mois (12 mois, line) │
├───────────────────────────────────┼──────────────────────────────────┤
│ Activité: réponses / jour (30 j)  │ Expirations à venir (30 j)       │
├───────────────────────────────────┴──────────────────────────────────┤
│ Santé du contenu: questions publiées par année · brouillons ·        │
│ sans explication · examens vides · signalements ouverts              │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Numbers

| Block | Definition |
| ----- | ---------- |
| Abonnés actifs | distinct users with a period where `startsAt <= now < expiresAt`; Résidanat counted once |
| Nouveaux | first subscription ever in the period |
| Revenus | approved receipts (+ paid online payments later) in the period, Algiers time; codes excluded unless Part 10 P4 |
| Étudiants actifs | users who answered at least one question in the last 7 days |
| Par faculté / par niveau | global page: active subscribers and revenue per faculty (horizontal bars, faculty colors); faculty home: active subscribers per level of that faculty (year colors from `year-style.ts`) |
| Revenus par mois | 12 months, one line, value labels on the last point |
| Activité | answers per day, 30 days, bars |
| Expirations à venir | periods ending in the next 30 days without a renewal: count per faculty year ("3A · Oran") + "Voir" (users list filtered by faculty and level, Part 11), a direct renewal lever |
| Santé du contenu | faculty home only, per level: published questions, drafts, % without explanation, exams with 0 published question, open reports; each a link to the filtered page of that faculty. On `/admin` the faculty cards already carry the short version |

Each KPI shows the change vs the previous period (▲ / ▼, colored, with the exact previous value in a tooltip).

## 3. Rules

- Charts are SVG components like the rest of the app (no chart library), following the dataviz rules: one accent color, readable labels, accessible names and a hidden data table per chart.
- Queries: one service, few grouped SQL queries; result cached with `"use cache"` + `cacheLife("minutes")` (numbers can be a few minutes old; the "À traiter" cards stay live).
- Time zone: Africa/Algiers for days and months (same as the streak).
- Admins only (`admin.access`); sub admins never see business numbers.

## Architecture

- Service: `src/server/admin/stats.ts` (`getBusinessStats(range, facultyId?)`, `getFacultyBreakdown(range)`, `getContentHealth(facultyId)`).
- Pure: period ranges, change %, series filling (missing days = 0) in `src/lib/admin/stats.ts`, with tests.
- UI: `src/components/admin/stats/` (`KpiCard`, `BarList`, `LineChart`, `DailyBars`, `ContentHealthTable`).

## Acceptance checks

- [ ] Every number matches a direct SQL count on the dev branch (`script/check-admin-stats.ts`).
- [ ] The page stays under ~1.5 s warm with the cache.
- [ ] Charts are readable in light and dark and at 375px (bars stack, line chart scrolls horizontally only if needed).
- [ ] Lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| N1 | KPI row with change vs previous period (§2) | small | **yes** |
| N2 | Subscribers per year + revenue per month charts (§2) | medium | **yes** |
| N3 | Activity per day (§2) | small | yes |
| N4 | Upcoming expirations (§2) | small | **yes** |
| N5 | Content health table (§2) | small | **yes** |
| N6 | Weekly summary email to the owner (one line per faculty) | small | optional, later |
| N7 | Per-faculty breakdown on `/admin` and the same blocks on each faculty home (Faculty scope) | small | **yes** |
| N8 | **Faculty funnel**: landing visits → sign-ups with `?faculty=` → first subscription, per faculty, to see which landing page converts (needs a visit counter on `/[faculty]`, no personal data) | medium | optional |
| N9 | **Content coverage per faculty**: exams typed vs the years × periods grid (Part 4 coverage view), as a % per level, to plan the sub admins' work | small | yes |
