-- Faculty spaces, part 1 (spec: context/features/faculty-space-1-spec.md)
-- Adds faculties and faculty years, attaches every existing row to the default
-- faculty "Alger", replaces exam sources (cities) by an exam kind (Externat /
-- Résidanat). One migration: production never sees a half-migrated state.

-- ------------------------------------------------------------------
-- 1. Safety check: once sources become kinds, two exams of the same module,
--    kind, year and period would collide (e.g. "Externat Alger 2024 P1" and
--    "Externat Oran 2024 P1"). Stop and list them. INTERNAT counts as EXTERNAT.
-- ------------------------------------------------------------------
DO $$
DECLARE
  collisions TEXT;
BEGIN
  SELECT string_agg(format('module %s, %s %s %s: exams %s', module_id, kind, exam_year, period, ids), E'\n')
  INTO collisions
  FROM (
    SELECT e.module_id,
           CASE WHEN s.kind::text = 'RESIDANAT' THEN 'RESIDANAT' ELSE 'EXTERNAT' END AS kind,
           e.exam_year,
           e.period,
           string_agg(e.id, ', ') AS ids
    FROM "exams" e
    JOIN "sources" s ON s.id = e.source_id
    GROUP BY 1, 2, 3, 4
    HAVING COUNT(*) > 1
  ) c;
  IF collisions IS NOT NULL THEN
    RAISE EXCEPTION 'faculty_spaces: exams would collide once sources become kinds:%', E'\n' || collisions;
  END IF;
END $$;

-- ------------------------------------------------------------------
-- 2. New tables
-- ------------------------------------------------------------------
CREATE TABLE "faculties" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "emblem_key" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faculties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "faculty_visits" (
    "user_id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faculty_visits_pkey" PRIMARY KEY ("user_id","faculty_id")
);

CREATE TABLE "faculty_interests" (
    "id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notified_at" TIMESTAMP(3),

    CONSTRAINT "faculty_interests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "faculty_years" (
    "id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "study_year_id" TEXT NOT NULL,
    "price_dzd" INTEGER NOT NULL,
    "promo_price_dzd" INTEGER,
    "promo_ends_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faculty_years_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_faculties" (
    "user_id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_faculties_pkey" PRIMARY KEY ("user_id","faculty_id")
);

CREATE UNIQUE INDEX "faculties_slug_key" ON "faculties"("slug");
CREATE UNIQUE INDEX "faculties_name_key" ON "faculties"("name");
CREATE UNIQUE INDEX "faculties_code_key" ON "faculties"("code");
CREATE INDEX "faculty_visits_faculty_id_idx" ON "faculty_visits"("faculty_id");
CREATE INDEX "faculty_interests_faculty_id_notified_at_idx" ON "faculty_interests"("faculty_id", "notified_at");
CREATE INDEX "faculty_interests_user_id_idx" ON "faculty_interests"("user_id");
CREATE UNIQUE INDEX "faculty_interests_faculty_id_email_key" ON "faculty_interests"("faculty_id", "email");
CREATE INDEX "faculty_years_study_year_id_idx" ON "faculty_years"("study_year_id");
CREATE UNIQUE INDEX "faculty_years_faculty_id_study_year_id_key" ON "faculty_years"("faculty_id", "study_year_id");
CREATE INDEX "staff_faculties_faculty_id_idx" ON "staff_faculties"("faculty_id");

ALTER TABLE "faculty_visits" ADD CONSTRAINT "faculty_visits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "faculty_visits" ADD CONSTRAINT "faculty_visits_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "faculty_interests" ADD CONSTRAINT "faculty_interests_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "faculty_interests" ADD CONSTRAINT "faculty_interests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "faculty_years" ADD CONSTRAINT "faculty_years_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "faculty_years" ADD CONSTRAINT "faculty_years_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "staff_faculties" ADD CONSTRAINT "staff_faculties_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_faculties" ADD CONSTRAINT "staff_faculties_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Last faculty opened (D4)
ALTER TABLE "users" ADD COLUMN "last_faculty_id" TEXT;
CREATE INDEX "users_last_faculty_id_idx" ON "users"("last_faculty_id");
ALTER TABLE "users" ADD CONSTRAINT "users_last_faculty_id_fkey" FOREIGN KEY ("last_faculty_id") REFERENCES "faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ------------------------------------------------------------------
-- 3. Default faculty Alger (D2) and one faculty year per study year,
--    copying the price and the active flag.
-- ------------------------------------------------------------------
INSERT INTO "faculties" ("id", "slug", "name", "full_name", "code", "color", "sort_order", "is_active")
VALUES (gen_random_uuid()::text, 'alger', 'Alger', 'Faculté de médecine d''Alger', 'ALG', 'red', 0, true);

INSERT INTO "faculty_years" ("id", "faculty_id", "study_year_id", "price_dzd", "is_active")
SELECT gen_random_uuid()::text, f.id, sy.id, sy.price_dzd, sy.is_active
FROM "study_years" sy
CROSS JOIN "faculties" f
WHERE f.slug = 'alger';

-- Existing sub admins keep working on what they had: assign them to Alger (F4)
INSERT INTO "staff_faculties" ("user_id", "faculty_id")
SELECT u.id, f.id
FROM "users" u
CROSS JOIN "faculties" f
WHERE u.role = 'SUB_ADMIN' AND f.slug = 'alger';

-- ------------------------------------------------------------------
-- 4. study_year_id → faculty_year_id (through Alger's faculty years)
-- ------------------------------------------------------------------

-- modules
ALTER TABLE "modules" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "modules" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "modules" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "modules" DROP CONSTRAINT "modules_study_year_id_fkey";
DROP INDEX "modules_study_year_id_name_key";
ALTER TABLE "modules" DROP COLUMN "study_year_id";
CREATE UNIQUE INDEX "modules_faculty_year_id_name_key" ON "modules"("faculty_year_id", "name");
ALTER TABLE "modules" ADD CONSTRAINT "modules_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- subscriptions
ALTER TABLE "subscriptions" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "subscriptions" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "subscriptions" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_study_year_id_fkey";
DROP INDEX "subscriptions_user_id_study_year_id_expires_at_idx";
DROP INDEX "subscriptions_study_year_id_idx";
ALTER TABLE "subscriptions" DROP COLUMN "study_year_id";
CREATE INDEX "subscriptions_user_id_faculty_year_id_expires_at_idx" ON "subscriptions"("user_id", "faculty_year_id", "expires_at");
CREATE INDEX "subscriptions_faculty_year_id_idx" ON "subscriptions"("faculty_year_id");
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- approval_codes
ALTER TABLE "approval_codes" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "approval_codes" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "approval_codes" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "approval_codes" DROP CONSTRAINT "approval_codes_study_year_id_fkey";
DROP INDEX "approval_codes_study_year_id_idx";
ALTER TABLE "approval_codes" DROP COLUMN "study_year_id";
CREATE INDEX "approval_codes_faculty_year_id_idx" ON "approval_codes"("faculty_year_id");
ALTER TABLE "approval_codes" ADD CONSTRAINT "approval_codes_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- payments
ALTER TABLE "payments" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "payments" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "payments" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "payments" DROP CONSTRAINT "payments_study_year_id_fkey";
DROP INDEX "payments_study_year_id_idx";
ALTER TABLE "payments" DROP COLUMN "study_year_id";
CREATE INDEX "payments_faculty_year_id_idx" ON "payments"("faculty_year_id");
ALTER TABLE "payments" ADD CONSTRAINT "payments_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- payment_proofs (dropping study_year_id also drops payment_proofs_one_pending; recreated in step 8)
ALTER TABLE "payment_proofs" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "payment_proofs" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "payment_proofs" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "payment_proofs" DROP CONSTRAINT "payment_proofs_study_year_id_fkey";
DROP INDEX "payment_proofs_one_pending";
DROP INDEX "payment_proofs_user_id_study_year_id_status_idx";
DROP INDEX "payment_proofs_study_year_id_idx";
ALTER TABLE "payment_proofs" DROP COLUMN "study_year_id";
CREATE INDEX "payment_proofs_user_id_faculty_year_id_status_idx" ON "payment_proofs"("user_id", "faculty_year_id", "status");
CREATE INDEX "payment_proofs_faculty_year_id_idx" ON "payment_proofs"("faculty_year_id");
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- study_sessions
ALTER TABLE "study_sessions" ADD COLUMN "faculty_year_id" TEXT;
UPDATE "study_sessions" t SET "faculty_year_id" = fy.id
FROM "faculty_years" fy JOIN "faculties" f ON f.id = fy.faculty_id AND f.slug = 'alger'
WHERE fy.study_year_id = t.study_year_id;
ALTER TABLE "study_sessions" ALTER COLUMN "faculty_year_id" SET NOT NULL;
ALTER TABLE "study_sessions" DROP CONSTRAINT "study_sessions_study_year_id_fkey";
DROP INDEX "study_sessions_study_year_id_idx";
ALTER TABLE "study_sessions" DROP COLUMN "study_year_id";
CREATE INDEX "study_sessions_faculty_year_id_idx" ON "study_sessions"("faculty_year_id");
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_faculty_year_id_fkey" FOREIGN KEY ("faculty_year_id") REFERENCES "faculty_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ------------------------------------------------------------------
-- 5–7. Sources → kinds (D1: INTERNAT becomes EXTERNAT), with the new enum
-- ------------------------------------------------------------------
CREATE TYPE "SourceKind_new" AS ENUM ('EXTERNAT', 'RESIDANAT');

-- exams.kind from the exam's source
ALTER TABLE "exams" ADD COLUMN "kind" "SourceKind_new";
UPDATE "exams" e
SET "kind" = (CASE WHEN s.kind::text = 'RESIDANAT' THEN 'RESIDANAT' ELSE 'EXTERNAT' END)::"SourceKind_new"
FROM "sources" s
WHERE s.id = e.source_id;
ALTER TABLE "exams" ALTER COLUMN "kind" SET NOT NULL;
ALTER TABLE "exams" ALTER COLUMN "kind" SET DEFAULT 'EXTERNAT';
ALTER TABLE "exams" DROP CONSTRAINT "exams_source_id_fkey";
DROP INDEX "exams_module_id_source_id_exam_year_period_key";
DROP INDEX "exams_source_id_idx";
ALTER TABLE "exams" DROP COLUMN "source_id";
CREATE UNIQUE INDEX "exams_module_id_kind_exam_year_period_key" ON "exams"("module_id", "kind", "exam_year", "period");

-- exams.published_at: when the first questions were published (created_at for exams that have any)
ALTER TABLE "exams" ADD COLUMN "published_at" TIMESTAMP(3);
UPDATE "exams" e SET "published_at" = e.created_at
WHERE EXISTS (SELECT 1 FROM "questions" q WHERE q.exam_id = e.id AND q.status = 'PUBLISHED');

-- study_sessions.kind_filters from their session_sources (distinct kinds)
ALTER TABLE "study_sessions" ADD COLUMN "kind_filters" "SourceKind_new"[];
UPDATE "study_sessions" ss
SET "kind_filters" = k.kinds
FROM (
  SELECT x.session_id, array_agg(DISTINCT x.kind)::"SourceKind_new"[] AS kinds
  FROM (
    SELECT sx.session_id,
           (CASE WHEN s.kind::text = 'RESIDANAT' THEN 'RESIDANAT' ELSE 'EXTERNAT' END) AS kind
    FROM "session_sources" sx
    JOIN "sources" s ON s.id = sx.source_id
  ) x
  GROUP BY x.session_id
) k
WHERE k.session_id = ss.id;
UPDATE "study_sessions" SET "kind_filters" = ARRAY[]::"SourceKind_new"[] WHERE "kind_filters" IS NULL;

DROP TABLE "session_sources";
DROP TABLE "sources";

DROP TYPE "SourceKind";
ALTER TYPE "SourceKind_new" RENAME TO "SourceKind";

-- ------------------------------------------------------------------
-- 8. Prices and visibility now live on faculty_years; one pending receipt
--    per user and faculty year.
-- ------------------------------------------------------------------
ALTER TABLE "study_years" DROP COLUMN "price_dzd";
ALTER TABLE "study_years" DROP COLUMN "is_active";

CREATE UNIQUE INDEX "payment_proofs_one_pending" ON "payment_proofs" ("user_id", "faculty_year_id") WHERE "status" = 'PENDING';

-- ------------------------------------------------------------------
-- 9. Hand-written checks
-- ------------------------------------------------------------------
ALTER TABLE "faculties" ADD CONSTRAINT "faculties_code_check" CHECK ("code" ~ '^[A-Z]{3}$');

ALTER TABLE "faculty_years" ADD CONSTRAINT "faculty_years_promo_check" CHECK (
  ("promo_price_dzd" IS NULL AND "promo_ends_at" IS NULL) OR
  ("promo_price_dzd" IS NOT NULL AND "promo_ends_at" IS NOT NULL AND "promo_price_dzd" < "price_dzd")
);
