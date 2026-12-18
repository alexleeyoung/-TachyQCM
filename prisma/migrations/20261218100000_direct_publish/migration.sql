-- Direct publish, step 1: a saved question is published, sub admins create exams.
-- The old columns (status, review_note, ready_for_review_at, ...) and content_requests stay
-- until step 2: this migration runs while the previous code is still serving the site.

-- D1: drafts an admin sent back go to the trash, every other draft is published
UPDATE "questions" SET "deleted_at" = now() AT TIME ZONE 'UTC'
WHERE "status" = 'DRAFT' AND "review_note" IS NOT NULL AND "deleted_at" IS NULL;

UPDATE "questions" SET "status" = 'PUBLISHED' WHERE "status" = 'DRAFT';

UPDATE "exams" e SET "published_at" = now() AT TIME ZONE 'UTC'
WHERE e."published_at" IS NULL
  AND EXISTS (SELECT 1 FROM "questions" q WHERE q."exam_id" = e."id" AND q."deleted_at" IS NULL);

ALTER TABLE "questions" ALTER COLUMN "status" SET DEFAULT 'PUBLISHED';

-- D3: who created the exam (sub admins edit and delete their own only)
ALTER TABLE "exams" ADD COLUMN "created_by_id" TEXT;

CREATE INDEX "exams_created_by_id_idx" ON "exams"("created_by_id");

ALTER TABLE "exams" ADD CONSTRAINT "exams_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing exams: the actor of their first CREATE audit row, when that account still exists.
-- Exams without one stay NULL = admins only.
UPDATE "exams" e SET "created_by_id" = first_create."actor_id"
FROM (
  SELECT DISTINCT ON (a."entity_id") a."entity_id", a."actor_id"
  FROM "audit_logs" a
  WHERE a."entity_type" = 'exam' AND a."action" = 'CREATE' AND a."actor_id" IS NOT NULL
  ORDER BY a."entity_id", a."created_at", a."id"
) AS first_create
JOIN "users" u ON u."id" = first_create."actor_id"
WHERE e."id" = first_create."entity_id" AND e."created_by_id" IS NULL;
