-- Harsh-driving clips: Saarthi asks the road-facing camera for the seconds
-- around an alert and keeps what it uploads for the retention period.

ALTER TYPE "DeviceCommandType" ADD VALUE 'CAPTURE_EVENT_CLIP';

-- A command Saarthi issues itself has no person behind it.
ALTER TABLE "device_commands" ALTER COLUMN "issuedById" DROP NOT NULL;

CREATE TYPE "SafetyClipStatus" AS ENUM ('REQUESTED', 'UPLOADED', 'UNAVAILABLE', 'EXPIRED', 'PURGED');

CREATE TABLE "safety_event_clips" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "alertId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "commandId" UUID,
    "channel" INTEGER NOT NULL DEFAULT 1,
    "status" "SafetyClipStatus" NOT NULL DEFAULT 'REQUESTED',
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "storageKey" TEXT,
    "contentType" TEXT,
    "sizeBytes" INTEGER,
    "durationMs" INTEGER,
    "reason" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadedAt" TIMESTAMP(3),
    "purgedAt" TIMESTAMP(3),

    CONSTRAINT "safety_event_clips_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "safety_event_clips_alertId_deviceId_key" ON "safety_event_clips"("alertId", "deviceId");
CREATE INDEX "safety_event_clips_organizationId_status_requestedAt_idx" ON "safety_event_clips"("organizationId", "status", "requestedAt");
CREATE INDEX "safety_event_clips_deviceId_status_idx" ON "safety_event_clips"("deviceId", "status");

ALTER TABLE "safety_event_clips" ADD CONSTRAINT "safety_event_clips_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "telemetry_alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
