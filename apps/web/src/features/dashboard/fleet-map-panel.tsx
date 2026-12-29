import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { LiveTruckPosition, TripDetail, TripSummary } from '@/lib/api-types';
import { useT } from '@/features/i18n';
import { useCoveredTrail } from '@/features/tracking/use-covered-trail';
import { toMapTruck } from '@/features/tracking/use-fleet-positions';
import { BentoTile, PanelHeader, PanelLink } from '@/components/common/bento';
import { Skeleton } from '@/components/ui/skeleton';
import { VehicleCard } from './vehicle-card';
import { vehiclePath, type DashboardAccount } from './use-dashboard-account';

// The map library is far larger than the rest of the board. Fetched on its
// own, the figures are on screen before it arrives.
const FleetMap = React.lazy(() =>
  import('@/features/maps/fleet-map').then((module) => ({ default: module.FleetMap })),
);

const LEGEND = [
  { colour: 'bg-primary', label: 'On trip' },
  { colour: 'bg-[#2f9e6b]', label: 'Available' },
  { colour: 'bg-[#e0a100]', label: 'In workshop' },
] as const;

/** Where every vehicle is, with one of them opened out. */
export function FleetMapPanel({
  account,
  positions,
  loading,
  trips,
  selectedId,
  onSelect,
}: {
  account: DashboardAccount;
  positions: LiveTruckPosition[];
  loading: boolean;
  trips: readonly TripSummary[];
  selectedId: string | null;
  onSelect: (vehicleId: string) => void;
}) {
  const t = useT();

  const selected = positions.find((position) => position.truckId === selectedId);
  const tripId = selected?.trip?.id ?? null;
  const trip = trips.find((entry) => entry.id === tripId);

  // The road it was planned on, from the same cached answer as the trip's page.
  const detail = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => api.get<TripDetail>(`/trips/${tripId}`),
    enabled: Boolean(trip),
    staleTime: 5 * 60_000,
  });
  const trail = useCoveredTrail({ truckId: selected?.truckId, tripId });
  const mapTrucks = React.useMemo(() => positions.map(toMapTruck), [positions]);
  const simulated = positions.some((position) => position.simulated);

  return (
    <BentoTile span={8} medium={12}>
      <PanelHeader
        title={
          account.usesVehicleScreen ? t('Where your vehicles are now') : t('Where the fleet is now')
        }
        actions={
          <>
            <span className="text-sm text-muted-foreground max-[520px]:hidden">
              {loading ? t('Loading positions…') : `${positions.length} ${t('reporting')}`}
              {simulated ? `, ${t('simulated GPS')}` : null}
            </span>
            <PanelLink to="/tracking">{t('Open live map')}</PanelLink>
          </>
        }
      />
      <div className="relative">
        <div className="h-[88vw] min-[761px]:aspect-[101/90] min-[761px]:h-auto">
          <React.Suspense fallback={<Skeleton className="size-full" aria-hidden />}>
            <FleetMap
              trucks={mapTrucks}
              route={trip ? (detail.data?.plannedRoute ?? []) : []}
              trail={trail}
              selectedTruckId={selected?.truckId ?? null}
              onSelectTruck={onSelect}
              followSelection={false}
              showControls={false}
              height="100%"
              className="h-full rounded-none border-x-0 border-b-0 border-t [&_.maplibregl-ctrl-scale]:hidden"
            />
          </React.Suspense>
        </div>

        {selected ? (
          <VehicleCard
            position={selected}
            trip={trip}
            to={vehiclePath(account, selected.truckId)}
          />
        ) : null}

        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-card px-3.5 py-[7px] text-sm min-[761px]:absolute min-[761px]:bottom-3.5 min-[761px]:left-4 min-[761px]:z-10 min-[761px]:ring-1 min-[761px]:ring-border">
          {LEGEND.map(({ colour, label }) => (
            <li key={label} className="flex items-center gap-2">
              <span className={`size-[11px] rounded-full ${colour}`} aria-hidden />
              {t(label)}
            </li>
          ))}
        </ul>
      </div>
    </BentoTile>
  );
}
