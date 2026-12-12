-- AlterEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED');
-- AlterTable
ALTER TABLE
  "users"
ADD
  COLUMN "status" "UserStatus" NOT NULL DEFAULT 'PENDING',
ADD
  COLUMN "approvedAt" TIMESTAMP(3),
ADD
  COLUMN "approvedBy" UUID,
ADD
  COLUMN "rejectedReason" TEXT;
-- Existing users become ACTIVE so the system keeps working
UPDATE
  "users"
SET
  "status" = 'ACTIVE';
-- CreateTable
CREATE TABLE "api_key_pool" (
  "id" UUID NOT NULL,
  "provider" TEXT NOT NULL,
  "keyValue" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "lastUsedAt" TIMESTAMP(3),
  "cooldownUntil" TIMESTAMP(3),
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "api_key_pool_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "api_key_pool_provider_keyValue_key" ON "api_key_pool"("provider", "keyValue");