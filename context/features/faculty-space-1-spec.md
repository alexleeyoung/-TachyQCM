# Faculty Spaces Part 1: Data model, migration and access

Roadmap and shared rules: @context/features/faculty-space-roadmap.md (decisions F1–F4).

## Overview

Add faculties to the database and scope everything to a **faculty year** (`FacultyYear` = a level in a faculty). Replace the city sources with an exam **kind** (Externat / Résidanat). Existing rows are attached to a default faculty, **Alger**, by the migration.

No visible change in this part: the app keeps working on Alger through a temporary `getDefaultFaculty()`, which part 2 removes.

## Decisions to confirm at the start

**Confirmed by the owner on 2026-12-03: D1–D4 as recommended.**

| # | Question | Recommended |
|---|---|---|
| D1 | Exam kinds | **Externat and Résidanat only**, as the owner said. `INTERNAT` is removed and existing Internat exams become Externat. |
| D2 | Default faculty for existing rows | **Alger** (slug `alger`), created by the migration so no row is lost. |
| D3 | Can a student hold subscriptions in several faculties? | **Yes.** Part 2 adds a faculty switcher. |
| D4 | Remember the last faculty | `User.lastFacultyId` (works across devices) plus a `tq_faculty` cookie (read by the proxy without a database query). |

## Schema

### New models

```prisma
model Faculty {
  id        String   @id @default(cuid())
  slug      String   @unique // "alger": URL segment, lowercase a–z and dashes, not a reserved word
  name      String   @unique // "Alger": shown under the logo
  fullName  String   @map("full_name") // "Faculté de médecine d'Alger"
  code      String   @unique // "ALG": 3 uppercase letters, monogram (I1) and code prefix (I4)
  color     String   // palette key, e.g. "red", "teal", "violet" (I1); real colors live in globals.css
  emblemKey String?  @map("emblem_key") // regional emblem image in the PUBLIC R2 bucket (I1); null = monogram
  sortOrder Int      @default(0) @map("sort_order")
  isActive  Boolean  @default(false) @map("is_active") // shown on the faculty picker
  createdAt DateTime @default(now()) @map("created_at")

  years     FacultyYear[]
  staff     StaffFaculty[]
  lastUsers User[]        @relation("LastFaculty")
  visits    FacultyVisit[]
  interests FacultyInterest[]

  @@map("faculties")
}

// Last time a student opened a faculty's dashboard: "Nouveau à Alger" banner (I3)
model FacultyVisit {
  userId     String   @map("user_id")
  facultyId  String   @map("faculty_id")
  lastSeenAt DateTime @default(now()) @map("last_seen_at")

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@id([userId, facultyId])
  @@map("faculty_visits")
}

// Email left on a "Bientôt" faculty, to tell them when it opens (I7)
model FacultyInterest {
  id         String    @id @default(cuid())
  facultyId  String    @map("faculty_id")
  email      String    // lowercased
  userId     String?   @map("user_id") // set when the person was logged in
  createdAt  DateTime  @default(now()) @map("created_at")
  notifiedAt DateTime? @map("notified_at")

  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)
  user    User?   @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@unique([facultyId, email])
  @@index([facultyId, notifiedAt])
  @@map("faculty_interests")
}

// A level offered in a faculty: what is sold and what content hangs on
model FacultyYear {
  id          String   @id @default(cuid())
  facultyId   String   @map("faculty_id")
  studyYearId String   @map("study_year_id")
  priceDzd      Int       @map("price_dzd")
  promoPriceDzd Int?      @map("promo_price_dzd") // launch price (I6)
  promoEndsAt   DateTime? @map("promo_ends_at") // the launch price applies while now < promoEndsAt
  isActive      Boolean   @default(true) @map("is_active")
  createdAt     DateTime  @default(now()) @map("created_at")

  faculty   Faculty   @relation(fields: [facultyId], references: [id], onDelete: Restrict)
  studyYear StudyYear @relation(fields: [studyYearId], references: [id], onDelete: Restrict)
  modules       Module[]
  subscriptions Subscription[]
  approvalCodes ApprovalCode[]
  payments      Payment[]
  paymentProofs PaymentProof[]
  studySessions StudySession[]

  @@unique([facultyId, studyYearId])
  @@index([studyYearId])
  @@map("faculty_years")
}

// Faculties a sub admin may work on (F4). Admins don't need rows.
model StaffFaculty {
  userId    String   @map("user_id")
  facultyId String   @map("faculty_id")
  createdAt DateTime @default(now()) @map("created_at")

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@id([userId, facultyId])
  @@index([facultyId])
  @@map("staff_faculties")
}
```

### Changed models

| Model | Change |
|---|---|
| `StudyYear` | Keeps `name`, `slug`, `sortOrder`, `unlocksAllYears`. **Removes** `priceDzd` and `isActive` (moved to `FacultyYear`). Its relations to modules, subscriptions, codes, payments, receipts and sessions move to `FacultyYear`. |
| `Module` | `studyYearId` → `facultyYearId`; unique `(facultyYearId, name)`. |
| `Exam` | `sourceId` → `kind SourceKind`; unique `(moduleId, kind, examYear, period)`; index `(moduleId, examYear)` kept. New `publishedAt DateTime? @map("published_at")`: when its first questions were published (I3; "Nouveau" badges use it instead of `createdAt`). |
| `Subscription`, `ApprovalCode`, `Payment`, `PaymentProof`, `StudySession` | `studyYearId` → `facultyYearId`, with the same delete rules and indexes. The partial unique index `payment_proofs_one_pending` becomes `(user_id, faculty_year_id) WHERE status = 'PENDING'`. |
| `StudySession` | New `kindFilters SourceKind[] @map("kind_filters")`, which replaces the `SessionSource` rows. |
| `User` | New `lastFacultyId String? @map("last_faculty_id")` (`SetNull`) and the `staffFaculties`, `facultyVisits` and `facultyInterests` relations. |
| `SourceKind` | `EXTERNAT`, `RESIDANAT` (D1). |
| **Removed** | `Source`, `SessionSource`. |

## Migration

Write the migration with `prisma migrate dev --create-only`, edit the SQL by hand, and keep everything in **one** migration so production never sees a half-migrated state.

1. **Safety check first** (inside the migration, `DO $$ … RAISE EXCEPTION`):
   - After the sources are replaced by kinds, two exams of the same module, kind, year and period would collide (e.g. "Externat Alger 2024 P1" and "Externat Oran 2024 P1" in Cardiologie). If any such pair exists, stop and list them.
   - On production, run the same query by hand before deploying. Also note the counts of exams, subscriptions, codes, payments and receipts.
2. Create `faculties`, `faculty_years`, `staff_faculties`, `faculty_visits` and `faculty_interests`. Insert the default faculty **Alger** (`code = 'ALG'`, `color = 'red'`, `is_active = true`, D2).
3. Insert one `faculty_years` row per study year for Alger, copying `price_dzd` and `is_active`.
4. For modules, subscriptions, approval codes, payments, payment receipts and study sessions:
   - add `faculty_year_id`
   - fill it from `study_year_id` through Alger's faculty year
   - set it `NOT NULL`, add the foreign key and indexes, then drop `study_year_id`
5. Exams:
   - add `kind`, filled from `sources.kind` (`INTERNAT` → `EXTERNAT`)
   - drop `source_id`
   - add the new unique key
   - add `published_at`, filled with `created_at` for exams that have at least one published question
6. Study sessions: fill `kind_filters` from their `session_sources` (distinct kinds), then drop `session_sources` and `sources`.
7. Rebuild the `SourceKind` enum without `INTERNAT`.
8. Recreate `payment_proofs_one_pending` on `faculty_year_id`, and drop `price_dzd` / `is_active` from `study_years`.
9. Hand-written checks:
   - `faculties.code ~ '^[A-Z]{3}$'`
   - `faculty_years`: `promo_price_dzd` and `promo_ends_at` are both null or both set, and `promo_price_dzd < price_dzd`

**Dev branch:** if the safety check fails on demo data, reset the dev branch (dev only) and reseed with the new demo seed below.

**Production:** applied by the Vercel build like every migration, after the owner has checked the counts and the safety query. No other data is written.

Update the overview's hand-written constraints section with the new `payment_proofs_one_pending`.

## Seeds

- **Reference seed** (`prisma/seed-data/reference.ts`): study years without price, no sources. **No faculties**: in production, faculties and their years are created by the admin (part 4).
- **Demo seed** (dev branch only, `npm run seed:demo`), kept small:
  - **Alger**: everything the seed has today (all levels, existing modules and exams). Exams that came from other cities are rebalanced so no module, kind, year and period repeats.
  - **Oran**: 3A and Résidanat with 2 modules, 4 exams and about 40 questions.
  - **Constantine**: active, with no years open, so the picker shows it as "Bientôt".
  - **Accounts**: one student subscribed in Oran only, one in both Alger and Oran, one sub admin assigned to Oran.
  - **Extras**: no emblem uploaded (the monograms show; emblems are uploaded in the admin, part 4); distinct codes and colors per faculty (Alger `ALG` red, Oran `ORA` teal, Constantine `CST` violet); Oran 3A with a launch price ending in 20 days (I6); 2 interest emails on Constantine (I7); one Alger exam published 2 days ago and an older `FacultyVisit` for `demo@`, so the "Nouveau à Alger" banner shows (I3); new codes in the `TQ-ALG-XXXX-XXXX` format (I4).
- `script/check-seed.ts` checks the new rules:
  - every module, code, subscription, payment, receipt and session points to a faculty year
  - no exam repeats module, kind, year and period
  - a session's questions all come from its own faculty year

## Server

| File | Change |
|---|---|
| `src/server/faculties.ts` (new) | `getActiveFaculties()` and `getFacultyBySlug(slug)`, both `"use cache"` with tag `faculties`. `getDefaultFaculty()` is **temporary**, with a `TODO(faculty-2)` comment, and returns Alger. |
| `src/server/access.ts` | `getAccessibleFacultyYearIds(userId, facultyId)`: active subscriptions to that faculty's years; a Résidanat subscription in that faculty unlocks all its active years (F3); admins open every year; sub admins open the years of their assigned faculties. Directly subscribed years stay open even when hidden, as today. |
| `src/server/subscriptions.ts` | `grantYear(userId, facultyYearId, …)`; the advisory lock key becomes user plus faculty year. |
| `src/lib/faculty/price.ts` (new) | `currentPrice(facultyYear, now)`: `{ price, regularPrice, promoEndsAt }`. The launch price applies while `now < promoEndsAt` (I6). A receipt stores this price at upload time (`PaymentProof.amountDzd`), as today. |
| `src/lib/subscriptions/code-format.ts` (new or in the existing redeem code) | `formatCode(facultyCode, random)` → `TQ-ALG-7K2P-9XWD`. `normalizeCode` accepts the new format and the old `TQ-XXXX-XXXX` (I4). |
| `src/server/codes.ts`, `payment-proofs.ts`, `structure.ts`, `sessions.ts`, `session-questions.ts`, `dashboard.ts`, `player.ts`, `answers.ts`, `staff.ts`, `admin/*` | Read and write `facultyYearId`; the source filter becomes `kind IN (…)`; the source name in labels becomes the kind label. Pages pass `getDefaultFaculty()` until part 2. |
| `src/lib/faculty/slug.ts` (new) | `RESERVED_SLUGS` (`login`, `register`, `forgot-password`, `reset-password`, `verify-email`, `admin`, `redaction`, `api`, `settings`, `account`, `sessions`, `dashboard`, `subscription`, `favorites`, `statistics`, `seed`, `_next`, `favicon.ico`, …) and `isValidFacultySlug`. |

The admin "Sources" tab is removed in this part; part 4 builds faculty management.

## Tests

- Vitest: `isValidFacultySlug`; `currentPrice` (before, at and after the end date); `formatCode` / `normalizeCode` (both formats); the access rules (pure part: direct subscription, Résidanat in the same faculty only, a Résidanat in another faculty unlocks nothing, staff); kind labels.
- Every existing `*:check` script is updated and passes on the dev branch.
- A new `npm run faculty:check` checks:
  - the migrated data has no row without a faculty year
  - access follows F3
  - a code for one faculty grants that faculty's year only

## Out of scope

URLs, picker, branding (part 2); per-faculty UI and caches (part 3); admin faculty screens (part 4).
