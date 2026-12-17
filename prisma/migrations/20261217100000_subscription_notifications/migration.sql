-- Payment success: a popup and a notification when a student gets a paid period
-- (code, approved receipt, online payment, admin grant, transfer) or a receipt is rejected.

ALTER TYPE "NotificationKind" ADD VALUE 'SUBSCRIPTION_ACTIVATED';
ALTER TYPE "NotificationKind" ADD VALUE 'SUBSCRIPTION_GIFTED';
ALTER TYPE "NotificationKind" ADD VALUE 'SUBSCRIPTION_TRANSFERRED';
ALTER TYPE "NotificationKind" ADD VALUE 'RECEIPT_REJECTED';

ALTER TABLE "notifications" ALTER COLUMN "comment_id" DROP NOT NULL;
ALTER TABLE "notifications" ALTER COLUMN "question_id" DROP NOT NULL;
ALTER TABLE "notifications" ADD COLUMN "subscription_id" TEXT;
ALTER TABLE "notifications" ADD COLUMN "payment_proof_id" TEXT;
ALTER TABLE "notifications" ADD COLUMN "popup_seen_at" TIMESTAMP(3);
ALTER TABLE "notifications" ADD COLUMN "data" JSONB;

-- Each kind points at what it is about. Compared as text: the new enum values can't be used as
-- literals in the transaction that adds them.
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_target_check" CHECK (
  (kind::text IN ('SUBSCRIPTION_ACTIVATED', 'SUBSCRIPTION_GIFTED', 'SUBSCRIPTION_TRANSFERRED')
    AND subscription_id IS NOT NULL AND comment_id IS NULL) OR
  (kind::text = 'RECEIPT_REJECTED' AND payment_proof_id IS NOT NULL AND comment_id IS NULL) OR
  (kind::text NOT IN ('SUBSCRIPTION_ACTIVATED', 'SUBSCRIPTION_GIFTED', 'SUBSCRIPTION_TRANSFERRED', 'RECEIPT_REJECTED')
    AND comment_id IS NOT NULL AND question_id IS NOT NULL)
);

-- One notification per period (a retried approval or a webhook delivered twice adds nothing)
CREATE UNIQUE INDEX "notifications_one_per_subscription" ON "notifications"("subscription_id", "kind") WHERE subscription_id IS NOT NULL;
-- One per rejected receipt
CREATE UNIQUE INDEX "notifications_one_per_proof" ON "notifications"("payment_proof_id", "kind") WHERE payment_proof_id IS NOT NULL;
-- Success popups still to show (shell count)
CREATE INDEX "notifications_popup_pending" ON "notifications"("user_id") WHERE popup_seen_at IS NULL AND subscription_id IS NOT NULL;

CREATE INDEX "notifications_subscription_id_idx" ON "notifications"("subscription_id");
CREATE INDEX "notifications_payment_proof_id_idx" ON "notifications"("payment_proof_id");

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_payment_proof_id_fkey" FOREIGN KEY ("payment_proof_id") REFERENCES "payment_proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
