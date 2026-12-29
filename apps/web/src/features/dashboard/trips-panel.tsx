import { Link } from 'react-router-dom';
import { Route as RouteIcon } from 'lucide-react';
import { formatRegistrationNumber } from '@saarthi/shared';
import type { TripSummary } from '@/lib/api-types';
import { cn } from '@/lib/utils';
import { useT } from '@/features/i18n';
import { BentoPanel, PanelLink } from '@/components/common/bento';
import { EmptyState, LoadingState } from '@/components/common/states';
import { TripRoute, TripStatusNote, arrivalTime } from './trip-status';
import type { DashboardAccount } from './use-dashboard-account';

const TRIPS_SHOWN = 5;

function TripRow({
  trip,
  selected,
  onPoint,
}: {
  trip: TripSummary;
  /** Whether its vehicle is the one opened out on the map. */
  selected: boolean;
  /** Pointing at a trip, or reaching it by keyboard, shows it on the map. */
  onPoint: () => void;
}) {
  const t = useT();
  const arrives = arrivalTime(trip.etaAt);
  const progress = Math.min(100, Math.max(0, trip.progressPercent));

  return (
    <Link
      to={`/trips/${trip.id}`}
      onPointerEnter={onPoint}
      onFocus={onPoint}
      className={cn(
        'grid grid-cols-[1fr_auto] gap-x-3.5 gap-y-0.5 border-l-4 px-3.5 py-3 text-[15px] transition-colors duration-200 hover:bg-secondary',
        'focus-visible:ring-inset focus-visible:ring-offset-0',
        selected ? 'border-primary bg-secondary' : 'border-transparent',
      )}
    >
      <span className="min-w-0 font-semibold leading-snug [overflow-wrap:anywhere]">
        <TripRoute trip={trip} />
      </span>
      <TripStatusNote trip={trip} />
      <span className="min-w-0 text-sm text-muted-foreground">
        {trip.reference},{' '}
        {trip.truck ? formatRegistrationNumber(trip.truck.registrationNumber) : t('Unassigned')},{' '}
        {trip.driver?.name ?? t('No driver')}
      </span>
      <span className="text-right text-sm text-muted-foreground">
        {arrives ? `${t('Arrives')} ${arrives}` : `${progress}%`}
      </span>
      <span
        className="col-span-2 mt-2 h-1.5 bg-border"
        role="progressbar"
        aria-label={t('Progress')}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span className="block h-full rounded-r bg-primary" style={{ width: `${progress}%` }} />
      </span>
    </Link>
  );
}

/** The trips on the road now, each with how far along it is. */
export function TripsPanel({
  account,
  trips,
  loading,
  selectedVehicleId,
  onSelectVehicle,
  wide,
}: {
  account: DashboardAccount;
  trips: readonly TripSummary[];
  loading: boolean;
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicleId: string) => void;
  /** With no order book or bookings beside it, it takes their room too. */
  wide: boolean;
}) {
  const t = useT();

  return (
    <BentoPanel
      span={wide ? 9 : 5}
      medium={wide ? 12 : 6}
      title={t('Trips in progress')}
      actions={<PanelLink to="/trips">{t('View all')}</PanelLink>}
      bodyClassName="px-0 pb-1"
    >
      {loading ? (
        <LoadingState label={t('Loading trips…')} />
      ) : trips.length === 0 ? (
        <EmptyState
          icon={RouteIcon}
          title={t('No trips in progress')}
          description={
            account.isMobility
              ? t('Confirmed bookings will appear here once a vehicle is assigned.')
              : account.isPersonalSeat
                ? t('Trips you plan for your vehicle will appear here.')
                : t('Accepted orders will appear here once a trip is created.')
          }
          className="min-h-32 border-0 p-6"
        />
      ) : (
        trips
          .slice(0, TRIPS_SHOWN)
          .map((trip) => (
            <TripRow
              key={trip.id}
              trip={trip}
              selected={trip.truck !== null && trip.truck.id === selectedVehicleId}
              onPoint={() => trip.truck && onSelectVehicle(trip.truck.id)}
            />
          ))
      )}
    </BentoPanel>
  );
}
