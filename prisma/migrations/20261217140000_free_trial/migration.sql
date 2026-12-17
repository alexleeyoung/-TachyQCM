-- Free trial part 1: a 3-day trial is a subscription with the source TRIAL.
ALTER TYPE "SubscriptionSource" ADD VALUE 'TRIAL';

-- Each source has exactly its own reference. Compared as text: the TRIAL enum value is added
-- above and can't be used as an enum literal in the same transaction.
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_source_check";
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_source_check" CHECK (
  ("source"::text = 'CODE'        AND "approval_code_id" IS NOT NULL AND "payment_id" IS NULL       AND "payment_proof_id" IS NULL) OR
  ("source"::text = 'PAYMENT'     AND "payment_id" IS NOT NULL       AND "approval_code_id" IS NULL AND "payment_proof_id" IS NULL) OR
  ("source"::text = 'RECEIPT'     AND "payment_proof_id" IS NOT NULL AND "approval_code_id" IS NULL AND "payment_id" IS NULL) OR
  ("source"::text = 'ADMIN_GRANT' AND "approval_code_id" IS NULL     AND "payment_id" IS NULL       AND "payment_proof_id" IS NULL) OR
  ("source"::text = 'TRIAL'       AND "approval_code_id" IS NULL     AND "payment_id" IS NULL       AND "payment_proof_id" IS NULL AND "granted_by_id" IS NULL)
);
