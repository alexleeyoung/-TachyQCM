# Admin Panel – Part 9: Approval codes

Needs Part 2 (kit). Rules: @context/features/admin-roadmap.md.

Codes are how most students pay today: the owner sells printed or messaged codes, one faculty year each ("3A · Oran"). This part generates them in batches, exports and prints them, and shows which ones were used. Sidebar item "Codes" (faculty section).

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- Codes belong to a **faculty year** (`ApprovalCode.facultyYearId`, faculty spaces 1). The page lives inside the faculty: `/admin/[faculty]/codes` and `/admin/[faculty]/codes/[batch]`.
- Format `TQ-<FACULTY CODE>-XXXX-XXXX`, e.g. `TQ-ORA-7K2P-9XWD` (I4), built with `formatCode(faculty.code, random)` from `src/lib/subscriptions/codes.ts`, the same format the student input pre-fills. Old `TQ-XXXX-XXXX` codes keep working and show as "Ancien format".
- A batch is identified by **faculty year + label**; the label is unique inside the faculty and suggested with the faculty: "Rentrée 2026 – 3A Oran".
- A Résidanat code unlocks Résidanat **of that faculty** and its six years only (F3); the generate sheet says so under the level select ("Débloque aussi les 6 années d'Oran").
- Generating is allowed for an open **and hidden** faculty year (codes can be sold before the launch), with a warning "Cette année n'est pas encore visible par les étudiants".
- **Code search is global**: the prefix tells the faculty, so typing `TQ-ORA-…` anywhere opens Oran's result; an old code is searched in every faculty. Put the search box on the faculty page and in the `/admin` global block.
- The print card and CSV show the faculty: "3ème année · Oran", the faculty emblem (or monogram), and the student link `tachyqcm.com/oran/subscription#code`.
- Audit `approval_code_batch` rows carry the faculty year.
- Caches: none (codes never change student content).

## 1. Batches `/admin/[faculty]/codes`

```
┌──────────────────────────────────────────────────────────────────────┐
│ Codes d'activation · Oran                       [ + Générer des codes ]│
│ 1 240 codes · 812 utilisés · 37 expirés                              │
├──────────────────────────────────────────────────────────────────────┤
│ Lot                       Niveau  Codes  Utilisés      Valable jusqu'au │
│ Rentrée 2026 – 3A Oran    3A       200   ████████░ 162  31/12/2026    ⋮ │
│ Promo Résidanat Oran      Rés.      50   ██░░░░░░░  11  15/02/2027    ⋮ │
└──────────────────────────────────────────────────────────────────────┘
```

- One row per batch (`batchLabel` + faculty year): count, used with a thin bar, expired unused, redeem deadline, creator, date.
- Filters: niveau, status (en cours / épuisé / expiré), search by label.
- A **code search** box at the top: type any code → who redeemed it, when, and the subscription it created (support: "my code doesn't work").

## 2. Generate

`FormSheet`: niveau (this faculty's years, hidden ones marked "Masquée"), number (1–1000), batch label (required, unique in the faculty, suggested "Rentrée 2026 – 3A Oran"), redeem deadline (`validUntil`, default 6 months, date picker).

- Codes are cryptographically random (`crypto.randomInt`), format `TQ-ORA-XXXX-XXXX` (`formatCode`) with an alphabet without look-alikes (no 0/O, 1/I/L), the same format the redeem input expects.
- Inserted with `createMany` + `skipDuplicates`, retrying the missing ones (collisions are near impossible but handled).
- After generation: the batch page opens with "Exporter" and "Imprimer" ready.
- Audit: one `CREATE approval_code_batch` row (label, year, count, deadline), not one per code.

## 3. Batch page `/admin/[faculty]/codes/[batch]`

- Table of the batch's codes: code (copy), status (Disponible / Utilisé / Expiré / Révoqué), used by (link to the user, Part 11), used at.
- **Export CSV** (code, faculty year "3A · Oran", deadline, status) for spreadsheets / WhatsApp sellers.
- **Imprimer**: an A4 print layout (`@media print`) with 10 cards per page: logo with the faculty name, faculty emblem, level, code in large monospace, "Active ton année sur tachyqcm.com/oran → Abonnement → Activer un code", deadline. Cut lines between cards.
- **Révoquer les codes non utilisés** (lost batch, seller left): sets their `validUntil` to now (no schema change); confirmation with the count; audited.
- **Prolonger** the deadline of unused codes.

## Security

- Code lists and exports are admin only (`codes.generate`); CSV export is a Route Handler with the permission check and `Content-Disposition`.
- Rate limits on redeem already exist (subscription feature); nothing changes on the student side.

## Architecture

- Services: `src/server/admin/codes.ts` (`listBatches(facultyId)`, `generateBatch(actor, facultyId, facultyYearId, …)` with `assertFacultyYearIn`, `getBatch(facultyId, …)`, `findCode(code)` global, `revokeUnused`, `extendBatch`).
- Pure: `generateCode(random)` returning the random part only, `CODE_ALPHABET`, batch status rules in `src/lib/admin/codes.ts`; the full code always goes through the existing `formatCode` (shared with `redeem.ts` normalization), with tests.
- Routes: `/admin/[faculty]/codes`, `/admin/[faculty]/codes/[batch]` (label URL-encoded or a hash), `/api/admin/codes/[batch]/export` (checks the batch's faculty).
- UI: `src/components/admin/codes/` (`BatchTable`, `GenerateCodesSheet`, `CodeSearch`, `PrintableCodes`).

## Acceptance checks

- [ ] 1000 codes generate in one action, all unique, all in `TQ-<CODE>-XXXX-XXXX`, all redeemable on `/<faculty>/subscription`, and each grants its own faculty year (also when redeemed from another faculty's page, rule S1 of faculty spaces 3).
- [ ] Oran's codes page never lists Alger's batches; a faculty year id of another faculty is refused.
- [ ] Revoked and expired codes are refused at redeem.
- [ ] The print page fits 10 cards per A4 page with no card cut across pages.
- [ ] Code search finds the user who redeemed a code.
- [ ] Lint, tests, build pass; `script/check-admin-codes.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| K1 | Batches list + generate (§1, §2) | medium | **yes** |
| K2 | Batch page with CSV export (§3) | small | **yes** |
| K3 | Printable cards (§3) | small | **yes** |
| K4 | Revoke / extend unused codes (§3) | small | yes |
| K5 | Code search (§1) | small | **yes** |
| K6 | Seller field on batches (who sells them, to follow sales per seller) | small (migration) | optional; more useful now, since each faculty will have its own local seller |
| K7 | **Launch codes**: a batch tied to the faculty year's launch price period (deadline defaulted to `promoEndsAt`), for the opening of a new faculty | small | optional |
| K8 | **Codes for the "Me prévenir" list**: when a faculty opens, generate one code per interested person and send it with the "Prévenir" email (faculty spaces 4.2) as a welcome offer | medium | optional, later |
