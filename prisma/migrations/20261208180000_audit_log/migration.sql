-- Admin part 13 (audit log).

-- 1. The unfiltered log reads the newest rows first with a keyset cursor (created_at, id).
CREATE INDEX "audit_logs_created_at_id_idx" ON "audit_logs"("created_at", "id");

-- 2. Best-effort faculty of the rows written before admin part 5 (or by services that did not
--    pass it yet), so the log's faculty filter finds them. Only rows still without a faculty;
--    the live entity first, else the ids kept in before / after (deleted entities). Rows of
--    global entities (levels, users) and rows nothing leads to stay NULL.

-- A faculty row is its own faculty (deleted ones too: no foreign key)
UPDATE "audit_logs" SET "faculty_id" = "entity_id"
WHERE "faculty_id" IS NULL AND "entity_type" = 'faculty';

-- Faculty years: the live row, else facultyId kept in the snapshot (create / delete)
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "faculty_years" fy WHERE fy."id" = a."entity_id"),
  a."after" ->> 'facultyId',
  a."before" ->> 'facultyId')
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'faculty_year';

-- Modules: the live module, else its faculty year from the snapshot
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "modules" m JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE m."id" = a."entity_id"),
  (SELECT fy."faculty_id" FROM "faculty_years" fy WHERE fy."id" = COALESCE(a."after" ->> 'facultyYearId', a."before" ->> 'facultyYearId')))
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'module';

-- Courses: the live course, else its module from the snapshot
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "courses" c JOIN "modules" m ON m."id" = c."module_id" JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE c."id" = a."entity_id"),
  (SELECT fy."faculty_id" FROM "modules" m JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE m."id" = COALESCE(a."after" ->> 'moduleId', a."before" ->> 'moduleId')))
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'course';

-- Exams: the live exam, else its module from the snapshot
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "exams" e JOIN "modules" m ON m."id" = e."module_id" JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE e."id" = a."entity_id"),
  (SELECT fy."faculty_id" FROM "modules" m JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE m."id" = COALESCE(a."after" ->> 'moduleId', a."before" ->> 'moduleId')))
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'exam';

-- Questions and their reports (never hard-deleted)
UPDATE "audit_logs" a SET "faculty_id" = (
  SELECT fy."faculty_id" FROM "questions" q JOIN "exams" e ON e."id" = q."exam_id" JOIN "modules" m ON m."id" = e."module_id"
  JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE q."id" = a."entity_id")
WHERE a."faculty_id" IS NULL AND a."entity_type" IN ('question', 'question_report');

-- Clinical cases: the live case, else its exam from the snapshot
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "clinical_cases" cc JOIN "exams" e ON e."id" = cc."exam_id" JOIN "modules" m ON m."id" = e."module_id"
   JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE cc."id" = a."entity_id"),
  (SELECT fy."faculty_id" FROM "exams" e JOIN "modules" m ON m."id" = e."module_id" JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id"
   WHERE e."id" = COALESCE(a."after" ->> 'examId', a."before" ->> 'examId')))
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'clinical_case';

-- Imports
UPDATE "audit_logs" a SET "faculty_id" = (
  SELECT fy."faculty_id" FROM "imports" i JOIN "exams" e ON e."id" = i."exam_id" JOIN "modules" m ON m."id" = e."module_id"
  JOIN "faculty_years" fy ON fy."id" = m."faculty_year_id" WHERE i."id" = a."entity_id")
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'import';

-- Payment receipts (kept when the account is deleted)
UPDATE "audit_logs" a SET "faculty_id" = (
  SELECT fy."faculty_id" FROM "payment_proofs" p JOIN "faculty_years" fy ON fy."id" = p."faculty_year_id" WHERE p."id" = a."entity_id")
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'payment_proof';

-- Subscriptions: the live row, else facultyYearId from the snapshot (deleted with their account)
UPDATE "audit_logs" a SET "faculty_id" = COALESCE(
  (SELECT fy."faculty_id" FROM "subscriptions" s JOIN "faculty_years" fy ON fy."id" = s."faculty_year_id" WHERE s."id" = a."entity_id"),
  (SELECT fy."faculty_id" FROM "faculty_years" fy WHERE fy."id" = COALESCE(a."after" ->> 'facultyYearId', a."before" ->> 'facultyYearId')))
WHERE a."faculty_id" IS NULL AND a."entity_type" = 'subscription';
