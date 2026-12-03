# Admin Panel – Part 14: Admin dashboard numbers

Needs Parts 9–12 (their data). Rules: @context/features/admin-roadmap.md.

The admin home (`/admin`, Part 1) shows what to handle today. This part adds **how the business and the content are doing**, on the same page below "À traiter", so the owner sees it every time they open the panel.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ Bonjour Admin 👋                         Période: [30 j | 12 mois]   │
│ À traiter   (Part 1 cards)                                           │
├──────────────────────────────────────────────────────────────────────┤
│ Abonnés actifs   Nouveaux (30 j)   Revenus (30 j)   Étudiants actifs │
│ 1 290  ▲ 8 %     214  ▲ 12 %       184 500 DA ▲ 5 %   743 (7 j)       │
├───────────────────────────────────┬──────────────────────────────────┤
│ Abonnés actifs par année (bars)   │ Revenus par mois (12 mois, line) │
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
| Par année | active subscribers per study year (horizontal bars, year colors from `year-style.ts`) |
| Revenus par mois | 12 months, one line, value labels on the last point |
| Activité | answers per day, 30 days, bars |
| Expirations à venir | periods ending in the next 30 days without a renewal: count per year + "Voir" (users list filtered, Part 11), a direct renewal lever |
| Santé du contenu | per study year: published questions, drafts, % without explanation, exams with 0 published question, open reports; each a link to the filtered page |

Each KPI shows the change vs the previous period (▲ / ▼, colored, with the exact previous value in a tooltip).

## 3. Rules

- Charts are SVG components like the rest of the app (no chart library), following the dataviz rules: one accent color, readable labels, accessible names and a hidden data table per chart.
- Queries: one service, few grouped SQL queries; result cached with `"use cache"` + `cacheLife("minutes")` (numbers can be a few minutes old; the "À traiter" cards stay live).
- Time zone: Africa/Algiers for days and months (same as the streak).
- Admins only (`admin.access`); sub admins never see business numbers.

## Architecture

- Service: `src/server/admin/stats.ts` (`getBusinessStats(range)`, `getContentHealth()`).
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
| N6 | Weekly summary email to the owner | small | optional, later |
