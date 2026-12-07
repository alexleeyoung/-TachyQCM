-- One device at a time (single active session): replaces the device limit.
-- Every existing JWT has no session id after this, so every user logs in again once.

-- DropForeignKey
ALTER TABLE "user_devices" DROP CONSTRAINT "user_devices_user_id_fkey";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "max_devices",
ADD COLUMN     "active_session_at" TIMESTAMP(3),
ADD COLUMN     "active_session_id" TEXT,
ADD COLUMN     "active_session_label" TEXT;

-- DropTable
DROP TABLE "user_devices";

-- DropEnum
DROP TYPE "Platform";
