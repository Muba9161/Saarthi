import {
  DEFAULT_SCORING_CONFIG,
  type ScoreCategory,
  TripStatus,
  buildScoreBreakdown,
  computeCategoryScores,
  computeOverallScore,
  emptyAchievementMetrics,
  evaluateAchievements,
  isDisputableScoreEvent,
  streakProgress,
  type AdjustScoreInput,
  type AppliedScoreEvent,
  type StreakProgress,
} from '@saarthi/shared';
import { prisma } from '../../database/prisma';
import { errors } from '../../lib/errors';
import {
  TREND_WINDOW_DAYS,
  countByDay,
  sumByDay,
  toSeries,
  trendDays,
  trendWindowStart,
  type TrendPoint,
} from '../../lib/trend';
import { assertTenantAccess } from '../../server/guards';
import type { AuthContext } from '../../auth/context';
import { cleanDrivingStreakFor } from './driver-safe-driving.service';
import { disputesForEvents, type ScoreDisputeView } from './driver-score-dispute.service';

/**
 * Driver scoring and achievements.
 *
 * The score is recomputed from the driver's whole event history, so every
 * figure on the score screen can be traced to the events that produced it.
 */

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export interface DriverScoreDetail {
  driverId: string;
  overall: number;
  categories: Record<ScoreCategory, number>;
  band: string;
  strengths: ScoreCategory[];
  weaknesses: ScoreCategory[];
  recommendations: string[];
  calculatedAt: string;
  history: { date: string; overall: number }[];
  recentEvents: {
    id: string;
    eventType: string;
    category: string;
    points: number;
    reason: string;
    createdAt: string;
    /** Whether the driver may still dispute this one. */
    disputable: boolean;
    dispute: ScoreDisputeView | null;
  }[];
  /** Consecutive clean trips and the milestones around them. */
  streak: StreakProgress;
  /**
   * This driver's own fortnight, for the sparklines on their profile.
   *
   * Counted from the trips they closed, so the curve beside "completed trips"
   * is the same work the lifetime figure above it was built from.
   */
  trends: {
    days: string[];
    tripsCompleted: TrendPoint[];
    distanceKm: TrendPoint[];
  };
}

/** Recompute a driver's score from their full event history. */
export async function recalculateDriverScore(driverId: string): Promise<{
  overall: number;
  categories: Record<ScoreCategory, number>;
}> {
  const events = await prisma.driverScoreEvent.findMany({
    where: { driverId },
    orderBy: { createdAt: 'asc' },
    select: { category: true, points: true, reason: true },
  });

  const applied: AppliedScoreEvent[] = events.map((event) => ({
    category: event.category as ScoreCategory,
    points: event.points,
    reason: event.reason,
  }));

  const categories = computeCategoryScores(applied, DEFAULT_SCORING_CONFIG);
  const overall = computeOverallScore(categories, DEFAULT_SCORING_CONFIG);

  await prisma.$transaction([
    prisma.driverScore.create({
      data: {
        driverId,
        overallScore: overall,
        safetyScore: categories.SAFETY,
        reliabilityScore: categories.RELIABILITY,
        timelinessScore: categories.TIMELINESS,
        complianceScore: categories.COMPLIANCE,
        vehicleCareScore: categories.VEHICLE_CARE,
      },
    }),
    prisma.driver.update({ where: { id: driverId }, data: { overallScore: overall } }),
  ]);

  return { overall, categories };
}

export async function getDriverScore(
  auth: AuthContext,
  driverId: string,
): Promise<DriverScoreDetail> {
  await assertDriverAccess(auth, driverId);
  return driverScoreDetail(driverId);
}

/** A driver's tenant, checked against the caller. */
async function assertDriverAccess(auth: AuthContext, driverId: string): Promise<void> {
  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    select: { organizationId: true },
  });
  if (!driver) throw errors.notFound('Driver');
  assertTenantAccess(auth, driver.organizationId, 'Driver');
}

/**
 * The score view, without an access check.
 *
 * For callers that have already established who is asking, such as a driver's
 * own phone, whose terminal session names the driver.
 */
export async function driverScoreDetail(driverId: string): Promise<DriverScoreDetail> {
  let latest = await prisma.driverScore.findFirst({
    where: { driverId },
    orderBy: { calculatedAt: 'desc' },
  });

  if (!latest) {
    await recalculateDriverScore(driverId);
    latest = await prisma.driverScore.findFirst({
      where: { driverId },
      orderBy: { calculatedAt: 'desc' },
    });
  }

  const categories: Record<ScoreCategory, number> = {
    SAFETY: latest?.safetyScore ?? DEFAULT_SCORING_CONFIG.baselineScore,
    RELIABILITY: latest?.reliabilityScore ?? DEFAULT_SCORING_CONFIG.baselineScore,
    TIMELINESS: latest?.timelinessScore ?? DEFAULT_SCORING_CONFIG.baselineScore,
    COMPLIANCE: latest?.complianceScore ?? DEFAULT_SCORING_CONFIG.baselineScore,
    VEHICLE_CARE: latest?.vehicleCareScore ?? DEFAULT_SCORING_CONFIG.baselineScore,
  };

  const breakdown = buildScoreBreakdown(categories, DEFAULT_SCORING_CONFIG);

  const days = trendDays(TREND_WINDOW_DAYS);
  const windowStart = trendWindowStart(TREND_WINDOW_DAYS);

  const [history, recentEvents, recentTrips, streak] = await Promise.all([
    prisma.driverScore.findMany({
      where: { driverId },
      orderBy: { calculatedAt: 'desc' },
      take: 30,
      select: { overallScore: true, calculatedAt: true },
    }),
    prisma.driverScoreEvent.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.trip.findMany({
      where: {
        driverId,
        status: TripStatus.COMPLETED,
        actualArrivalAt: { gte: windowStart },
      },
      select: { actualArrivalAt: true, actualDistanceKm: true },
    }),
    cleanDrivingStreakFor(driverId),
  ]);
  const disputes = await disputesForEvents(recentEvents.map((event) => event.id));

  return {
    driverId,
    overall: breakdown.overall,
    categories: breakdown.categories,
    band:
      breakdown.overall >= 90
        ? 'EXCELLENT'
        : breakdown.overall >= 75
          ? 'GOOD'
          : breakdown.overall >= 60
            ? 'FAIR'
            : 'AT_RISK',
    strengths: breakdown.strengths,
    weaknesses: breakdown.weaknesses,
    recommendations: breakdown.recommendations,
    calculatedAt: (latest?.calculatedAt ?? new Date()).toISOString(),
    history: history
      .reverse()
      .map((entry) => ({ date: entry.calculatedAt.toISOString(), overall: entry.overallScore })),
    recentEvents: recentEvents.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      category: event.category,
      points: event.points,
      reason: event.reason,
      createdAt: event.createdAt.toISOString(),
      disputable: isDisputableScoreEvent(event) && !disputes.has(event.id),
      dispute: disputes.get(event.id) ?? null,
    })),
    streak: streakProgress(streak),
    trends: {
      days,
      tripsCompleted: toSeries(days, countByDay(recentTrips, 'actualArrivalAt')),
      distanceKm: toSeries(
        days,
        sumByDay(
          recentTrips,
          (trip) => trip.actualArrivalAt,
          (trip) => trip.actualDistanceKm,
        ),
        1,
      ),
    },
  };
}

export async function adjustDriverScore(
  auth: AuthContext,
  driverId: string,
  input: AdjustScoreInput,
): Promise<DriverScoreDetail> {
  const driver = await prisma.driver.findUnique({ where: { id: driverId } });
  if (!driver) throw errors.notFound('Driver');
  assertTenantAccess(auth, driver.organizationId, 'Driver');

  await prisma.driverScoreEvent.create({
    data: {
      driverId,
      eventType: 'MANUAL_ADJUSTMENT',
      category: input.category,
      points: input.points,
      reason: input.reason,
      actorUserId: auth.user.id,
      sourceType: 'MANUAL',
    },
  });

  await recalculateDriverScore(driverId);
  return getDriverScore(auth, driverId);
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export async function getDriverAchievements(auth: AuthContext, driverId: string) {
  await assertDriverAccess(auth, driverId);
  return driverAchievementRows(driverId);
}

/** Every badge with its progress, without an access check (see `driverScoreDetail`). */
export async function driverAchievementRows(driverId: string) {
  const metrics = await buildAchievementMetrics(driverId);
  const evaluations = evaluateAchievements(metrics);
  const earned = await prisma.driverAchievement.findMany({ where: { driverId } });
  const earnedMap = new Map(earned.map((entry) => [entry.code, entry]));

  return evaluations.map((evaluation) => ({
    code: evaluation.code,
    earned: evaluation.earned,
    progress: Number(evaluation.progress.toFixed(2)),
    earnedAt: earnedMap.get(evaluation.code)?.earnedAt.toISOString() ?? null,
  }));
}

export async function buildAchievementMetrics(driverId: string) {
  const [driver, latestScore, trips, ratings, sosAssists, expiredDocuments] = await Promise.all([
    prisma.driver.findUnique({ where: { id: driverId } }),
    prisma.driverScore.findFirst({ where: { driverId }, orderBy: { calculatedAt: 'desc' } }),
    prisma.trip.findMany({
      where: { driverId, status: 'COMPLETED' },
      select: { delayMinutes: true, actualDistanceKm: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }),
    prisma.orderRating.aggregate({
      where: { driverId },
      _avg: { rating: true },
      _count: { rating: true },
    }),
    prisma.sosResponder.count({ where: { driverId, status: 'COMPLETED' } }),
    prisma.document.count({
      where: {
        ownerType: 'DRIVER',
        ownerId: driverId,
        expiryDate: { lt: new Date() },
        deletedAt: null,
      },
    }),
  ]);

  const [incidents, incidentFreeStreak] = await Promise.all([
    prisma.driverScoreEvent.count({
      where: { driverId, eventType: { in: ['INCIDENT', 'SPEED_VIOLATION'] } },
    }),
    cleanDrivingStreakFor(driverId),
  ]);

  const metrics = emptyAchievementMetrics();
  metrics.completedTrips = trips.length;
  metrics.totalTrips = driver?.totalTrips ?? trips.length;
  metrics.onTimeTrips = trips.filter((trip) => trip.delayMinutes === 0).length;
  metrics.incidentCount = incidents;
  metrics.incidentFreeStreak = incidentFreeStreak;
  metrics.safetyScore = latestScore?.safetyScore ?? 0;
  metrics.timelinessScore = latestScore?.timelinessScore ?? 0;
  metrics.complianceScore = latestScore?.complianceScore ?? 0;
  metrics.vehicleCareScore = latestScore?.vehicleCareScore ?? 0;
  metrics.averageCustomerRating = ratings._avg.rating;
  metrics.customerRatingCount = ratings._count.rating;
  metrics.sosAssistsCompleted = sosAssists;
  metrics.expiredMandatoryDocuments = expiredDocuments;
  metrics.totalDistanceKm = driver?.totalDistanceKm ?? 0;

  const fuel = await prisma.fuelRecord.aggregate({
    where: { driverId },
    _sum: { quantityLitres: true },
  });
  const litres = fuel._sum.quantityLitres ?? 0;
  metrics.fuelEfficiencyL100Km =
    litres > 0 && metrics.totalDistanceKm > 0
      ? Number(((litres / metrics.totalDistanceKm) * 100).toFixed(2))
      : null;

  return metrics;
}

/** Award any newly-earned achievements. Returns the codes granted. */
export async function evaluateAndAwardAchievements(driverId: string): Promise<string[]> {
  const metrics = await buildAchievementMetrics(driverId);
  const evaluations = evaluateAchievements(metrics);
  const existing = await prisma.driverAchievement.findMany({
    where: { driverId },
    select: { code: true },
  });
  const held = new Set(existing.map((entry) => entry.code));

  const granted: string[] = [];
  for (const evaluation of evaluations) {
    if (evaluation.earned && !held.has(evaluation.code)) {
      await prisma.driverAchievement.create({
        data: { driverId, code: evaluation.code, progress: 1 },
      });
      granted.push(evaluation.code);
    }
  }
  return granted;
}
