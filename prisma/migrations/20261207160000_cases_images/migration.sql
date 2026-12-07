-- Admin part 6: image alt text on questions and clinical cases (C4), and soft-deleted cases.
-- A case is only soft-deleted when deleted questions still point to it (Restrict foreign key).
ALTER TABLE "questions" ADD COLUMN "image_alt" TEXT;

ALTER TABLE "clinical_cases" ADD COLUMN "image_alt" TEXT,
ADD COLUMN "deleted_at" TIMESTAMP(3);
