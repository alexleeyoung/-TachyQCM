-- Admin part 7: question review (decision R1). A draft sent back to its author keeps the
-- admin's comment in review_note; reviewed_by_id / reviewed_at record the last review.
ALTER TABLE "questions" ADD COLUMN "review_note" TEXT,
ADD COLUMN "reviewed_by_id" TEXT,
ADD COLUMN "reviewed_at" TIMESTAMP(3);

CREATE INDEX "questions_reviewed_by_id_reviewed_at_idx" ON "questions"("reviewed_by_id", "reviewed_at");

ALTER TABLE "questions" ADD CONSTRAINT "questions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Accent-insensitive search of the question bank (statement and options)
CREATE EXTENSION IF NOT EXISTS unaccent;
