import {
  NotificationPriority,
  NotificationType,
  OPERATOR_MANAGEMENT_ROLES,
  ScoreDisputeStatus,
  ScoreEventType,
  buildPaginationMeta,
  isDisputableScoreEvent,
  type DecideScoreDisputeInput,
  type Paginated,
  type RaiseScoreDisputeInput,
  type ScoreDisputeListQuery,
} from '@saarthi/shared';
import { type Prisma, prisma } from '../../database/prisma';
import { errors } from '../../lib/errors';
import { skipTake } from '../../lib/http';
import { logger } from '../../lib/logger';
import { assertTenantAccess } from '../../server/guards';
import type { AuthContext } from '../../auth/context';
import { notify, notifyOrganization } from '../notifications/notification.service';

/**
 * Driver score disputes.
 *
 * A driver contests one deduction with a reason; a fleet manager accepts or
 * rejects it. Accepting returns the points through a DISPUTE_UPHELD event
 * rather than deleting anything, so the history keeps the measurement, the
 * claim and the decision side by side.
 */

const disputeLogger = logger.child({ module: 'driver-score-disputes' });

export interface ScoreDisputeView {
  id: string;
  status: ScoreDisputeStatus;
  reason: string;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface ScoreDisputeQueueItem extends ScoreDisputeView {
  driver: { id: string; name: string };
  scoreEvent: {
    id: string;
    eventType: string;
    category: string;
    points: number;
    reason: string;
    createdAt: string;
  };
}

type DisputeRow = Prisma.DriverScoreDisputeGetPayload<object>;

function toView(row: DisputeRow): ScoreDisputeView {
  return {
    id: row.id,
    status: row.status as ScoreDisputeStatus,
    reason: row.reason,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  };
}

/** Disputes for a set of score events, keyed by event id, for the score view. */
export async function disputesForEvents(
  scoreEventIds: readonly string[],
): Promise<Map<string, ScoreDisputeView>> {
  if (scoreEventIds.length === 0) return new Map();
  const rows = await prisma.driverScoreDispute.findMany({
    where: { scoreEventId: { in: [...scoreEventIds] } },
  });
  return new Map(rows.map((row) => [row.scoreEventId, toView(row)]));
}

/**
 * A driver disputing one of their own deductions.
 *
 * `driverId` is the caller's own driver profile, resolved by the route from the
 * session or the terminal's signed-on driver, never taken from the request.
 */
export async function raiseScoreDispute(
  caller: { driverId: string; userId: string },
  input: RaiseScoreDisputeInput,
): Promise<ScoreDisputeView> {
  const event = await prisma.driverScoreEvent.findUnique({
    where: { id: input.scoreEventId },
    select: {
      id: true,
      driverId: true,
      eventType: true,
      points: true,
      reason: true,
      dispute: { select: { id: true } },
      driver: {
        select: {
          organizationId: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  // Someone else's event reads as missing, so ids cannot be probed.
  if (!event || event.driverId !== caller.driverId) throw errors.notFound('Score event');
  if (!isDisputableScoreEvent(event)) {
    throw errors.businessRule('Only a deduction that was measured can be disputed.');
  }
  if (event.dispute) throw errors.conflict('This deduction has already been disputed.');

  let row: DisputeRow;
  try {
    row = await prisma.driverScoreDispute.create({
      data: {
        organizationId: event.driver.organizationId,
        driverId: caller.driverId,
        scoreEventId: event.id,
        reason: input.reason,
        raisedById: caller.userId,
      },
    });
  } catch (error) {
    // Two taps from a phone on a poor network: the second loses the race.
    if ((error as { code?: string }).code === 'P2002') {
      throw errors.conflict('This deduction has already been disputed.');
    }
    throw error;
  }

  const name = `${event.driver.user.firstName} ${event.driver.user.lastName}`.trim();
  void notifyOrganization(event.driver.organizationId, {
    type: NotificationType.DRIVER_SCORE_CHANGED,
    title: `${name} disputed a score deduction`,
    body: `"${event.reason}" (${event.points} points). Their reason: ${input.reason}`,
    priority: NotificationPriority.NORMAL,
    actionUrl: `/fleet/drivers/${caller.driverId}`,
    roles: OPERATOR_MANAGEMENT_ROLES,
  }).catch((error: unknown) =>
    disputeLogger.warn({ err: error, disputeId: row.id }, 'Dispute notification failed'),
  );

  return toView(row);
}

export async function listScoreDisputes(
  auth: AuthContext,
  query: ScoreDisputeListQuery,
): Promise<Paginated<ScoreDisputeQueueItem>> {
  const where: Prisma.DriverScoreDisputeWhereInput = {
    ...(auth.isPlatformAdmin && !auth.organizationId
      ? {}
      : { organizationId: auth.organizationId ?? '__none__' }),
    ...(query.status ? { status: query.status } : {}),
    ...(query.driverId ? { driverId: query.driverId } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.driverScoreDispute.count({ where }),
    prisma.driverScoreDispute.findMany({
      where,
      // Waiting disputes first, oldest first: the longest wait is answered next.
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      include: {
        driver: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
        scoreEvent: {
          select: {
            id: true,
            eventType: true,
            category: true,
            points: true,
            reason: true,
            createdAt: true,
          },
        },
      },
      ...skipTake(query.page, query.pageSize),
    }),
  ]);

  return {
    items: rows.map((row) => ({
      ...toView(row),
      driver: {
        id: row.driver.id,
        name: `${row.driver.user.firstName} ${row.driver.user.lastName}`.trim(),
      },
      scoreEvent: {
        ...row.scoreEvent,
        createdAt: row.scoreEvent.createdAt.toISOString(),
      },
    })),
    pagination: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

/** A fleet manager accepting or rejecting a dispute. */
export async function decideScoreDispute(
  auth: AuthContext,
  disputeId: string,
  input: DecideScoreDisputeInput,
): Promise<ScoreDisputeView> {
  const dispute = await prisma.driverScoreDispute.findUnique({
    where: { id: disputeId },
    include: {
      scoreEvent: { select: { category: true, points: true, reason: true } },
      driver: { select: { userId: true } },
    },
  });
  if (!dispute) throw errors.notFound('Dispute');
  assertTenantAccess(auth, dispute.organizationId, 'Dispute');

  const accepted = input.decision === ScoreDisputeStatus.ACCEPTED;
  const decidedAt = new Date();

  const row = await prisma.$transaction(async (tx) => {
    // Conditional on PENDING, so two managers deciding at once cannot both win
    // and an accepted dispute cannot return its points twice.
    const claimed = await tx.driverScoreDispute.updateMany({
      where: { id: disputeId, status: ScoreDisputeStatus.PENDING },
      data: {
        status: input.decision,
        decidedById: auth.user.id,
        decisionNote: input.note ?? null,
        decidedAt,
      },
    });
    if (claimed.count === 0) throw errors.conflict('This dispute has already been decided.');

    if (!accepted) return tx.driverScoreDispute.findUniqueOrThrow({ where: { id: disputeId } });

    const reversal = await tx.driverScoreEvent.create({
      data: {
        driverId: dispute.driverId,
        eventType: ScoreEventType.DISPUTE_UPHELD,
        category: dispute.scoreEvent.category,
        points: -dispute.scoreEvent.points,
        reason: `Dispute upheld: ${dispute.scoreEvent.reason}`,
        actorUserId: auth.user.id,
        sourceType: 'SCORE_DISPUTE',
        sourceId: dispute.id,
      },
    });
    return tx.driverScoreDispute.update({
      where: { id: disputeId },
      data: { reversalEventId: reversal.id },
    });
  });

  if (accepted) {
    // Imported late: the score view reads disputes, and a static import each
    // way would be a cycle.
    const { evaluateAndAwardAchievements, recalculateDriverScore } = await import(
      './driver-score.service'
    );
    await recalculateDriverScore(dispute.driverId);
    // An upheld dispute can restore a streak, and with it a badge.
    await evaluateAndAwardAchievements(dispute.driverId);
  }

  void notify({
    userId: dispute.driver.userId,
    organizationId: dispute.organizationId,
    type: NotificationType.DRIVER_SCORE_CHANGED,
    title: accepted ? 'Your dispute was upheld' : 'Your dispute was not upheld',
    body: accepted
      ? `${Math.abs(dispute.scoreEvent.points)} points returned for "${dispute.scoreEvent.reason}".`
      : `"${dispute.scoreEvent.reason}" stands. ${input.note ?? ''}`.trim(),
    priority: NotificationPriority.NORMAL,
    actionUrl: '/driver/score',
  }).catch((error: unknown) =>
    disputeLogger.warn({ err: error, disputeId }, 'Dispute decision notification failed'),
  );

  return toView(row);
}
