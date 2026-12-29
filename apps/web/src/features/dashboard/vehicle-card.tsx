import type * as React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { formatRegistrationNumber, formatSpeedKph } from '@saarthi/shared';
import type { LiveTruckPosition, TripSummary } from '@/lib/api-types';
import { useT } from '@/features/i18n';
import { StatusBadge } from '@/components/common/status-badge';
import { TripRoute, TripStatusNote, arrivalTime } from './trip-status';

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="break-words text-[15px] font-semibold">{children}</dd>
    </div>
  );
}

/** The vehicle picked on the dashboard's map: over the map, or under it on a phone. */
export function VehicleCard({
  position,
  trip,
  to,
}: {
  position: LiveTruckPosition;
  /** The trip it is on, where this account may read trips. */
  trip: TripSummary | undefined;
  /** The vehicle's own page. */
  to: string;
}) {
  const t = useT();
  const arrives = trip ? arrivalTime(trip.etaAt) : null;

  return (
    <section
      aria-label={t('Selected vehicle')}
      className="grid gap-0.5 border-t-4 border-primary bg-card px-4 py-3.5 max-[760px]:border-b max-[760px]:border-b-border min-[761px]:absolute min-[761px]:left-4 min-[761px]:top-2.5 min-[761px]:z-10 min-[761px]:w-[min(270px,calc(100%-32px))] min-[761px]:ring-1 min-[761px]:ring-border"
    >
      <Link
        to={to}
        className="group flex items-center justify-between gap-2 text-lg font-bold leading-snug tracking-[-0.02em]"
      >
        {formatRegistrationNumber(position.registrationNumber)}
        <ChevronRight className="size-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-0.5" />
      </Link>
      {trip ? (
        <Link
          to={`/trips/${trip.id}`}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          <TripRoute trip={trip} />, {trip.reference}
        </Link>
      ) : null}
      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2">
        <Fact label={t('Driver')}>{position.driver?.name ?? t('No driver')}</Fact>
        <Fact label={t('Speed')}>{formatSpeedKph(position.speedKph ?? 0)}</Fact>
        {arrives ? <Fact label={t('Arrives')}>{arrives}</Fact> : null}
        <Fact label={t('Status')}>
          {trip ? (
            <TripStatusNote trip={trip} />
          ) : (
            <StatusBadge status={position.status} size="sm" />
          )}
        </Fact>
      </dl>
    </section>
  );
}
