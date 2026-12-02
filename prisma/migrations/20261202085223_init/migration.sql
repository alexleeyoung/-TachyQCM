-- Hand-written: trigram matching for question duplicate detection
-- (used by "questions_statement_trgm_idx" below)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'SUB_ADMIN', 'USER');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('ANDROID', 'IOS', 'WEB');

-- CreateEnum
CREATE TYPE "SubscriptionSource" AS ENUM ('CODE', 'PAYMENT', 'ADMIN_GRANT');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELED');

-- CreateEnum
CREATE TYPE "ExamPeriod" AS ENUM ('P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'RATTRAPAGE', 'SYNTHESE');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('QCM', 'QCS', 'QROC');

-- CreateEnum
CREATE TYPE "TypeFilter" AS ENUM ('QCM', 'QCS', 'QROC', 'CAS_CLINIQUE');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "SessionMode" AS ENUM ('BY_QCM', 'BY_EXAM');

-- CreateEnum
CREATE TYPE "SessionTiming" AS ENUM ('PRACTICE', 'EXAM');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('WRONG_ANSWER', 'TYPO', 'OUTDATED', 'IMAGE_MISSING', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'FIXED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'PUBLISH');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "email_verified" TIMESTAMP(3),
    "password_hash" TEXT,
    "image" TEXT,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "max_devices" INTEGER NOT NULL DEFAULT 2,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_devices" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device_name" TEXT,
    "platform" "Platform" NOT NULL,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_years" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "price_dzd" INTEGER NOT NULL,
    "unlocks_all_years" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "study_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "study_year_id" TEXT NOT NULL,
    "source" "SubscriptionSource" NOT NULL,
    "approval_code_id" TEXT,
    "payment_id" TEXT,
    "granted_by_id" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_codes" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "batch_label" TEXT,
    "study_year_id" TEXT NOT NULL,
    "created_by_id" TEXT,
    "used_by_id" TEXT,
    "used_at" TIMESTAMP(3),
    "valid_until" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "study_year_id" TEXT NOT NULL,
    "amount_dzd" INTEGER NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'chargily',
    "checkout_id" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modules" (
    "id" TEXT NOT NULL,
    "study_year_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sources" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "exam_year" INTEGER NOT NULL,
    "period" "ExamPeriod" NOT NULL,
    "is_free_sample" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_cases" (
    "id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "statement" TEXT NOT NULL,
    "image_url" TEXT,

    CONSTRAINT "clinical_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "clinical_case_id" TEXT,
    "question_type" "QuestionType" NOT NULL,
    "position" INTEGER NOT NULL,
    "statement" TEXT NOT NULL,
    "image_url" TEXT,
    "explanation" TEXT,
    "answer_text" TEXT,
    "status" "QuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by_id" TEXT,
    "updated_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "options" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "study_year_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "SessionMode" NOT NULL,
    "timing" "SessionTiming" NOT NULL DEFAULT 'PRACTICE',
    "time_limit_minutes" INTEGER,
    "exam_year_from" INTEGER,
    "exam_year_to" INTEGER,
    "type_filters" "TypeFilter"[],
    "shuffle" BOOLEAN NOT NULL DEFAULT false,
    "questions_count" INTEGER NOT NULL,
    "last_position" INTEGER NOT NULL DEFAULT 0,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_courses" (
    "session_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,

    CONSTRAINT "session_courses_pkey" PRIMARY KEY ("session_id","course_id")
);

-- CreateTable
CREATE TABLE "session_sources" (
    "session_id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,

    CONSTRAINT "session_sources_pkey" PRIMARY KEY ("session_id","source_id")
);

-- CreateTable
CREATE TABLE "session_exams" (
    "session_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,

    CONSTRAINT "session_exams_pkey" PRIMARY KEY ("session_id","exam_id")
);

-- CreateTable
CREATE TABLE "session_questions" (
    "session_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "selected_options" TEXT[],
    "answer_text" TEXT,
    "is_correct" BOOLEAN,
    "is_flagged" BOOLEAN NOT NULL DEFAULT false,
    "time_spent_sec" INTEGER,
    "answered_at" TIMESTAMP(3),

    CONSTRAINT "session_questions_pkey" PRIMARY KEY ("session_id","question_id")
);

-- CreateTable
CREATE TABLE "favorites" (
    "user_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("user_id","question_id")
);

-- CreateTable
CREATE TABLE "question_notes" (
    "user_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_notes_pkey" PRIMARY KEY ("user_id","question_id")
);

-- CreateTable
CREATE TABLE "question_reports" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "message" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "handled_by_id" TEXT,
    "handled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_course_stats" (
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "answered_count" INTEGER NOT NULL DEFAULT 0,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "last_answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_course_stats_pkey" PRIMARY KEY ("user_id","course_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" "AuditAction" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_provider_account_id_key" ON "accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_devices_user_id_device_id_key" ON "user_devices"("user_id", "device_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_years_name_key" ON "study_years"("name");

-- CreateIndex
CREATE UNIQUE INDEX "study_years_slug_key" ON "study_years"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_approval_code_id_key" ON "subscriptions"("approval_code_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_payment_id_key" ON "subscriptions"("payment_id");

-- CreateIndex
CREATE INDEX "subscriptions_user_id_study_year_id_expires_at_idx" ON "subscriptions"("user_id", "study_year_id", "expires_at");

-- CreateIndex
CREATE INDEX "subscriptions_study_year_id_idx" ON "subscriptions"("study_year_id");

-- CreateIndex
CREATE INDEX "subscriptions_granted_by_id_idx" ON "subscriptions"("granted_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_codes_code_key" ON "approval_codes"("code");

-- CreateIndex
CREATE INDEX "approval_codes_study_year_id_idx" ON "approval_codes"("study_year_id");

-- CreateIndex
CREATE INDEX "approval_codes_batch_label_idx" ON "approval_codes"("batch_label");

-- CreateIndex
CREATE INDEX "approval_codes_created_by_id_idx" ON "approval_codes"("created_by_id");

-- CreateIndex
CREATE INDEX "approval_codes_used_by_id_idx" ON "approval_codes"("used_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_checkout_id_key" ON "payments"("checkout_id");

-- CreateIndex
CREATE INDEX "payments_user_id_idx" ON "payments"("user_id");

-- CreateIndex
CREATE INDEX "payments_study_year_id_idx" ON "payments"("study_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "modules_study_year_id_name_key" ON "modules"("study_year_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "courses_module_id_name_key" ON "courses"("module_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "sources_name_key" ON "sources"("name");

-- CreateIndex
CREATE INDEX "exams_module_id_exam_year_idx" ON "exams"("module_id", "exam_year");

-- CreateIndex
CREATE INDEX "exams_source_id_idx" ON "exams"("source_id");

-- CreateIndex
CREATE UNIQUE INDEX "exams_module_id_source_id_exam_year_period_key" ON "exams"("module_id", "source_id", "exam_year", "period");

-- CreateIndex
CREATE INDEX "clinical_cases_exam_id_idx" ON "clinical_cases"("exam_id");

-- CreateIndex
CREATE INDEX "questions_course_id_question_type_status_idx" ON "questions"("course_id", "question_type", "status");

-- CreateIndex
CREATE INDEX "questions_exam_id_position_idx" ON "questions"("exam_id", "position");

-- CreateIndex
CREATE INDEX "questions_clinical_case_id_idx" ON "questions"("clinical_case_id");

-- CreateIndex
CREATE INDEX "questions_created_by_id_idx" ON "questions"("created_by_id");

-- CreateIndex
CREATE INDEX "questions_updated_by_id_idx" ON "questions"("updated_by_id");

-- CreateIndex
CREATE INDEX "questions_statement_trgm_idx" ON "questions" USING GIN ("statement" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "options_question_id_label_key" ON "options"("question_id", "label");

-- CreateIndex
CREATE INDEX "study_sessions_user_id_updated_at_idx" ON "study_sessions"("user_id", "updated_at");

-- CreateIndex
CREATE INDEX "study_sessions_study_year_id_idx" ON "study_sessions"("study_year_id");

-- CreateIndex
CREATE INDEX "session_courses_course_id_idx" ON "session_courses"("course_id");

-- CreateIndex
CREATE INDEX "session_sources_source_id_idx" ON "session_sources"("source_id");

-- CreateIndex
CREATE INDEX "session_exams_exam_id_idx" ON "session_exams"("exam_id");

-- CreateIndex
CREATE INDEX "session_questions_session_id_position_idx" ON "session_questions"("session_id", "position");

-- CreateIndex
CREATE INDEX "session_questions_question_id_idx" ON "session_questions"("question_id");

-- CreateIndex
CREATE INDEX "favorites_question_id_idx" ON "favorites"("question_id");

-- CreateIndex
CREATE INDEX "question_notes_question_id_idx" ON "question_notes"("question_id");

-- CreateIndex
CREATE INDEX "question_reports_question_id_status_idx" ON "question_reports"("question_id", "status");

-- CreateIndex
CREATE INDEX "question_reports_status_created_at_idx" ON "question_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "question_reports_user_id_idx" ON "question_reports"("user_id");

-- CreateIndex
CREATE INDEX "question_reports_handled_by_id_idx" ON "question_reports"("handled_by_id");

-- CreateIndex
CREATE INDEX "user_course_stats_course_id_idx" ON "user_course_stats"("course_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_approval_code_id_fkey" FOREIGN KEY ("approval_code_id") REFERENCES "approval_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_codes" ADD CONSTRAINT "approval_codes_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_codes" ADD CONSTRAINT "approval_codes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_codes" ADD CONSTRAINT "approval_codes_used_by_id_fkey" FOREIGN KEY ("used_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modules" ADD CONSTRAINT "modules_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_cases" ADD CONSTRAINT "clinical_cases_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_clinical_case_id_fkey" FOREIGN KEY ("clinical_case_id") REFERENCES "clinical_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "options" ADD CONSTRAINT "options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_courses" ADD CONSTRAINT "session_courses_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_courses" ADD CONSTRAINT "session_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_sources" ADD CONSTRAINT "session_sources_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_sources" ADD CONSTRAINT "session_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_exams" ADD CONSTRAINT "session_exams_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_exams" ADD CONSTRAINT "session_exams_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_questions" ADD CONSTRAINT "session_questions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_questions" ADD CONSTRAINT "session_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_notes" ADD CONSTRAINT "question_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_notes" ADD CONSTRAINT "question_notes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_course_stats" ADD CONSTRAINT "user_course_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_course_stats" ADD CONSTRAINT "user_course_stats_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================
-- Hand-written constraints (Prisma cannot express these)
-- ============================================

-- A subscription has exactly the reference that matches its source
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_source_check" CHECK (
  ("source" = 'CODE'        AND "approval_code_id" IS NOT NULL AND "payment_id" IS NULL) OR
  ("source" = 'PAYMENT'     AND "payment_id" IS NOT NULL AND "approval_code_id" IS NULL) OR
  ("source" = 'ADMIN_GRANT' AND "approval_code_id" IS NULL AND "payment_id" IS NULL)
);

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_dates_check" CHECK ("expires_at" > "starts_at");

-- Exam-year range must be valid
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_year_range_check" CHECK (
  "exam_year_from" IS NULL OR "exam_year_to" IS NULL OR "exam_year_from" <= "exam_year_to"
);

-- Option labels A–E only
ALTER TABLE "options" ADD CONSTRAINT "options_label_check" CHECK ("label" IN ('A', 'B', 'C', 'D', 'E'));
