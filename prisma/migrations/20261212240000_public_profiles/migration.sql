-- Comments part 6: public profiles (display name, picture, bio, handle) and profile reports.

ALTER TABLE "users" ADD COLUMN "handle" TEXT,
ADD COLUMN "display_name" TEXT,
ADD COLUMN "display_name_changed_at" TIMESTAMP(3),
ADD COLUMN "bio" TEXT,
ADD COLUMN "avatar_key" TEXT,
ADD COLUMN "show_google_photo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "show_full_name" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX "users_handle_key" ON "users"("handle");

ALTER TABLE "users" ADD CONSTRAINT "users_bio_check" CHECK (bio IS NULL OR char_length(bio) <= 160);
ALTER TABLE "users" ADD CONSTRAINT "users_display_name_check" CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 2 AND 40);

-- Handles of the people who already commented: first word of the name (no accents, a–z0–9)
-- plus 6 random characters. Everyone else gets one at their first comment or profile edit.
UPDATE "users" u
SET handle = COALESCE(NULLIF(left(trim(BOTH '-' FROM regexp_replace(lower(unaccent(split_part(trim(COALESCE(u.name, '')), ' ', 1))), '[^a-z0-9]+', '-', 'g')), 20), ''), 'etudiant')
             || '-' || substr(md5(random()::text || u.id), 1, 6)
WHERE EXISTS (SELECT 1 FROM "question_comments" c WHERE c.user_id = u.id);

CREATE TYPE "ProfileReportReason" AS ENUM ('PHOTO', 'NAME', 'BIO', 'OTHER');

CREATE TABLE "profile_reports" (
    "id" TEXT NOT NULL,
    "profile_user_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "reason" "ProfileReportReason" NOT NULL,
    "message" TEXT,
    "status" "CommentReportStatus" NOT NULL DEFAULT 'OPEN',
    "handled_by_id" TEXT,
    "handled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_reports_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_message_check" CHECK (message IS NULL OR char_length(message) <= 500);
ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_handled_check" CHECK ((status = 'OPEN') = (handled_at IS NULL));
ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_not_self_check" CHECK (profile_user_id <> user_id);

-- One open report per student and profile (a new one is possible once it was handled)
CREATE UNIQUE INDEX "profile_reports_one_open" ON "profile_reports"("profile_user_id", "user_id") WHERE status = 'OPEN';

CREATE INDEX "profile_reports_faculty_id_status_created_at_idx" ON "profile_reports"("faculty_id", "status", "created_at");
CREATE INDEX "profile_reports_profile_user_id_status_idx" ON "profile_reports"("profile_user_id", "status");
CREATE INDEX "profile_reports_user_id_created_at_idx" ON "profile_reports"("user_id", "created_at");
CREATE INDEX "profile_reports_handled_by_id_idx" ON "profile_reports"("handled_by_id");

ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_profile_user_id_fkey" FOREIGN KEY ("profile_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profile_reports" ADD CONSTRAINT "profile_reports_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
