import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Radio } from 'lucide-react';
import { Permission, RealtimeChannel, RealtimeEvent } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import type { DashboardMetrics, TripSummary } from '@/lib/api-types';
import { useAuth } from '@/features/auth/auth-context';
import {
  BookingsPanel,
  DashboardFigures,
  FleetMapPanel,
  MorningPanel,
  NeedsYouNow,
  OrdersPanel,
  TripsPanel,
  useDashboardAccount,
} from '@/features/dashboard';
import { FestiveGreetingCard } from '@/features/festive';
import { useT } from '@/features/i18n';
import { RidesSharedWithMeCard } from '@/features/live-ride/rides-shared-with-me';
import { useFleetPositions } from '@/features/tracking/use-fleet-positions';
import { useChannels, useRealtimeEvent } from '@/hooks/use-realtime';
import { BentoGrid } from '@/components/common/bento';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState } from '@/components/common/states';

/**
 * The operator's command centre, freight and passenger alike.
 *
 * Every figure is served by /analytics/dashboard, which aggregates real rows.
 * Live positions and trip progress arrive over the WebSocket, so the board
 * moves without a refresh.
 *
 * One screen serves both kinds of operator, because the questions barely
 * differ: what is out, who is driving it, what is late, what is due. Only the
 * work column changes, freight orders against passenger bookings.
 *
 *   the map (8)  ·  needs you now (4)
 *   the figures, 4 x 2 (12)
 *   trips (5)  ·  orders or bookings (4)  ·  counted this morning (3)
 */
export function DashboardPage() {
  const { session, can } = useAuth();
  const t = useT();
  const queryClient = useQueryClient();
  const account = useDashboardAccount();
  const { organizationId } = account;
  const [pickedVehicleId, setPickedVehicleId] = React.useState<string | null>(null);

  useChannels(organizationId ? [RealtimeChannel.fleet(organizationId)] : []);

  const metrics = useQuery({
    queryKey: ['analytics', 'dashboard', organizationId],
    queryFn: () => api.get<DashboardMetrics>('/analytics/dashboard'),
    enabled: Boolean(organizationId) && account.showsFigures,
    refetchInterval: 60_000,
  });
  const activeTrips = useQuery({
    queryKey: ['trips', 'active', organizationId],
    queryFn: () => api.get<TripSummary[]>('/trips/active'),
    enabled: Boolean(organizationId) && can(Permission.TRIPS_READ),
    refetchInterval: 45_000,
  });
  const fleet = useFleetPositions({ enabled: account.showsMap, refetchInterval: 30_000 });

  useRealtimeEvent(RealtimeEvent.TRUCK_STATUS, () => {
    void queryClient.invalidateQueries({ queryKey: ['tracking', 'fleet'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics', 'dashboard'] });
  });
  useRealtimeEvent(RealtimeEvent.TRIP_UPDATED, () => {
    void queryClient.invalidateQueries({ queryKey: ['trips'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics', 'dashboard'] });
  });

  if (!session || !organizationId) {
    return (
      <EmptyState
        title={t('No organization selected')}
        description={t('Your account is not linked to an organization yet.')}
      />
    );
  }

  const trips = activeTrips.data ?? [];
  // Until somebody picks one, the vehicle of the first trip under way.
  const selectedVehicleId =
    pickedVehicleId ??
    trips.find((trip) => fleet.positions.some((position) => position.truckId === trip.truck?.id))
      ?.truck?.id ??
    null;

  return (
    <div className="space-y-3.5">
      <PageHeader
        eyebrow={t('Live operational picture')}
        title={
          account.isMobility
            ? t('Travel command centre')
            : account.isPersonalSeat
              ? t('Command centre')
              : t('Fleet command centre')
        }
        actions={
          session.demoMode ? (
            <span className="inline-flex items-center gap-2 border border-border px-3.5 py-[7px] text-[15px] font-semibold text-muted-foreground">
              <Radio className="size-4 text-primary" aria-hidden />
              {t('Demo mode, simulated GPS')}
            </span>
          ) : null
        }
      />

      {/* On a festival day: the wish, by first name, in this person's
          language. Hidden until tomorrow from its own button. */}
      <FestiveGreetingCard firstName={session.user.firstName} />
      {/* Only while somebody is sharing a ride with this account, on any plan
          and in any role, so it is not gated like the rest of the board. */}
      <RidesSharedWithMeCard />

      <BentoGrid>
        {account.showsMap ? (
          <FleetMapPanel
            account={account}
            positions={fleet.positions}
            loading={fleet.query.isLoading}
            trips={trips}
            selectedId={selectedVehicleId}
            onSelect={setPickedVehicleId}
          />
        ) : null}
        <NeedsYouNow metrics={metrics.data} wide={!account.showsMap} />

        <DashboardFigures metrics={metrics} account={account} />

        <TripsPanel
          account={account}
          trips={trips}
          loading={activeTrips.isLoading}
          selectedVehicleId={selectedVehicleId}
          onSelectVehicle={setPickedVehicleId}
          wide={!account.isMobility && !account.worksOrderBook}
        />
        {account.isMobility ? <BookingsPanel /> : account.worksOrderBook ? <OrdersPanel /> : null}
        <MorningPanel showsBrief={account.showsFigures} />
      </BentoGrid>
    </div>
  );
}

export default DashboardPage;
