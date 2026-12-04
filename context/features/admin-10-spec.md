# Admin Panel – Part 10: Payments, history and search

Needs Part 2 (kit). Rules: @context/features/admin-roadmap.md.

`/admin/payments` today is a queue of pending receipts (subscription feature). This part turns it into the full payments page: the queue stays first, and the admin can find any past receipt, see what was approved or rejected, and follow revenue.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- `/admin/payments` stays **global** (sidebar "Toutes les facultés"). Faculty spaces 4.1 already added the faculty chips with pending counts (`countPendingProofsByFaculty`, `?faculty=<slug>`) and the "3A · Oran" labels (`levelShort`); this part keeps them on both tabs.
- Historique: a **Faculté** column and filter, then **Niveau** (levels, not faculty years, so "3A in every faculty" is one click).
- Revenue strip: totals per faculty first, then per level inside the selected faculty.
- The faculty home (`/admin/[faculty]`) receipts card keeps linking to `/admin/payments?faculty=<slug>`.
- Receipts are only uploaded for visible faculties (faculty spaces 4.2), but a faculty hidden later still shows its old receipts, with a "Masquée" tag.

## 1. Page layout

Tabs: **À vérifier** (count) · **Historique**. Summary chips at the top: "3 en attente · 41 approuvés ce mois · 184 500 DA ce mois".

### À vérifier (existing queue, restyled with the kit)

- Same cards and actions as today (`ProofReviewCard`: image, duplicate warning, approve, reject with a reason).
- Layout upgraded to master / detail on desktop: list on the left (student, "3A · Oran", amount, date), the receipt image large on the right with zoom (`ImageViewer`), so the admin can read the reference without opening a new tab.
- Keyboard: `J` / `K` next / previous, `A` approve, `R` reject (focuses the reason).
- Reject reasons as quick chips ("Montant incorrect", "Reçu illisible", "Reçu déjà utilisé", "Autre…").

### Historique

- `DataTable`: date, student (link to Part 11), faculty, level, amount, method (Reçu / Code / En ligne later), status (Approuvé / Refusé), reviewed by, reviewed at.
- Filters: faculty, level, status, date range, reviewer; search by student name or email.
- Row → detail sheet: the receipt image (if not yet purged after 90 days: "Image supprimée le …"), the reason if rejected, the subscription created and its dates.

## 2. Revenue strip

At the top of Historique: amount approved this month vs last month, per faculty (small horizontal bars, faculty colors), then per level when one faculty is selected, count of receipts. Amounts are what the student paid (`PaymentProof.amountDzd`, the launch price when there was one), never the current price. Only `RECEIPT` today; `PAYMENT` (Chargily) joins automatically when online payment lands. Codes have no amount (sold outside the app); decision P4 adds a price per batch later if wanted.

## 3. Corrections

- **Approved by mistake**: no "unapprove" here. The admin shortens or ends the subscription from the user page (Part 11), which is audited. The receipt stays approved (financial record).
- **Rejected by mistake**: the student can send a new receipt; nothing to add.

## Architecture

- Services: `src/server/payment-proofs.ts` gains `listProofHistory` (paginated, filters including `facultyId` and `studyYearId`), `getProofDetail`, `getRevenueSummary(month, facultyId?)`; the queue functions stay.
- UI: `src/components/admin/payments/` (`ProofQueue` master/detail, `ProofHistoryTable`, `ProofDetailSheet`, `RevenueStrip`); `ProofReviewCard` split into list item + detail.
- Pure: reject reason presets, month ranges in Africa/Algiers time in `src/lib/admin/payments.ts`.

## Acceptance checks

- [ ] The queue works as before (approve once, reject with reason, emails), now with keyboard and master / detail.
- [ ] Any reviewed receipt is found by student name or email.
- [ ] Monthly amounts match the sum of approved receipts (script check), in Algiers time.
- [ ] Lint, tests, build pass.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| P1 | Queue master / detail + keyboard + reason chips (§1) | medium | **yes** |
| P2 | History with filters and detail sheet (§1) | medium | **yes** |
| P3 | Revenue strip (§2) | small | yes |
| P4 | Price per code batch, to count code revenue | small (migration) | optional |
| P5 | **Receipt sent to the wrong faculty**: in the review, "Approuver pour une autre faculté…" (same level, open there) when the student clearly meant another faculty, instead of rejecting and making them upload again | small | optional |
