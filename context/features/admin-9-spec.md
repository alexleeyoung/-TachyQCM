# Admin Panel – Part 9: Approval codes

Needs Part 2 (kit). Rules: @context/features/admin-roadmap.md.

Codes are how most students pay today: the owner sells printed or messaged codes, one study year each. This part generates them in batches, exports and prints them, and shows which ones were used. Sidebar item "Codes".

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Batches `/admin/codes`

```
┌──────────────────────────────────────────────────────────────────────┐
│ Codes d'activation                              [ + Générer des codes ]│
│ 1 240 codes · 812 utilisés · 37 expirés                              │
├──────────────────────────────────────────────────────────────────────┤
│ Lot                     Année   Codes  Utilisés        Valable jusqu'au │
│ Rentrée 2026 – 3A       3A       200   ████████░ 162   31/12/2026     ⋮ │
│ Promo Résidanat         Rés.      50   ██░░░░░░░  11   15/02/2027     ⋮ │
└──────────────────────────────────────────────────────────────────────┘
```

- One row per batch (`batchLabel` + study year): count, used with a thin bar, expired unused, redeem deadline, creator, date.
- Filters: study year, status (en cours / épuisé / expiré), search by label.
- A **code search** box at the top: type any code → who redeemed it, when, and the subscription it created (support: "my code doesn't work").

## 2. Generate

`FormSheet`: study year, number (1–1000), batch label (required, unique, suggested "Rentrée 2026 – 3A"), redeem deadline (`validUntil`, default 6 months, date picker).

- Codes are cryptographically random (`crypto.randomInt`), format `TQ-XXXX-XXXX` with an alphabet without look-alikes (no 0/O, 1/I/L), the same format the redeem input expects.
- Inserted with `createMany` + `skipDuplicates`, retrying the missing ones (collisions are near impossible but handled).
- After generation: the batch page opens with "Exporter" and "Imprimer" ready.
- Audit: one `CREATE approval_code_batch` row (label, year, count, deadline), not one per code.

## 3. Batch page `/admin/codes/[batch]`

- Table of the batch's codes: code (copy), status (Disponible / Utilisé / Expiré / Révoqué), used by (link to the user, Part 11), used at.
- **Export CSV** (code, year, deadline, status) for spreadsheets / WhatsApp sellers.
- **Imprimer**: an A4 print layout (`@media print`) with 10 cards per page: logo, year, code in large monospace, "Active ton année sur tachyqcm.com → Abonnement → Activer un code", deadline. Cut lines between cards.
- **Révoquer les codes non utilisés** (lost batch, seller left): sets their `validUntil` to now (no schema change); confirmation with the count; audited.
- **Prolonger** the deadline of unused codes.

## Security

- Code lists and exports are admin only (`codes.generate`); CSV export is a Route Handler with the permission check and `Content-Disposition`.
- Rate limits on redeem already exist (subscription feature); nothing changes on the student side.

## Architecture

- Services: `src/server/admin/codes.ts` (`listBatches`, `generateBatch`, `getBatch`, `findCode`, `revokeUnused`, `extendBatch`).
- Pure: `generateCode(random)`, `CODE_ALPHABET`, batch status rules in `src/lib/admin/codes.ts` (shared with `redeem.ts` normalization), with tests.
- Routes: `/admin/codes`, `/admin/codes/[batch]` (label URL-encoded or a hash), `/api/admin/codes/[batch]/export`.
- UI: `src/components/admin/codes/` (`BatchTable`, `GenerateCodesSheet`, `CodeSearch`, `PrintableCodes`).

## Acceptance checks

- [ ] 1000 codes generate in one action, all unique, all redeemable on `/subscription`.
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
| K6 | Seller field on batches (who sells them, to follow sales per seller) | small (migration) | optional |
