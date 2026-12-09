-- Sub admin workspace part 5 (T3): a sub admin asks an admin for a missing exam or course.

CREATE TYPE "ContentRequestKind" AS ENUM ('EXAM', 'COURSE');

CREATE TYPE "ContentRequestStatus" AS ENUM ('OPEN', 'DONE', 'REJECTED');

CREATE TABLE "content_requests" (
    "id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "kind" "ContentRequestKind" NOT NULL,
    "module_id" TEXT NOT NULL,
    "exam_kind" "SourceKind",
    "exam_year" INTEGER,
    "period" "ExamPeriod",
    "course_name" TEXT,
    "note" TEXT,
    "requested_by_id" TEXT,
    "status" "ContentRequestStatus" NOT NULL DEFAULT 'OPEN',
    "handled_by_id" TEXT,
    "handled_at" TIMESTAMP(3),
    "response_note" TEXT,
    "result_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_requests_pkey" PRIMARY KEY ("id")
);

-- An exam request names the exam, a course request names the course (and nothing else);
-- compared as text because the enum is created in the same migration
ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_kind_check" CHECK (
  (kind::text = 'EXAM'   AND exam_kind IS NOT NULL AND exam_year IS NOT NULL AND period IS NOT NULL AND course_name IS NULL) OR
  (kind::text = 'COURSE' AND course_name IS NOT NULL AND exam_kind IS NULL AND exam_year IS NULL AND period IS NULL)
);

-- Handled = handled_at set
ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_handled_check" CHECK (
  (status::text = 'OPEN') = (handled_at IS NULL)
);

CREATE INDEX "content_requests_faculty_id_status_created_at_idx" ON "content_requests"("faculty_id", "status", "created_at");

CREATE INDEX "content_requests_requested_by_id_status_idx" ON "content_requests"("requested_by_id", "status");

CREATE INDEX "content_requests_module_id_idx" ON "content_requests"("module_id");

CREATE INDEX "content_requests_handled_by_id_idx" ON "content_requests"("handled_by_id");

ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "content_requests" ADD CONSTRAINT "content_requests_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
