-- Comments part 3: replies (one level), pinned comment, and the date of the latest correction change.

ALTER TABLE "question_comments" ADD COLUMN "parent_id" TEXT,
ADD COLUMN "reply_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pinned_at" TIMESTAMP(3),
ADD COLUMN "pinned_by_id" TEXT;

ALTER TABLE "questions" ADD COLUMN "correction_changed_at" TIMESTAMP(3);

-- Counters never go negative; only a top-level comment is pinned; a comment is never its own parent
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_reply_count_check" CHECK (reply_count >= 0);
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_pinned_check" CHECK (pinned_at IS NULL OR parent_id IS NULL);
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_parent_check" CHECK (parent_id IS NULL OR parent_id <> id);

-- One pinned comment per question
CREATE UNIQUE INDEX "question_comments_one_pinned" ON "question_comments"("question_id") WHERE pinned_at IS NOT NULL;

CREATE INDEX "question_comments_parent_id_created_at_idx" ON "question_comments"("parent_id", "created_at");

CREATE INDEX "question_comments_pinned_by_id_idx" ON "question_comments"("pinned_by_id");

ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_pinned_by_id_fkey" FOREIGN KEY ("pinned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "question_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
