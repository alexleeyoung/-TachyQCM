-- Comments part 1: comments under a question and their "Utile" votes.

CREATE TABLE "question_comments" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "up_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "question_comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "comment_votes" (
    "user_id" TEXT NOT NULL,
    "comment_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_votes_pkey" PRIMARY KEY ("user_id","comment_id")
);

-- Body length (also checked by the app) and a counter that never goes negative
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_body_check" CHECK (char_length(body) BETWEEN 3 AND 1000);
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_up_count_check" CHECK (up_count >= 0);

CREATE INDEX "question_comments_question_id_up_count_created_at_idx" ON "question_comments"("question_id", "up_count" DESC, "created_at" DESC);

CREATE INDEX "question_comments_question_id_created_at_idx" ON "question_comments"("question_id", "created_at" DESC);

CREATE INDEX "question_comments_user_id_created_at_idx" ON "question_comments"("user_id", "created_at");

CREATE INDEX "comment_votes_comment_id_idx" ON "comment_votes"("comment_id");

ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "comment_votes" ADD CONSTRAINT "comment_votes_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "question_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
