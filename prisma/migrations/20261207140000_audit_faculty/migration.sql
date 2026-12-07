-- Admin part 5 (Q10): audit rows carry the faculty the action worked in.
-- Nullable (older rows and global actions have none), no foreign key (rows outlive a deleted faculty).
ALTER TABLE "audit_logs" ADD COLUMN "faculty_id" TEXT;

CREATE INDEX "audit_logs_faculty_id_created_at_idx" ON "audit_logs"("faculty_id", "created_at");
