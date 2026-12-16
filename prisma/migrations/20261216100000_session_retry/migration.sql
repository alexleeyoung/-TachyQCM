-- Anciennes sessions part 2: a "Nouvelle tentative" points to the session it restarts.
-- SET NULL: deleting the old attempt keeps the new one working.
ALTER TABLE "study_sessions" ADD COLUMN "retry_of_id" TEXT;

CREATE INDEX "study_sessions_retry_of_id_idx" ON "study_sessions"("retry_of_id");

ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_retry_of_id_fkey"
  FOREIGN KEY ("retry_of_id") REFERENCES "study_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
