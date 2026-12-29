import { DEFAULT_LOCALE, TripStatus } from '@saarthi/shared';
import type { TripSummary } from '@/lib/api-types';
import { useLocale, useT } from '@/features/i18n';
import { tripRouteLabel } from '@/features/trips/trip-route';
import { StatusBadge, StatusNote } from '@/components/common/status-badge';

const ON_THE_ROAD: ReadonlySet<TripStatus> = new Set([
  TripStatus.STARTED,
  TripStatus.IN_TRANSIT,
  TripStatus.DELAYED,
]);

/** "Nagpur to Pune"; an arrow in the languages that would not put a word there. */
export function TripRoute({ trip }: { trip: TripSummary }) {
  const { locale } = useLocale();
  return tripRouteLabel(trip, locale === DEFAULT_LOCALE ? 'to' : '→');
}

/** On the road: whether it is on time. Anywhere else: what it is doing. */
export function TripStatusNote({ trip }: { trip: TripSummary }) {
  const t = useT();

  if (trip.delayMinutes > 0) {
    return (
      <StatusNote tone="warning" icon={null}>
        {t('Running late')}
      </StatusNote>
    );
  }
  if (ON_THE_ROAD.has(trip.status) && trip.status !== TripStatus.DELAYED) {
    return (
      <StatusNote tone="success" icon={null}>
        {t('On time')}
      </StatusNote>
    );
  }
  return <StatusBadge status={trip.status} size="sm" />;
}

/** "6:40 pm" today, "30 Dec, 6:40 pm" on any other day. */
export function arrivalTime(etaAt: string | null, now = new Date()): string | null {
  if (!etaAt) return null;
  const eta = new Date(etaAt);
  if (Number.isNaN(eta.getTime())) return null;
  return eta.toLocaleString('en-IN', {
    ...(eta.toDateString() === now.toDateString() ? {} : { day: 'numeric', month: 'short' }),
    hour: 'numeric',
    minute: '2-digit',
  });
}
