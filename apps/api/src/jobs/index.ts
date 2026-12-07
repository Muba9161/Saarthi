import {
  DocumentValidity,
  EXPIRY_ALERT_WINDOWS,
  NotificationPriority,
  NotificationType,
  OPERATOR_MANAGEMENT_ROLES,
  documentTypeDefinition,
  resolveDocumentValidity,
} from '@saarthi/shared';
import { prisma } from '../database/prisma';
import { queue } from '../infra/queue';
import { logger } from '../lib/logger';
import { notifyOrganization } from '../modules/notifications/notification.service';
import { runMaintenanceReminderSweep } from '../modules/maintenance/maintenance.service';
import { recalculateDriverScore } from '../modules/drivers/driver-score.service';
import { runVehicleLookupRetentionSweep } from '../modules/vehicle-lookup/vehicle-lookup.service';
import { runVehicleOwnershipSweep } from '../modules/vehicles/vehicle-ownership.service';
import { runLicenceLookupRetentionSweep } from '../modules/licence-lookup/licence-lookup.service';
import { runIdentityVerificationRetentionSweep } from '../modules/identity-verification/identity-verification.service';
import { runAssociationEscalationSweep } from '../modules/associations/association-alert.service';
import { runDeviceOfflineSweep } from '../modules/devices/device.service';
import { runHeartbeatSweep } from '../modules/devices/device-status.service';
import { runCommandExpirySweep } from '../modules/devices/device-command.service';
import { runEnrolmentExpirySweep } from '../modules/devices/enrolment.service';
import { runPairingTokenSweep } from '../modules/devices/pairing.service';
import { runStreamSessionSweep } from '../modules/devices/camera.service';
import { runTelemetryRetentionSweep } from '../modules/telemetry/telemetry.service';
import { runSafetyClipSweep } from '../modules/telemetry/safety-clip.service';
import { runNewsRefresh } from '../modules/news/news.service';
import { runReturnLoadMatchSweep } from '../modules/return-loads/return-load.service';
import { runMediaOrphanSweep } from '../modules/media/media.service';
import { runEmiReminderSweep, runOverdueSweep } from '../modules/loans/loan-reminder.service';
import { runTopUpExpirySweep } from '../modules/subscriptions/topup.service';
import { runSubscriptionLifecycleSweep } from '../modules/subscriptions/autopay.service';
import { remindFreeMonthsEnding } from '../modules/subscriptions/coupon.service';
import { runAccountPurgeSweep } from '../modules/account-retention/account-purge.service';
import { runMarketplaceSettlementSweep } from '../modules/marketplace-finance/settlement.service';
import { runVerificationChargeSweep } from '../modules/verification-center/verification-charge.service';
import { runDailyBriefSweep } from '../modules/ai/daily-brief.service';
import { runFastagBalanceSweep } from '../modules/toll/fastag.service';
import { runTerminalApprovalSweep } from '../modules/terminal/approval-sweep.service';
import { runRequirementExpirySweep } from '../modules/requirements/expiry.service';
import { notifyDueFollowUps } from '../modules/sales/lead.service';
import { expireStaleCaptures } from '../modules/sales/referral.service';
import { runCashoutSweep } from '../modules/wallet/wallet.service';

/**
 * Scheduled background work.
 *
 * Handlers are plain async functions with no queue-specific API, so moving
 * from the in-process scheduler to BullMQ in production is a driver swap and
 * nothing here changes.
 */

const jobLogger = logger.child({ module: 'jobs' });

const HOUR = 3_600_000;

/**
 * Document expiry sweep.
 *
 * Notifies each affected organization once per alert window (7/15/30 days) and
 * records a compliance score event when a mandatory document actually lapses.
 */
export async function runDocumentExpirySweep(): Promise<{ expiring: number; expired: number }> {
  const horizon = new Date(Date.now() + Math.max(...EXPIRY_ALERT_WINDOWS) * 86_400_000);

  const documents = await prisma.document.findMany({
    where: { deletedAt: null, expiryDate: { not: null, lte: horizon } },
    orderBy: { expiryDate: 'asc' },
    take: 2000,
  });

  const expiringByOrg = new Map<string, string[]>();
  const expiredByOrg = new Map<string, string[]>();

  for (const document of documents) {
    if (!document.organizationId) continue;

    const { validity, daysRemaining } = resolveDocumentValidity({
      expiryDate: document.expiryDate,
      verificationStatus: document.verificationStatus,
    });

    const label = documentTypeDefinition(document.documentType)?.label ?? document.documentType;

    if (validity === DocumentValidity.EXPIRED) {
      const bucket = expiredByOrg.get(document.organizationId) ?? [];
      bucket.push(label);
      expiredByOrg.set(document.organizationId, bucket);

      // A lapsed mandatory driver document is a real compliance signal.
      if (
        document.ownerType === 'DRIVER' &&
        documentTypeDefinition(document.documentType)?.mandatory
      ) {
        const alreadyRecorded = await prisma.driverScoreEvent.findFirst({
          where: {
            driverId: document.ownerId,
            eventType: 'DOCUMENT_EXPIRED',
            sourceId: document.id,
          },
        });
        if (!alreadyRecorded) {
          await prisma.driverScoreEvent.create({
            data: {
              driverId: document.ownerId,
              eventType: 'DOCUMENT_EXPIRED',
              category: 'COMPLIANCE',
              points: -10,
              reason: `${label} expired on ${document.expiryDate?.toISOString().slice(0, 10)}.`,
              sourceType: 'DOCUMENT',
              sourceId: document.id,
            },
          });
          await recalculateDriverScore(document.ownerId);
        }
      }
    } else if (
      validity === DocumentValidity.EXPIRING_SOON &&
      daysRemaining !== null &&
      EXPIRY_ALERT_WINDOWS.includes(daysRemaining as (typeof EXPIRY_ALERT_WINDOWS)[number])
    ) {
      // Only alert exactly on a window boundary, so a fleet is not nagged daily.
      const bucket = expiringByOrg.get(document.organizationId) ?? [];
      bucket.push(`${label} (${daysRemaining} days)`);
      expiringByOrg.set(document.organizationId, bucket);
    }
  }

  for (const [organizationId, labels] of expiringByOrg) {
    await notifyOrganization(organizationId, {
      type: NotificationType.DOCUMENT_EXPIRING,
      title: `${labels.length} document(s) expiring soon`,
      body: labels.slice(0, 5).join(', ') + (labels.length > 5 ? '…' : ''),
      priority: NotificationPriority.HIGH,
      actionUrl: '/fleet/documents?filter=expiring',
      roles: OPERATOR_MANAGEMENT_ROLES,
    });
  }

  for (const [organizationId, labels] of expiredByOrg) {
    await notifyOrganization(organizationId, {
      type: NotificationType.DOCUMENT_EXPIRED,
      title: `${labels.length} document(s) have expired`,
      body: labels.slice(0, 5).join(', ') + (labels.length > 5 ? '…' : ''),
      priority: NotificationPriority.CRITICAL,
      actionUrl: '/fleet/documents?filter=expired',
      roles: OPERATOR_MANAGEMENT_ROLES,
    });
  }

  const result = {
    expiring: [...expiringByOrg.values()].reduce((sum, list) => sum + list.length, 0),
    expired: [...expiredByOrg.values()].reduce((sum, list) => sum + list.length, 0),
  };

  jobLogger.info(result, 'Document expiry sweep complete');
  return result;
}

/** Purge tracking points beyond the longest retention window we offer. */
export async function runTrackingRetentionSweep(): Promise<number> {
  const cutoff = new Date(Date.now() - 1095 * 86_400_000);
  const result = await prisma.truckLocation.deleteMany({ where: { recordedAt: { lt: cutoff } } });
  if (result.count > 0) {
    jobLogger.info({ deleted: result.count }, 'Tracking retention sweep complete');
  }
  return result.count;
}

/** Remove expired sessions, used password-reset tokens and spent email codes. */
export async function runSessionCleanup(): Promise<number> {
  const now = new Date();
  const [sessions, tokens, emailCodes] = await Promise.all([
    prisma.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: now } },
          { revokedAt: { lt: new Date(now.getTime() - 30 * 86_400_000) } },
        ],
      },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
    // Kept an hour past expiry: the hourly per-address send cap counts them.
    prisma.emailVerificationCode.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - 60 * 60_000) } },
    }),
  ]);
  return sessions.count + tokens.count + emailCodes.count;
}

export function registerBackgroundJobs(): void {
  queue.registerRepeating({
    name: 'documents:expiry-sweep',
    everyMs: 6 * HOUR,
    // Run shortly after boot so a fresh environment surfaces alerts quickly.
    initialDelayMs: 30_000,
    handler: async () => {
      await runDocumentExpirySweep();
    },
  });

  queue.registerRepeating({
    name: 'maintenance:reminders',
    everyMs: 12 * HOUR,
    initialDelayMs: 60_000,
    handler: async () => {
      await runMaintenanceReminderSweep();
    },
  });

  queue.registerRepeating({
    name: 'sessions:cleanup',
    everyMs: 24 * HOUR,
    initialDelayMs: 120_000,
    handler: async () => {
      await runSessionCleanup();
    },
  });

  // RC records hold personal data — purge them as soon as their TTL lapses.
  queue.registerRepeating({
    name: 'vehicles:lookup-retention',
    everyMs: 6 * HOUR,
    initialDelayMs: 150_000,
    handler: async () => {
      await runVehicleLookupRetentionSweep();
      await runLicenceLookupRetentionSweep();
      // Identity checks ride the same sweep: three caches of government data
      // with three retention windows, one place that enforces all of them.
      await runIdentityVerificationRetentionSweep();
    },
  });

  /*
   * Vehicle ownership: confirms vehicles whose evidence arrived since they were
   * added — a PAN verified next day. Reads Saarthi's own records only; nothing
   * here calls a provider.
   */
  queue.registerRepeating({
    name: 'vehicles:ownership-sweep',
    everyMs: HOUR,
    initialDelayMs: 170_000,
    handler: async () => {
      const result = await runVehicleOwnershipSweep();
      if (result.checked > 0) {
        jobLogger.info(result, 'Vehicle ownership sweep');
      }
    },
  });

  queue.registerRepeating({
    name: 'tracking:retention',
    everyMs: 24 * HOUR,
    initialDelayMs: 180_000,
    handler: async () => {
      await runTrackingRetentionSweep();
    },
  });

  // An emergency alert that arrives at an unstaffed office would otherwise sit
  // there while the driver waits for a response that was never coming. Runs
  // often, because the critical threshold is ten minutes.
  queue.registerRepeating({
    name: 'associations:escalation',
    everyMs: 5 * 60_000,
    initialDelayMs: 90_000,
    handler: async () => {
      await runAssociationEscalationSweep();
    },
  });

  // "Offline" is Saarthi's own verdict, formed from silence — so something has
  // to notice the silence. Without this a dead SIM looks like a parked truck.
  queue.registerRepeating({
    name: 'devices:offline-sweep',
    everyMs: 2 * 60_000,
    initialDelayMs: 60_000,
    handler: async () => {
      await runDeviceOfflineSweep();
      // A phone parked overnight is silent and perfectly healthy; the same
      // phone with a flat battery is silent and gone. Telemetry silence cannot
      // tell those apart, so heartbeat silence is swept separately.
      await runHeartbeatSweep();
      // "Start the camera" is not a request that ages well. A device back from
      // a two-hour tunnel must not act on what somebody asked at breakfast.
      await runCommandExpirySweep();
      // A browser that closes without telling us would otherwise leave a
      // camera session showing as ACTIVE for ever, and the access log would
      // misreport how long somebody watched.
      await runStreamSessionSweep();
    },
  });

  // Bearer capabilities with a short life, both of them. Sweeping is not
  // tidiness: self-enrolment is an open endpoint, and unclaimed identities that
  // are never removed are how one becomes a storage-exhaustion vector.
  queue.registerRepeating({
    name: 'devices:credential-sweep',
    everyMs: HOUR,
    initialDelayMs: 210_000,
    handler: async () => {
      await runEnrolmentExpirySweep();
      await runPairingTokenSweep();
    },
  });

  // Telemetry is the highest-volume table in the system; retention is per plan.
  queue.registerRepeating({
    name: 'telemetry:retention',
    everyMs: 24 * HOUR,
    initialDelayMs: 240_000,
    handler: async () => {
      await runTelemetryRetentionSweep();
    },
  });

  // A clip request nobody answered lapses, and a kept clip's video is deleted
  // once it is past its retention. Often enough that a lapsed request shows
  // as lapsed within minutes rather than looking like it is still coming.
  queue.registerRepeating({
    name: 'telemetry:safety-clip-sweep',
    everyMs: 5 * 60_000,
    initialDelayMs: 150_000,
    handler: async () => {
      const result = await runSafetyClipSweep();
      if (result.expired > 0 || result.purged > 0) {
        jobLogger.info(result, 'Safety clips swept');
      }
    },
  });

  // Home-page headlines. Publishers post a few times a day; every half hour is
  // fresh enough and polite to their servers.
  queue.registerRepeating({
    name: 'news:refresh',
    everyMs: 30 * 60_000,
    initialDelayMs: 90_000,
    handler: async () => {
      const result = await runNewsRefresh();
      if (result.failed.length > 0) jobLogger.warn(result, 'Some news feeds could not be read');
    },
  });

  // A return load is only useful while the truck is still free, so matches are
  // recomputed often enough to catch an order posted after the truck was.
  queue.registerRepeating({
    name: 'return-loads:match-sweep',
    everyMs: 10 * 60_000,
    initialDelayMs: 100_000,
    handler: async () => {
      await runReturnLoadMatchSweep();
    },
  });

  // Soft-deleted images keep their bytes for a recovery window; after that the
  // objects have to go, or storage grows without bound.
  queue.registerRepeating({
    name: 'media:orphan-sweep',
    everyMs: 24 * HOUR,
    initialDelayMs: 300_000,
    handler: async () => {
      await runMediaOrphanSweep();
    },
  });

  // A missed EMI can cost an owner-operator the vehicle their livelihood runs
  // on, so this is the one reminder sweep that runs several times a day rather
  // than once. Duplicate delivery is prevented by a unique key per installment
  // and reminder kind, not by the schedule.
  queue.registerRepeating({
    name: 'loan:emi-reminder',
    everyMs: 6 * HOUR,
    initialDelayMs: 45_000,
    handler: async () => {
      await runEmiReminderSweep();
    },
  });

  // Runs shortly after midnight-ish intervals so an installment that lapsed
  // overnight is reflected in the stored status the reminder sweep reads.
  queue.registerRepeating({
    name: 'loan:overdue-check',
    everyMs: 12 * HOUR,
    initialDelayMs: 200_000,
    handler: async () => {
      await runOverdueSweep();
    },
  });

  // A lapsed top-up must stop granting capacity, but the vehicles it covered
  // keep working — capacity is checked when adding, never retroactively.
  queue.registerRepeating({
    name: 'subscription:topup-expiry',
    everyMs: 6 * HOUR,
    initialDelayMs: 220_000,
    handler: async () => {
      await runTopUpExpirySweep();
    },
  });

  // What makes the 30-day trial actually end: warns and then archives unpaid
  // periods, renews mock autopay, and warns owners three days before a trial
  // or a free coupon's months run out.
  queue.registerRepeating({
    name: 'subscription:lifecycle',
    everyMs: HOUR,
    initialDelayMs: 230_000,
    handler: async () => {
      await runSubscriptionLifecycleSweep();
      await remindFreeMonthsEnding();
    },
  });

  // Accounts archived for non-payment whose 90 days are up: their own data is
  // permanently deleted. Hourly is plenty — the deadline is in days.
  queue.registerRepeating({
    name: 'account:purge',
    everyMs: HOUR,
    initialDelayMs: 235_000,
    handler: async () => {
      await runAccountPurgeSweep();
    },
  });

  // Marketplace settlements: route what is owed once a bank account can take
  // it, and reconcile what the payment provider has actually paid out.
  queue.registerRepeating({
    name: 'marketplace:settlements',
    everyMs: 15 * 60_000,
    initialDelayMs: 240_000,
    handler: async () => {
      await runMarketplaceSettlementSweep();
    },
  });

  // Paid verifications that stopped moving: a checkout whose webhook never
  // arrived, a paid check never run, a run interrupted mid-way.
  queue.registerRepeating({
    name: 'verification:charges',
    everyMs: 5 * 60_000,
    initialDelayMs: 250_000,
    handler: async () => {
      await runVerificationChargeSweep();
    },
  });

  // The morning brief. Produced by rules rather than by a model, and sent only
  // to fleets that actually have something outstanding — a daily "all clear"
  // is how people learn to swipe the brief away without reading it.
  queue.registerRepeating({
    name: 'ai:daily-fleet-brief',
    everyMs: 24 * HOUR,
    initialDelayMs: 260_000,
    handler: async () => {
      await runDailyBriefSweep();
    },
  });

  // A tag that cannot pay stops a truck at a barrier, and the driver finds out
  // at the worst possible moment. Runs often enough to warn before that.
  queue.registerRepeating({
    name: 'fastag:balance-check',
    everyMs: 6 * HOUR,
    initialDelayMs: 140_000,
    handler: async () => {
      await runFastagBalanceSweep();
    },
  });

  /*
   * The terminal approval SLA (section 15).
   *
   * Runs every minute, which is more often than any other sweep here, because
   * the thing it is measuring is a person standing beside a truck unable to
   * start work. A five-minute reminder that arrives at minute nine is not a
   * five-minute reminder.
   *
   * It reminds, escalates and expires. It never approves — see the file header
   * for why that is not a configuration option.
   */
  queue.registerRepeating({
    name: 'terminal:approval-sla',
    everyMs: 60_000,
    initialDelayMs: 45_000,
    handler: async () => {
      await runTerminalApprovalSweep();
    },
  });

  // Bidding windows have to actually close. A requirement left OPEN past
  // its deadline keeps the customer waiting for offers that will not come
  // and fills every provider's board with dates that have already gone by.
  queue.registerRepeating({
    name: 'requirements:expiry-sweep',
    everyMs: 15 * 60_000,
    initialDelayMs: 75_000,
    handler: async () => {
      await runRequirementExpirySweep();
    },
  });

  /*
   * The follow-ups a Saarthi Rahi owes today.
   *
   * Hourly rather than daily, because a follow-up set for 3pm is set for 3pm.
   * The service caps delivery at one reminder per lead per day, so a lead that
   * stays overdue for a week produces seven notifications and not a hundred and
   * sixty-eight — which is the difference between a Saarthi Rahi who reads
   * Saarthi notifications and one who has turned them off.
   */
  queue.registerRepeating({
    name: 'sales:follow-up-reminders',
    everyMs: HOUR,
    initialDelayMs: 240_000,
    handler: async () => {
      await notifyDueFollowUps();
    },
  });

  /*
   * Referral captures whose attribution window has closed.
   *
   * Only the ones that never found a customer. An attribution with a real
   * customer behind it stopped caring about its expiry the moment they
   * registered, and expiring those would silently un-credit sales that were
   * genuinely made — see `expireStaleCaptures`.
   */
  queue.registerRepeating({
    name: 'sales:referral-expiry',
    everyMs: 12 * HOUR,
    initialDelayMs: 260_000,
    handler: async () => {
      await expireStaleCaptures();
    },
  });

  /*
   * Wallet cash-outs still waiting on Cashfree Payouts. Asks the provider what
   * happened and settles each one — paid, or failed with the money returned to
   * the wallet. Does nothing while payouts are not configured.
   */
  queue.registerRepeating({
    name: 'wallet:cashout-sweep',
    everyMs: 10 * 60_000,
    initialDelayMs: 280_000,
    handler: async () => {
      await runCashoutSweep();
    },
  });

  queue.start();
}
