/**
 * Driver safety rewards and disputes.
 *
 * The score already explains every deduction. These rules add the other half:
 * recognising clean driving, and letting a driver contest a deduction they
 * believe is wrong. Pure functions only, so the API, the web app and the tests
 * all read the same definitions.
 */

import { ScoreCategory, ScoreEventType } from './enums';

/**
 * Deductions a driver may dispute.
 *
 * Each is a measurement of something the driver did, so each can be wrong:
 * a GPS jump reads as overspeed, a pothole as harsh braking. Manual
 * adjustments are excluded because a person already decided them, with a
 * reason. A returned dispute is excluded because it is itself an answer.
 */
export const DISPUTABLE_SCORE_EVENT_TYPES: readonly ScoreEventType[] = Object.freeze([
  ScoreEventType.SPEED_VIOLATION,
  ScoreEventType.HARSH_BRAKING,
  ScoreEventType.HARSH_ACCELERATION,
  ScoreEventType.ROUTE_DEVIATION,
  ScoreEventType.EXCESSIVE_IDLING,
  ScoreEventType.TRIP_COMPLETED_LATE,
  ScoreEventType.TRIP_CANCELLED_BY_DRIVER,
  ScoreEventType.DOCUMENT_EXPIRED,
  ScoreEventType.CUSTOMER_NEGATIVE_RATING,
  ScoreEventType.INCIDENT,
  ScoreEventType.MAINTENANCE_NEGLECTED,
]);

export function isDisputableScoreEvent(event: { eventType: string; points: number }): boolean {
  return (
    event.points < 0 &&
    (DISPUTABLE_SCORE_EVENT_TYPES as readonly string[]).includes(event.eventType)
  );
}

/**
 * The deductions that make a trip unsafe for the streak and the safe-trip bonus.
 *
 * Driving behaviour only. A late arrival or an expired document lowers the
 * score elsewhere, but neither says the trip was driven badly.
 */
export const UNSAFE_DRIVING_SCORE_EVENT_TYPES: readonly ScoreEventType[] = Object.freeze([
  ScoreEventType.SPEED_VIOLATION,
  ScoreEventType.HARSH_BRAKING,
  ScoreEventType.HARSH_ACCELERATION,
  ScoreEventType.INCIDENT,
]);

export function isUnsafeDrivingEvent(event: {
  eventType: string;
  category: string;
  points: number;
}): boolean {
  return (
    event.points < 0 &&
    event.category === ScoreCategory.SAFETY &&
    (UNSAFE_DRIVING_SCORE_EVENT_TYPES as readonly string[]).includes(event.eventType)
  );
}

export interface StreakTrip {
  /** At least one deduction from `UNSAFE_DRIVING_SCORE_EVENT_TYPES` stands against it. */
  unsafe: boolean;
}

/**
 * Consecutive clean trips, counted back from the most recent.
 *
 * `trips` must be newest first. A trip with no measurement counts as clean:
 * nothing was recorded against the driver, and penalising them for the
 * vehicle having no tracker would make the streak a hardware report.
 */
export function cleanDrivingStreak(trips: readonly StreakTrip[]): number {
  let streak = 0;
  for (const trip of trips) {
    if (trip.unsafe) break;
    streak += 1;
  }
  return streak;
}

/**
 * Streak lengths celebrated along the way.
 *
 * 25 is the Zero Incident Streak badge; the others mark progress towards it
 * and beyond, so a driver has something within reach after their first week.
 */
export const CLEAN_STREAK_MILESTONES: readonly number[] = Object.freeze([5, 10, 25, 50, 100]);

export interface StreakProgress {
  current: number;
  /** Every milestone on the road, ascending, so clients draw it without a copy of the list. */
  milestones: number[];
  /** Milestones already reached, ascending. */
  reached: number[];
  /** The next milestone, or `null` once every one is behind the driver. */
  next: number | null;
  /** 0-1 progress from the last milestone reached to the next one. */
  progressToNext: number;
}

export function streakProgress(current: number): StreakProgress {
  const reached = CLEAN_STREAK_MILESTONES.filter((milestone) => milestone <= current);
  const next = CLEAN_STREAK_MILESTONES.find((milestone) => milestone > current) ?? null;
  const floor = reached.at(-1) ?? 0;
  const progressToNext =
    next === null ? 1 : Math.max(0, Math.min(1, (current - floor) / (next - floor)));
  return {
    current,
    milestones: [...CLEAN_STREAK_MILESTONES],
    reached,
    next,
    progressToNext: Number(progressToNext.toFixed(2)),
  };
}

/**
 * A warning spoken in the cab, the moment the server sees it.
 *
 * Narrower than `TelemetryAlertType` on purpose: only what a driver can act on
 * at the wheel is said aloud. The two battery cases are split because only one
 * of them is urgent: a resting battery reading low can wait for the yard, an
 * alternator that has stopped charging with the engine running cannot.
 */
export const DriverWarningKind = Object.freeze({
  OVERSPEED: 'OVERSPEED',
  HARSH_BRAKING: 'HARSH_BRAKING',
  HARSH_ACCELERATION: 'HARSH_ACCELERATION',
  GEOFENCE_LEFT: 'GEOFENCE_LEFT',
  GEOFENCE_ENTERED: 'GEOFENCE_ENTERED',
  ENGINE_HOT: 'ENGINE_HOT',
  NOT_CHARGING: 'NOT_CHARGING',
  FAULT_CODE: 'FAULT_CODE',
} as const);
export type DriverWarningKind = (typeof DriverWarningKind)[keyof typeof DriverWarningKind];
