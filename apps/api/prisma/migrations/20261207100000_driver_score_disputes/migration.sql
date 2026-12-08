-- Drivers may dispute a score deduction; an upheld dispute returns the points.

-- AlterEnum
ALTER TYPE "ScoreEventType" ADD VALUE 'DISPUTE_UPHELD';

-- CreateEnum
CREATE TYPE "ScoreDisputeStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "driver_score_disputes" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "scoreEventId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ScoreDisputeStatus" NOT NULL DEFAULT 'PENDING',
    "raisedById" UUID NOT NULL,
    "decidedById" UUID,
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "reversalEventId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_score_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "driver_score_disputes_scoreEventId_key" ON "driver_score_disputes"("scoreEventId");

-- CreateIndex
CREATE INDEX "driver_score_disputes_organizationId_status_createdAt_idx" ON "driver_score_disputes"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "driver_score_disputes_driverId_createdAt_idx" ON "driver_score_disputes"("driverId", "createdAt");

-- AddForeignKey
ALTER TABLE "driver_score_disputes" ADD CONSTRAINT "driver_score_disputes_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_score_disputes" ADD CONSTRAINT "driver_score_disputes_scoreEventId_fkey" FOREIGN KEY ("scoreEventId") REFERENCES "driver_score_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
