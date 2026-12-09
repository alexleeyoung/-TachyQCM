-- Sub admin workspace part 2 (S3): a sub admin's draft reaches the admin review queue only
-- once its author sends it ("Prête à relire").

ALTER TABLE "questions" ADD COLUMN "ready_for_review_at" TIMESTAMP(3);

-- Drafts already waiting in the queue stay there: before this migration every draft
-- nobody sent back was in the queue.
UPDATE "questions" SET "ready_for_review_at" = "updated_at"
WHERE "status" = 'DRAFT' AND "review_note" IS NULL AND "deleted_at" IS NULL;
