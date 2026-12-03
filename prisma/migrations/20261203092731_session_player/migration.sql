-- CreateEnum
CREATE TYPE "Confidence" AS ENUM ('SURE', 'UNSURE', 'GUESS');

-- AlterTable
ALTER TABLE "session_questions" ADD COLUMN     "confidence" "Confidence",
ADD COLUMN     "eliminated_options" TEXT[] DEFAULT ARRAY[]::TEXT[];
