-- Admin part 8: bulk import (decision I3). One row per imported file, for the history and
-- "Annuler l'import" (24 h). The faculty follows from the exam.
CREATE TABLE "imports" (
    "id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "questions_count" INTEGER NOT NULL,
    "cases_count" INTEGER NOT NULL,
    "skipped_count" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "question_ids" TEXT[],
    "case_ids" TEXT[],
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMP(3),
    "undone_by_id" TEXT,

    CONSTRAINT "imports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "imports_exam_id_idx" ON "imports"("exam_id");

CREATE INDEX "imports_created_at_idx" ON "imports"("created_at");

CREATE INDEX "imports_created_by_id_idx" ON "imports"("created_by_id");

CREATE INDEX "imports_undone_by_id_idx" ON "imports"("undone_by_id");

ALTER TABLE "imports" ADD CONSTRAINT "imports_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "imports" ADD CONSTRAINT "imports_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "imports" ADD CONSTRAINT "imports_undone_by_id_fkey" FOREIGN KEY ("undone_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
