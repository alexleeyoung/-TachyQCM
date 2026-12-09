-- Sub admin workspace part 1: author of a clinical case (sub admins edit their own only).

ALTER TABLE "clinical_cases" ADD COLUMN "created_by_id" TEXT;

CREATE INDEX "clinical_cases_created_by_id_idx" ON "clinical_cases"("created_by_id");

ALTER TABLE "clinical_cases" ADD CONSTRAINT "clinical_cases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing cases: the actor of their first CREATE audit row (the editor and imports write
-- one), when that account still exists. Cases without one stay NULL = admins only.
UPDATE "clinical_cases" cc SET "created_by_id" = first_create."actor_id"
FROM (
  SELECT DISTINCT ON (a."entity_id") a."entity_id", a."actor_id"
  FROM "audit_logs" a
  WHERE a."entity_type" = 'clinical_case' AND a."action" = 'CREATE' AND a."actor_id" IS NOT NULL
  ORDER BY a."entity_id", a."created_at", a."id"
) AS first_create
JOIN "users" u ON u."id" = first_create."actor_id"
WHERE cc."id" = first_create."entity_id" AND cc."created_by_id" IS NULL;
