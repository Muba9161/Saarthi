import {
  DEFAULT_SCORING_CONFIG,
  ScoreDisputeStatus,
  ScoreEventType,
  TelemetryAlertType,
  TripStatus,
  UNSAFE_DRIVING_SCORE_EVENT_TYPES,
  cleanDrivingStreak,
} from '@saarthi/shared';
import { prisma } from '../../database/prisma';

/**
 * Rewards for clean driving: the safe-trip bonus and the clean-driving streak.
 *
 * Both answer the same question about a trip: does an unsafe-driving deduction
 * stand against it? A deduction the driver successfully disputed does not, so
 * an upheld dispute restores the streak as well as the points.
 */

/** How far back the streak looks. A streak longer than this reads as this. */
const STREAK_WINDOW_TRIPS = 200;

/** The telemetry alerts that become unsafe-driving deductions. */
const UNSAFE_TELEMETRY_ALERT_TYPES = [
  TelemetryAlertType.OVERSPEED,
  TelemetryAlertType.HARSH_BRAKING,
  TelemetryAlertType.HARSH_ACCELERATION,
] as const;

/**
 * The trips, among `tripIds`, with an unsafe-driving deduction still standing.
 *
 * Deductions reach a trip two ways: phone tracking records the trip as the
 * event's source, while hardware telemetry records the alert, which carries
 * the trip. Both are read here so the two sources cannot disagree.
 */
async function tripsWithUnsafeDriving(
  driverId: string,
  tripIds: readonly string[],
): Promise<Set<string>> {
  if (tripIds.length === 0) return new Set();

  const standing = {
    driverId,
    category: 'SAFETY' as const,
    points: { lt: 0 },
    eventType: { in: [...UNSAFE_DRIVING_SCORE_EVENT_TYPES] },
    NOT: { dispute: { is: { status: ScoreDisputeStatus.ACCEPTED } } },
  };

  const [tripEvents, alerts] = await Promise.all([
    prisma.driverScoreEvent.findMany({
      where: { ...standing, sourceType: 'TRIP', sourceId: { in: [...tripIds] } },
      select: { sourceId: true },
    }),
    // Driver first, so the (driverId, type, occurredAt) index carries the scan.
    prisma.telemetryAlert.findMany({
      where: {
        driverId,
        type: { in: [...UNSAFE_TELEMETRY_ALERT_TYPES] },
        tripId: { in: [...tripIds] },
        scoreEventId: { not: null },
      },
      select: { tripId: true, scoreEventId: true },
    }),
  ]);

  const unsafe = new Set<string>();
  for (const event of tripEvents) if (event.sourceId) unsafe.add(event.sourceId);

  const scoreEventIds = alerts.flatMap((alert) => (alert.scoreEventId ? [alert.scoreEventId] : []));
  if (scoreEventIds.length > 0) {
    const standingIds = new Set(
      (
        await prisma.driverScoreEvent.findMany({
          where: { ...standing, id: { in: scoreEventIds } },
          select: { id: true },
        })
      ).map((event) => event.id),
    );
    for (const alert of alerts) {
      if (alert.tripId && alert.scoreEventId && standingIds.has(alert.scoreEventId)) {
        unsafe.add(alert.tripId);
      }
    }
  }
  return unsafe;
}

/**
 * Consecutive completed trips with no unsafe-driving deduction standing.
 *
 * Service runs (a vehicle fetching diesel) are left out: they are not the
 * work the streak recognises, and a dozen short pump visits would otherwise
 * build a streak nobody earned on the road.
 */
export async function cleanDrivingStreakFor(driverId: string): Promise<number> {
  const trips = await prisma.trip.findMany({
    where: { driverId, status: TripStatus.COMPLETED, adHoc: false },
    orderBy: { actualArrivalAt: 'desc' },
    take: STREAK_WINDOW_TRIPS,
    select: { id: true },
  });
  const unsafe = await tripsWithUnsafeDriving(
    driverId,
    trips.map((trip) => trip.id),
  );
  return cleanDrivingStreak(trips.map((trip) => ({ unsafe: unsafe.has(trip.id) })));
}

/**
 * Award the safe-trip bonus when a monitored trip finishes clean.
 *
 * "Monitored" means telemetry was recorded for the trip, from a fitted device
 * or the driver's phone. A trip nothing measured earns nothing: the bonus
 * rewards driving that was seen to be safe, not the absence of a tracker.
 *
 * Idempotent per trip, so a retried completion cannot pay twice. Returns
 * whether the bonus was awarded.
 */
export async function awardSafeTripBonus(
  trip: { id: string; reference: string; adHoc: boolean },
  driverId: string,
): Promise<boolean> {
  if (trip.adHoc) return false;

  const [monitored, alreadyAwarded] = await Promise.all([
    prisma.telemetryReading.findFirst({ where: { tripId: trip.id }, select: { id: true } }),
    prisma.driverScoreEvent.findFirst({
      where: {
        driverId,
        eventType: ScoreEventType.TELEMETRY_SAFE_DRIVING,
        sourceId: trip.id,
      },
      select: { id: true },
    }),
  ]);
  if (!monitored || alreadyAwarded) return false;

  const unsafe = await tripsWithUnsafeDriving(driverId, [trip.id]);
  if (unsafe.has(trip.id)) return false;

  const rule = DEFAULT_SCORING_CONFIG.rules[ScoreEventType.TELEMETRY_SAFE_DRIVING];
  await prisma.driverScoreEvent.create({
    data: {
      driverId,
      eventType: ScoreEventType.TELEMETRY_SAFE_DRIVING,
      category: rule.category,
      points: rule.points,
      reason: `Trip ${trip.reference} driven with no harsh braking, harsh acceleration or overspeed.`,
      sourceType: 'TRIP',
      sourceId: trip.id,
    },
  });
  return true;
}
