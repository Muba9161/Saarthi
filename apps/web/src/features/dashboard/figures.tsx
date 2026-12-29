import { useNavigate } from 'react-router-dom';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  CalendarDays,
  LifeBuoy,
  MapPin,
  Route as RouteIcon,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { formatCompactCurrency, formatDistanceKm, formatNumber } from '@saarthi/shared';
import type { DashboardMetrics } from '@/lib/api-types';
import { useT } from '@/features/i18n';
import { BentoMetric, BentoMetrics, BentoTile } from '@/components/common/bento';
import { toSeriesPoints } from '@/components/common/mini-chart';
import { ErrorState } from '@/components/common/states';
import { Skeleton } from '@/components/ui/skeleton';
import type { DashboardAccount } from './use-dashboard-account';

/** A fortnight as a line. An API that sends no history leaves the line out. */
const fortnight = (
  days: Parameters<typeof toSeriesPoints>[0] | null | undefined,
  format: (value: number) => string,
) => ({ kind: 'area' as const, points: toSeriesPoints(days ?? []), format });

const count = (value: number): string => formatNumber(value);

function FiguresLoading() {
  const t = useT();
  return (
    <BentoTile span={12}>
      <div
        className="grid grid-cols-2 min-[1241px]:grid-cols-4"
        role="status"
        aria-label={t('Loading')}
      >
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="space-y-3 px-[18px] py-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    </BentoTile>
  );
}

/** The month in one band: eight figures, each with the fortnight behind it. */
export function DashboardFigures({
  metrics,
  account,
}: {
  metrics: UseQueryResult<DashboardMetrics>;
  account: DashboardAccount;
}) {
  const navigate = useNavigate();
  const t = useT();

  if (metrics.isLoading) return <FiguresLoading />;
  if (metrics.error) {
    return (
      <BentoTile span={12}>
        <div className="p-5">
          <ErrorState error={metrics.error} onRetry={() => void metrics.refetch()} />
        </div>
      </BentoTile>
    );
  }
  if (!metrics.data) return null;

  const { fleet, drivers, trips, orders, financial, safety, travel } = metrics.data;
  // Absent from an older API's answer, whatever the type promises.
  const trends: Partial<DashboardMetrics['trends']> = metrics.data.trends ?? {};
  const revenueChange =
    financial.revenuePreviousMonth > 0
      ? ((financial.revenueThisMonth - financial.revenuePreviousMonth) /
          financial.revenuePreviousMonth) *
        100
      : undefined;

  return (
    <BentoMetrics span={12} columns={4}>
      <BentoMetric
        icon={Truck}
        label={account.usesVehicleScreen ? t('Vehicles') : t('Fleet')}
        numericValue={fleet.totalTrucks}
        format={count}
        chart={fortnight(trends.fleetSize, count)}
        hint={`${fleet.onTrip} on trip · ${fleet.available} available`}
        onClick={() => navigate(account.usesVehicleScreen ? '/fleet/vehicles' : '/fleet/trucks')}
      />
      <BentoMetric
        icon={Activity}
        label={t('Utilisation')}
        numericValue={fleet.utilizationPercent}
        format={(value) => `${Math.round(value)}%`}
        chart={{ ...fortnight(trends.utilizationPercent, (value) => `${value}%`), domainMax: 100 }}
        hint={`${fleet.idle} idle · ${fleet.maintenance} in workshop`}
      />
      <BentoMetric
        icon={RouteIcon}
        label={t('Active trips')}
        numericValue={trips.active}
        format={count}
        chart={fortnight(trends.tripsStarted, (value) => `${count(value)} started`)}
        hint={
          trips.delayed > 0
            ? `${trips.delayed} running late`
            : trips.onTimePercent === null
              ? t('No completed trips yet this month')
              : `${trips.onTimePercent}% on time this month`
        }
        onClick={() => navigate('/trips')}
      />
      <BentoMetric
        icon={BarChart3}
        label={t('Revenue this month')}
        numericValue={financial.revenueThisMonth}
        format={formatCompactCurrency}
        chart={fortnight(trends.revenue, formatCompactCurrency)}
        {...(revenueChange !== undefined
          ? { trend: { value: revenueChange, label: t('vs last month') } }
          : {})}
        hint={`Margin ${formatCompactCurrency(financial.grossMarginThisMonth)}`}
        onClick={() => navigate('/analytics')}
      />
      <BentoMetric
        icon={Users}
        label={t('Drivers')}
        numericValue={drivers.total}
        format={count}
        chart={fortnight(trends.driverCount, count)}
        hint={`${drivers.verified} verified · avg score ${drivers.averageScore ?? '-'}`}
        onClick={() => navigate('/fleet/drivers')}
      />
      <BentoMetric
        icon={MapPin}
        label={t('Distance this month')}
        numericValue={trips.totalDistanceThisMonthKm}
        format={formatDistanceKm}
        chart={fortnight(trends.distanceKm, formatDistanceKm)}
        hint={`${trips.completedThisMonth} trips completed`}
      />
      {travel ? (
        <BentoMetric
          icon={CalendarDays}
          label={t('Bookings to confirm')}
          numericValue={travel.awaitingConfirmation}
          format={count}
          chart={fortnight(trends.bookingsCreated, (value) => `${count(value)} taken`)}
          hint={`${travel.upcoming} upcoming · ${travel.inProgress} under way`}
          onClick={() => navigate('/travel/provider/bookings')}
        />
      ) : account.worksOrderBook ? (
        <BentoMetric
          icon={ShoppingCart}
          label={t('Open orders')}
          numericValue={orders.open}
          format={count}
          chart={fortnight(trends.ordersCreated, (value) => `${count(value)} raised`)}
          hint={`${orders.inTransit} in transit`}
          onClick={() => navigate('/orders')}
        />
      ) : null}
      <BentoMetric
        icon={LifeBuoy}
        label={t('Safety events')}
        numericValue={safety.safetyEventsThisMonth}
        format={count}
        chart={fortnight(trends.safetyEvents, (value) => `${count(value)} events`)}
        tone={safety.activeSosIncidents > 0 ? 'destructive' : 'default'}
        hint={`${safety.sosThisMonth} SOS this month`}
        onClick={() => navigate('/sos')}
      />
    </BentoMetrics>
  );
}
