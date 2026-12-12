-- Comments part 2: alerts on comments ("Signaler"), moderation and bans from commenting.

CREATE TYPE "CommentReportReason" AS ENUM ('INSULT', 'SPAM', 'WRONG_INFO', 'SPOILER', 'OTHER');

CREATE TYPE "CommentReportStatus" AS ENUM ('OPEN', 'ACCEPTED', 'REJECTED');

ALTER TABLE "users" ADD COLUMN "comment_banned_until" TIMESTAMP(3);

ALTER TABLE "question_comments" ADD COLUMN "hidden_at" TIMESTAMP(3),
ADD COLUMN "hidden_by_id" TEXT,
ADD COLUMN "hidden_reason" TEXT,
ADD COLUMN "report_count" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "comment_reports" (
    "id" TEXT NOT NULL,
    "comment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason" "CommentReportReason" NOT NULL,
    "message" TEXT,
    "status" "CommentReportStatus" NOT NULL DEFAULT 'OPEN',
    "handled_by_id" TEXT,
    "handled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_reports_pkey" PRIMARY KEY ("id")
);

-- Open alerts never go negative; a comment hidden by a staff member is always hidden
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_report_count_check" CHECK (report_count >= 0);
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_hidden_check" CHECK (hidden_by_id IS NULL OR hidden_at IS NOT NULL);
-- A handled alert says when; an open one doesn't
ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_handled_check" CHECK ((status = 'OPEN') = (handled_at IS NULL));
ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_message_check" CHECK (message IS NULL OR char_length(message) <= 500);

CREATE INDEX "question_comments_hidden_by_id_idx" ON "question_comments"("hidden_by_id");

CREATE UNIQUE INDEX "comment_reports_comment_id_user_id_key" ON "comment_reports"("comment_id", "user_id");

CREATE INDEX "comment_reports_comment_id_status_idx" ON "comment_reports"("comment_id", "status");

CREATE INDEX "comment_reports_user_id_created_at_idx" ON "comment_reports"("user_id", "created_at");

CREATE INDEX "comment_reports_handled_by_id_idx" ON "comment_reports"("handled_by_id");

ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_hidden_by_id_fkey" FOREIGN KEY ("hidden_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "question_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_reports" ADD CONSTRAINT "comment_reports_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
