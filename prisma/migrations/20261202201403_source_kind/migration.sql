-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('EXTERNAT', 'INTERNAT', 'RESIDANAT');

-- AlterTable
ALTER TABLE "sources" ADD COLUMN     "kind" "SourceKind" NOT NULL DEFAULT 'EXTERNAT';
