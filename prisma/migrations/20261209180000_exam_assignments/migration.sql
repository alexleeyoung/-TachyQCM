-- Sub admin workspace part 5 (T1): an admin assigns exams to a sub admin.
-- One owner per exam at a time (the exam id is the key); "Terminé" sets done_at.

CREATE TABLE "exam_assignments" (
    "exam_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMP(3),

    CONSTRAINT "exam_assignments_pkey" PRIMARY KEY ("exam_id")
);

CREATE INDEX "exam_assignments_user_id_done_at_idx" ON "exam_assignments"("user_id", "done_at");

CREATE INDEX "exam_assignments_assigned_by_id_idx" ON "exam_assignments"("assigned_by_id");

ALTER TABLE "exam_assignments" ADD CONSTRAINT "exam_assignments_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exam_assignments" ADD CONSTRAINT "exam_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exam_assignments" ADD CONSTRAINT "exam_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
