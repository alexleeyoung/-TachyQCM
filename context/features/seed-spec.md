# Seed Data Specification

## Overview

Create seed scripts that fill the Neon **development** database with realistic sample data for development, testing and demos of TachyQCM.

The data must cover **every important state** of the app, so every screen and business rule can be tested without entering anything by hand:

- subscriptions: active, expiring, expired
- codes: used and unused
- sessions: in progress, completed and locked
- questions: draft and soft-deleted
- reports: open and handled

Base everything on the real schema in @prisma/schema.prisma (snake_case columns via `@map`, the 4 `CHECK` constraints of the init migration) and the business rules in @context/medecine-overview.md.

### Out of scope

- Wiring the dashboard to the database. The UI keeps using `src/lib/mock-data.ts` until the data-fetching features.
- Auth.js. Demo accounts get password hashes now, so they work as soon as login exists.
- Any schema change or migration.

## Current state (already done in the database setup)

- `prisma/seed.ts` exists. It upserts 7 study years (price `0`) and 10 sources. It is configured in `prisma.config.ts` as `migrations.seed: "tsx prisma/seed.ts"` and runs with `npx prisma db seed`.
- `tsx` and `dotenv` are installed. Seeds connect with `DIRECT_URL` through `PrismaNeon`, like `src/lib/prisma.ts`. They don't import that file, because it is `server-only`.
- `script/test-db.ts` is the database smoke test.
- **Prisma 7 never runs the seed automatically**, not even after `migrate reset`. Every reset must be followed by an explicit seed command.
- `src/server/sessions.ts` does **not** exist yet.

## Two seed scripts

| Script                | Command              | Contains                                   | Production?           |
| --------------------- | -------------------- | ------------------------------------------ | --------------------- |
| `prisma/seed.ts`      | `npx prisma db seed` | Reference data only: study years, sources  | ✅ Yes (idempotent)   |
| `prisma/seed-demo.ts` | `npm run seed:demo`  | Reference data + all demo data below       | ❌ **Never**          |

- **Reference seed (`seed.ts`):**
  - Export the reference logic as a function, e.g. `seedReference(prisma)`. `seed.ts` calls it when run directly, and `seed-demo.ts` imports it.
  - Keep `update: {}` in the upserts. The reference seed must never overwrite prices or names an admin changed later.
- **Production guard:** `seed-demo.ts` refuses to run when either of these is true. It prints a clear error and exits with code 1.
  - `NODE_ENV === "production"`.
  - The host of `DIRECT_URL` is not listed in `ALLOWED_SEED_HOSTS`, a comma-separated list of Neon dev branch hosts. **If the variable is empty or missing, refuse.** This is safer than allowing everything by default.
- **Idempotent:** running `seed:demo` twice gives the same data with no duplicates. Demo data is identified by these markers, and only marked rows are ever deleted:

  | Data                             | Marker                                                                   |
  | -------------------------------- | ------------------------------------------------------------------------ |
  | Users                            | email ending in `@tachyqcm.test`                                         |
  | Payments                         | `checkoutId` starting with `seed_chk_`                                   |
  | Approval codes                   | `batchLabel` starting with `Seed – `, or `createdById` = demo admin     |
  | Modules (and their courses, exams, clinical cases, questions) | modules created by the seed: see "Content" below |
  | Audit logs                       | `actorId` = a demo user, or `entityId` of demo data                      |

  - At the start, delete the previous demo data in reverse dependency order. Many relations are `Restrict` (subscription → code / payment, session question → question…), so the order matters. The seed then recreates it.
  - Module, course and exam rows can be upserted on their unique keys (`[studyYearId, name]`, `[moduleId, name]`, `[moduleId, sourceId, examYear, period]`). Their questions and clinical cases are deleted and recreated.
  - If a **non-demo** row blocks a delete, for example a real dev account with a session on demo questions, stop with a clear message naming the table. Never delete non-demo data.
- **Deterministic:**
  - Use `@faker-js/faker` with `faker.seed(42)` for every random value.
  - Generate codes with a seeded random function, never `Math.random()` or `crypto`.
  - Two runs produce the same rows. Only dates move with "now".
- **Transactions:**
  - Wrap each logical block (users and access, content, sessions, extras) in one interactive transaction.
  - Raise the timeout (e.g. `{ timeout: 60_000 }`), because Neon over the network is slower than local Postgres.
  - Prefer `createMany` over row-by-row inserts.
- **Summary:** at the end, print rows per table, the demo login list, and the test codes.

## Shared rules

- **Password for every demo account:** `12345678`, hashed with `bcryptjs` (12 rounds). Hash it **once** and reuse the hash: 40 hashes at 12 rounds would add about 10 seconds.
- **`emailVerified`:** set to now for every demo account.
- **Dates:** relative to now (`subDays(now, 20)`, `addYears(start, 1)` from `date-fns`), so the states stay valid whenever the seed runs.
- **Language:** all content in French, like real Algerian faculty exams.
- **Medical content:**
  - Questions must be **medically accurate and simple**: well-known textbook facts.
  - They are fake exams, not fake medicine: no invented doses, values or facts.
  - Each explanation is 1–3 sentences.
- **Images:**
  - Use small placeholder files committed in `public/seed/`: `ecg-placeholder.png`, `radio-thorax-placeholder.png`, `clinical-case-placeholder.png`.
  - Store them as relative URLs (`/seed/ecg-placeholder.png`). No external images.

---

## 1. Reference data (`seed.ts`)

### Study years

| slug        | name       | sortOrder | priceDzd | unlocksAllYears |
| ----------- | ---------- | --------- | -------- | --------------- |
| `1a`        | 1ère année | 1         | 2500     | false           |
| `2a`        | 2ème année | 2         | 2500     | false           |
| `3a`        | 3ème année | 3         | 3000     | false           |
| `4a`        | 4ème année | 4         | 3000     | false           |
| `5a`        | 5ème année | 5         | 3000     | false           |
| `6a`        | 6ème année | 6         | 3000     | false           |
| `residanat` | Résidanat  | 7         | 5000     | true            |

> Test prices only. Real prices are set from the admin panel before launch. Because the upsert has `update: {}`, the dev database created during the database setup keeps price `0`. `seed-demo.ts` sets these test prices explicitly on the demo database.

### Sources

Externat Alger, Externat Oran, Externat Constantine, Externat Annaba, Externat Blida, Externat Tizi Ouzou, Externat Sétif, Externat Batna, Externat Tlemcen, Externat Sidi Bel Abbès, with `sortOrder` in this order. These are already seeded.

---

## 2. Demo users (`seed-demo.ts`)

Each account exists to test one situation. All of them are printed in the final summary.

| Email                     | Name            | Role        | Situation to test                                                        |
| ------------------------- | --------------- | ----------- | ------------------------------------------------------------------------ |
| `admin@tachyqcm.test`     | Admin TachyQCM  | `ADMIN`     | Full admin panel                                                         |
| `subadmin@tachyqcm.test`  | Yasmine Contenu | `SUB_ADMIN` | Owns some questions (published + drafts) and can edit only those         |
| `subadmin2@tachyqcm.test` | Karim Contenu   | `SUB_ADMIN` | Owns other questions, to test that sub admin 1 can't edit them           |
| `demo@tachyqcm.test`      | Amine Benali    | `USER`      | **Main demo account**: 3ème + 5ème année active, rich history            |
| `expiring@tachyqcm.test`  | Sarah Haddad    | `USER`      | 3ème année expires in **10 days**, for the renewal warning               |
| `expired@tachyqcm.test`   | Walid Mansouri  | `USER`      | 5ème année expired **20 days ago**, for locked sessions                  |
| `residanat@tachyqcm.test` | Lina Cherif     | `USER`      | Résidanat active, for access to all years                                |
| `free@tachyqcm.test`      | Nour Ziani      | `USER`      | No subscription: only free-sample exams                                  |
| `devices@tachyqcm.test`   | Rayan Kaci      | `USER`      | Already 2 devices registered, for the device-limit refusal               |
| `google@tachyqcm.test`    | Imene Saadi     | `USER`      | OAuth only: `passwordHash = null` + an `Account` row (provider `google`) |

Also create **30 extra students**, `student01@tachyqcm.test` … `student30@tachyqcm.test`:

- Algerian first and last names, picked by faker from a small hardcoded list in `prisma/seed-data/names.ts`.
- Each gets 1 active subscription (`CODE` or `PAYMENT`), spread across the years, so the admin dashboard numbers look realistic.

---

## 3. Access: subscriptions, codes, payments

### Subscriptions

| User      | Year       | Source                             | startsAt       | expiresAt         |
| --------- | ---------- | ---------------------------------- | -------------- | ----------------- |
| demo      | 3ème année | `CODE`                             | now − 60 days  | startsAt + 1 year |
| demo      | 5ème année | `PAYMENT`                          | now − 10 days  | startsAt + 1 year |
| expiring  | 3ème année | `CODE`                             | now − 355 days | now + 10 days     |
| expired   | 5ème année | `CODE`                             | now − 385 days | now − 20 days     |
| expired   | 3ème année | `CODE` (old, expired)              | now − 400 days | now − 35 days     |
| residanat | Résidanat  | `PAYMENT`                          | now − 30 days  | startsAt + 1 year |
| devices   | 1ère année | `ADMIN_GRANT` (`grantedById` = admin) | now − 5 days | startsAt + 1 year |

- Every subscription must pass `subscriptions_source_check`:
  - `CODE` has `approvalCodeId` and no `paymentId`.
  - `PAYMENT` has `paymentId` and no `approvalCodeId`.
  - `ADMIN_GRANT` has neither.
- Every subscription must pass `subscriptions_dates_check` (`expiresAt > startsAt`).
- `grantedById` is not enforced by the database, but the seed always sets it for `ADMIN_GRANT`.

### Approval codes

**Format:** `TQ-XXXX-XXXX`, using uppercase letters and digits without the ambiguous `0`, `O`, `1` and `I`. Codes come from the seeded random function, so they are stable between runs. `createdById` = admin.

- Every `CODE` subscription has its own **used** code (`usedAt` and `usedById` set). These are in batch `Seed – utilisés`.
- **Batch `Seed – Rentrée 2026 – 3A`:** 10 unused codes for 3ème année, `validUntil` = now + 90 days.
- **Batch `Seed – Rentrée 2026 – 5A`:** 10 unused codes for 5ème année, `validUntil` = now + 90 days.
- **Batch `Seed – Test expiré`:** 3 unused codes with `validUntil` = now − 1 day. Redeeming them must fail.
- **One code used by a deleted account:** `usedAt` set, `usedById = null`, no subscription. Redeeming it must still fail, which is why `usedAt` is the "used" flag and not `usedById`.
- The summary prints 2 valid unused codes (one 3A, one 5A) and 1 expired code, for testing by hand.

### Payments

| User      | Year       | Status    | Notes                                                                |
| --------- | ---------- | --------- | -------------------------------------------------------------------- |
| demo      | 5ème année | `PAID`    | Linked to demo's 5A subscription, `paidAt` = startsAt               |
| residanat | Résidanat  | `PAID`    | Linked to the Résidanat subscription                                 |
| free      | 3ème année | `PENDING` | Abandoned checkout, no subscription                                  |
| free      | 3ème année | `FAILED`  | Failed card payment, no subscription                                 |
| (none)    | 4ème année | `PAID`    | `userId = null`: a deleted account's payment, kept for accounting    |

Plus one `PAID` payment for each extra student whose subscription source is `PAYMENT`.

- `amountDzd` = the year's test price.
- `checkoutId` = `seed_chk_001`, `seed_chk_002`, …: unique and clearly fake.

### Devices

- `devices@`: 2 devices, `Samsung A54 – Chrome` (`ANDROID`) and `PC – Firefox` (`WEB`). `maxDevices = 2`, so a third login must be refused.
- `demo@`: 1 device, `PC – Chrome` (`WEB`).

---

## 4. Content

Seed **1ère, 3ème and 5ème année and Résidanat in full**, so both session modes can be tested in depth. 2ème, 4ème and 6ème année get modules and courses only, to test empty states.

### Modules & courses

| Year       | Module             | Courses                                                                 |
| ---------- | ------------------ | ----------------------------------------------------------------------- |
| 1ère année | Anatomie           | Ostéologie du membre supérieur, Myologie du membre inférieur, Le cœur   |
| 1ère année | Biochimie          | Glucides, Lipides, Enzymologie                                          |
| 1ère année | Cytologie          | La membrane plasmique, Le noyau, La mitose                              |
| 3ème année | Cardiologie        | Insuffisance cardiaque, HTA, Valvulopathies, Sémiologie cardiaque       |
| 3ème année | Pneumologie        | Asthme, BPCO, Pneumonies, Épanchement pleural                           |
| 3ème année | Gastro-entérologie | Ulcère gastroduodénal, Cirrhose, Hépatites virales                      |
| 5ème année | Pédiatrie          | Bronchiolite, Diarrhée aiguë du nourrisson, Déshydratation, Vaccination |
| 5ème année | Gynéco-obstétrique | Grossesse normale, Pré-éclampsie, Hémorragies du post-partum            |
| Résidanat  | Urgences médicales | Arrêt cardio-respiratoire, État de choc, Coma                           |
| 2A, 4A, 6A | 2 modules each     | 2 courses each, **no exams** (empty states)                             |

The module and course names, plus the 2A / 4A / 6A ones, live in `prisma/seed-data/structure.ts`. These names identify demo modules for cleanup.

### Exams

Each of the 9 full modules (1A, 3A, 5A, Résidanat) gets **4 exams**:

- 2 sources: Externat Alger plus a different second source for each module.
- 2 exam years between 2021 and 2025.
- Periods spread across `P1`–`P6`, with at least one `RATTRAPAGE` and one `SYNTHESE` in the whole seed.
- Each exam is unique on `[moduleId, sourceId, examYear, period]`.

**Free samples:** exactly one exam per fully seeded year (1A, 3A, 5A, Résidanat) has `isFreeSample = true`.

### Questions

**5–6 questions per exam**, about **200 in total**. Each question's course belongs to its exam's module. This rule is enforced by the service layer later, so the seed must respect it.

Overall mix:

- **~50% `QCM`:** 2–4 correct options out of 5.
- **~30% `QCS`:** exactly 1 correct option out of 5.
- **~10% `QROC`:** no options, `answerText` filled.
- **~10% inside clinical cases:**
  - At least one clinical case per fully seeded year: 1A Anatomie, 3A Cardiologie, 5A Pédiatrie, Résidanat Urgences.
  - Each case has a statement and 3 QCM/QCS questions, in order (`position` inside the case).

**Every option set must be valid:**

- Labels A–E, unique per question (`options_label_check` + the unique index).
- A QCS has exactly one correct option.
- A QCM has at least two correct options.

**Status, ownership and edge cases:**

- Most questions are `PUBLISHED`. `createdById` alternates between `subadmin@`, `subadmin2@` and `admin@`.
- **5 `DRAFT` questions** by `subadmin@`. They must be invisible to students and never appear in sessions.
- **2 soft-deleted questions** (`deletedAt` set). One of them is already inside a demo session (session 5), and that session must still work.
- **3 questions with `imageUrl`** (ECG or chest X-ray placeholder). One of them is in a clinical case, or the case itself has the image.
- **1 question with no explanation**, so the UI handles a missing explanation.

**Data files:**

- Question content goes in `prisma/seed-data/questions.ts`: typed arrays grouped by module, so the seed logic stays readable and questions are easy to edit.
- Define the types in the same folder (e.g. `SeedQuestion`, `SeedClinicalCase`).
- Use the generated Prisma enums (`QuestionType`, `ExamPeriod`) and no `any`.

---

## 5. Study sessions (for `demo@` unless stated)

`createSession` (`src/server/sessions.ts`) doesn't exist yet. Until it does, the seed has its own helper, `buildSessionQuestions(filters)`, that follows the session-creation rules of the overview exactly:

- Only `PUBLISHED` questions with `deletedAt = null`. The exception is the soft-deleted question that session 5 already contained: it was deleted **after** the session was created, so insert it first, then set its `deletedAt`.
- **Type filters:**
  - `QCM` / `QCS` / `QROC` match **standalone** questions only.
  - `CAS_CLINIQUE` matches questions that have a `clinicalCaseId`.
- When a question belongs to a clinical case, include the **whole case**, in order.
- `BY_EXAM` keeps the original exam order. `BY_QCM` follows `shuffle`.
- Store the filter rows (`SessionCourse`, `SessionSource`, `SessionExam`) and `typeFilters`, `examYearFrom` / `examYearTo`.

When `createSession` exists, the seed switches to it, so it also tests the real logic.

| # | Name                     | Mode      | Timing          | Filters                                                   | State                                                            |
| - | ------------------------ | --------- | --------------- | --------------------------------------------------------- | ---------------------------------------------------------------- |
| 1 | Cardio – révision P2     | `BY_QCM`  | `PRACTICE`      | 3A · Insuffisance cardiaque + HTA · 2021–2025 · QCM, QCS  | **In progress**: about half answered, `lastPosition` = last answered |
| 2 | Pneumo – tout            | `BY_QCM`  | `PRACTICE`      | 3A · all Pneumologie courses · Externat Alger only        | **Completed**, ~70% correct                                      |
| 3 | Pédiatrie Alger 2024     | `BY_EXAM` | `EXAM` (60 min) | 5A · 1 Pédiatrie exam                                     | **Completed**, score available, 2 questions flagged             |
| 4 | Cas cliniques cardio     | `BY_QCM`  | `PRACTICE`      | 3A · Cardiologie · type `CAS_CLINIQUE`                    | **Not started** (`startedAt` null)                               |
| 5 | Gynéco – P1 + rattrapage | `BY_EXAM` | `PRACTICE`      | 5A · 2 exams                                              | In progress, includes the **soft-deleted** question             |
| 6 | Révision générale 3A     | `BY_QCM`  | `PRACTICE`      | 3A · every course · no filters                            | **Completed** 3 weeks ago, weak on a few chosen courses         |

Session 6 exists so `demo@` has **≥ 10 answers** on several courses. With ~7 questions per course, one session isn't enough. Answers in sessions 1, 2 and 6 add up, just as `UserCourseStat` adds up every answer.

Plus:

- `expired@`: 2 sessions on 5ème année (one in progress, one completed). Both must appear **locked**.
- `expiring@`: 1 in-progress session on 3ème année. It is still unlocked.
- `residanat@`: 1 session on **1ère année** content, which proves Résidanat unlocks all years.
- `free@`: 1 session built only from the 3ème année free-sample exam.
- Each of the 30 extra students: 1–3 sessions in their subscribed year with seeded random answers, for realistic stats.

**Answers:**

- `selectedOptions`, `isCorrect`, `answeredAt` and `timeSpentSec` (20–120 s) must be **consistent**. `isCorrect` is computed from the real correct options with the app's grading rule, never set at random:
  - QCS: correct when the one selected option is correct.
  - QCM: correct only when the selected set **equals** the correct set (all-or-nothing).
- The seed decides whether an answer should be right (e.g. 70%), then **builds** `selectedOptions` to match.
- QROC: a short `answerText`, with `isCorrect` set as if self-assessed.
- Unanswered rows have `selectedOptions = []` and `isCorrect`, `answeredAt` and `timeSpentSec` all null.
- `StudySession` fields must match its `SessionQuestion` rows:
  - `questionsCount` = the number of rows.
  - `correctCount` = the number of rows with `isCorrect = true`.
  - `lastPosition` = the position of the last answered row.
  - `startedAt` = the first answer's date.
  - `completedAt` is set only when every row is answered.
- `answeredAt` values are increasing inside a session, and spread over the last 60 days across sessions, so the streak and "recent sessions" have realistic dates.

---

## 6. Stats, favorites, notes, reports, audit

- **`UserCourseStat`:**
  - Never invent numbers. After all sessions exist, **compute** the stats from the `SessionQuestion` rows: answered and correct counts per user and course, with `lastAnsweredAt` = the latest `answeredAt`.
  - `demo@` must have at least 3 weak courses (< 50%) with ≥ 10 answers, so the "Cours à retravailler" widget is populated.
- **Favorites:** `demo@` has 8 favorite questions across 3 modules.
- **Notes:** `demo@` has 3 short private notes, e.g. "Retenir : la triade de …". One note is on a question that is also a favorite.
- **Reports:**
  - 3 `OPEN`, with different reasons: one on a question owned by `subadmin@`, one on a question owned by `subadmin2@`.
  - 1 `FIXED`, handled by admin, with `handledAt` set.
  - 1 `REJECTED`, handled by `subadmin@` on their own question.
- **Audit logs:** about 15 entries.
  - Question `CREATE` / `UPDATE` / `PUBLISH` / `DELETE` by the sub admins and the admin, with realistic `before` / `after` JSON (only the changed fields for `UPDATE`).
  - The admin promoting `subadmin2@` to `SUB_ADMIN` (`entityType: "user"`, role before and after).
  - The admin generating the `Seed – Rentrée 2026 – 3A` batch (`entityType: "approval_code_batch"`).

---

## 7. Checks (no test framework yet)

The project has no Vitest yet, so the checks go in a script like `script/test-db.ts`: **`script/check-seed.ts`** (`npm run seed:check`). It exits with code 1 on any failure, and checks:

- Every option set is valid: QCS has exactly 1 correct option, QCM has ≥ 2, QROC has 0 options and an `answerText`.
- Every subscription respects the source rule, including `grantedById` on `ADMIN_GRANT`.
- `isCorrect` matches the correct options for every answered `SessionQuestion`.
- Every `StudySession`'s counters match its `SessionQuestion` rows.
- `UserCourseStat` totals equal the counts computed from `SessionQuestion`.
- No session contains a `DRAFT` question.
- Every question's course is in the same module as its exam.
- `demo@` has ≥ 3 weak courses with ≥ 10 answers.
- Running `seed-demo.ts` with `NODE_ENV=production`, or with `ALLOWED_SEED_HOSTS` empty, exits with code 1 and writes nothing.

`script/test-db.ts` must still pass after the demo seed.

---

## 8. Package setup

- **Dependencies:**
  - `bcryptjs` as a regular dependency, since Auth.js will use it at runtime. It ships its own types, so no `@types/bcryptjs`.
  - `@faker-js/faker` and `date-fns` as dev dependencies.
  - `tsx` is already installed.
- **Scripts in `package.json`:**

  ```json
  {
    "scripts": {
      "seed:demo": "tsx prisma/seed-demo.ts",
      "seed:check": "tsx script/check-seed.ts",
      "db:reset:demo": "prisma migrate reset --force && npm run seed:demo"
    }
  }
  ```

  `migrate reset` doesn't seed in Prisma 7. `seed:demo` runs the reference seed itself, so `db:reset:demo` needs nothing else.
- `prisma.config.ts` keeps `migrations.seed: "tsx prisma/seed.ts"` (reference data only).
- Add to `.env.example`:

  ```bash
  # Comma-separated Neon hosts where `npm run seed:demo` may write (dev branches only).
  # Empty = the demo seed refuses to run.
  ALLOWED_SEED_HOSTS=
  ```

- **Files:**

  ```
  prisma/
  ├── seed.ts                  # reference data (exports seedReference)
  ├── seed-demo.ts             # guard → cleanup → reference → demo blocks → stats → summary
  └── seed-data/
      ├── structure.ts         # modules, courses, exams per year
      ├── questions.ts         # questions and clinical cases per module
      ├── names.ts             # Algerian first and last names
      └── types.ts             # SeedQuestion, SeedClinicalCase, …
  public/seed/                 # image placeholders
  script/check-seed.ts         # seed checks
  ```

  If `seed-demo.ts` grows past ~300 lines, split its blocks into `prisma/seed-demo/` (`users.ts`, `access.ts`, `content.ts`, `sessions.ts`, `extras.ts`), keeping functions under 50 lines.

## Done when

- `npm run db:reset:demo` runs without errors on the dev branch.
- Running `npm run seed:demo` again gives the same data with no duplicates, and leaves non-demo rows untouched.
- The final summary prints table counts, every demo login, and the test codes.
- `npm run seed:check` and `npx tsx script/test-db.ts` pass.
- `npm run build` and `npm run lint` pass.

## References

- @prisma/schema.prisma and `prisma/migrations/` (constraints)
- @context/medecine-overview.md (business rules: access, codes, sessions, grading)
- @prisma/seed.ts, @script/test-db.ts
- `src/server/sessions.ts` (once it exists)
