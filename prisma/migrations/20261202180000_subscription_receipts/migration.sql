-- CreateEnum
CREATE TYPE "PaymentProofStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "SubscriptionSource" ADD VALUE 'RECEIPT';

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "payment_proof_id" TEXT;

-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "study_year_id" TEXT NOT NULL,
    "amount_dzd" INTEGER NOT NULL,
    "image_key" TEXT,
    "image_sha256" TEXT NOT NULL,
    "reference" TEXT,
    "paid_on" DATE,
    "note" TEXT,
    "status" "PaymentProofStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "image_purged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_proofs_status_created_at_idx" ON "payment_proofs"("status", "created_at");

-- CreateIndex
CREATE INDEX "payment_proofs_user_id_study_year_id_status_idx" ON "payment_proofs"("user_id", "study_year_id", "status");

-- CreateIndex
CREATE INDEX "payment_proofs_image_sha256_idx" ON "payment_proofs"("image_sha256");

-- CreateIndex
CREATE INDEX "payment_proofs_reference_idx" ON "payment_proofs"("reference");

-- CreateIndex
CREATE INDEX "payment_proofs_reviewed_by_id_idx" ON "payment_proofs"("reviewed_by_id");

-- CreateIndex
CREATE INDEX "payment_proofs_study_year_id_idx" ON "payment_proofs"("study_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_payment_proof_id_key" ON "subscriptions"("payment_proof_id");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_payment_proof_id_fkey" FOREIGN KEY ("payment_proof_id") REFERENCES "payment_proofs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_study_year_id_fkey" FOREIGN KEY ("study_year_id") REFERENCES "study_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================
-- Hand-written (Prisma can't express these)
-- ============================================

-- Each source has exactly its own reference. Compared as text: the RECEIPT enum
-- value is added above and can't be used as an enum literal in the same transaction.
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_source_check";
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_source_check" CHECK (
  ("source"::text = 'CODE'        AND "approval_code_id" IS NOT NULL AND "payment_id" IS NULL     AND "payment_proof_id" IS NULL) OR
  ("source"::text = 'PAYMENT'     AND "payment_id" IS NOT NULL     AND "approval_code_id" IS NULL AND "payment_proof_id" IS NULL) OR
  ("source"::text = 'RECEIPT'     AND "payment_proof_id" IS NOT NULL AND "approval_code_id" IS NULL AND "payment_id" IS NULL) OR
  ("source"::text = 'ADMIN_GRANT' AND "approval_code_id" IS NULL   AND "payment_id" IS NULL     AND "payment_proof_id" IS NULL)
);

-- At most one pending receipt per user and study year
CREATE UNIQUE INDEX "payment_proofs_one_pending" ON "payment_proofs" ("user_id", "study_year_id") WHERE "status" = 'PENDING';
