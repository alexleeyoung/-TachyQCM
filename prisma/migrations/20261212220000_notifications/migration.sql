-- Comments part 4: in-app notifications and the kinds a user turned off.

CREATE TYPE "NotificationKind" AS ENUM ('COMMENT_UPVOTE', 'COMMENT_REPLY', 'TEAM_REPLY', 'THREAD_REPLY', 'COMMENT_PINNED', 'COMMENT_REMOVED');

ALTER TABLE "users" ADD COLUMN "notifications_off" "NotificationKind"[] DEFAULT ARRAY[]::"NotificationKind"[];

CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "actor_count" INTEGER NOT NULL DEFAULT 1,
    "kind" "NotificationKind" NOT NULL,
    "comment_id" TEXT NOT NULL,
    "reply_id" TEXT,
    "question_id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_count_check" CHECK (actor_count >= 1);

-- While unread, one row per recipient, kind and comment: new actions update it (INSERT … ON CONFLICT)
CREATE UNIQUE INDEX "notifications_one_unread" ON "notifications"("user_id", "kind", "comment_id") WHERE read_at IS NULL;

CREATE INDEX "notifications_user_id_read_at_updated_at_idx" ON "notifications"("user_id", "read_at", "updated_at");
CREATE INDEX "notifications_comment_id_idx" ON "notifications"("comment_id");
CREATE INDEX "notifications_reply_id_idx" ON "notifications"("reply_id");
CREATE INDEX "notifications_actor_id_idx" ON "notifications"("actor_id");
CREATE INDEX "notifications_faculty_id_idx" ON "notifications"("faculty_id");

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "question_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_reply_id_fkey" FOREIGN KEY ("reply_id") REFERENCES "question_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
