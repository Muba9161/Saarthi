import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { RealtimeEvent } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import type { LiveTruckPosition } from '@/lib/api-types';
import { useAuth } from '@/features/auth/auth-context';
import { useRealtimeEvent } from '@/hooks/use-realtime';
import type { MapTruck } from '@/features/maps/map-markers';

/**
 * Where every vehicle of this account is, moving as fixes arrive.
 *
 * Seeded by a request and kept current by the fleet channel, which the page
 * subscribes to itself: two screens listening must not mean two subscriptions.
 */
export function useFleetPositions({
  enabled,
  refetchInterval,
}: {
  enabled: boolean;
  refetchInterval: number;
}) {
  const { session } = useAuth();
  const organizationId = session?.organization?.id;

  const query = useQuery({
    queryKey: ['tracking', 'fleet', organizationId],
    queryFn: () => api.get<LiveTruckPosition[]>('/tracking/fleet'),
    enabled: enabled && Boolean(organizationId),
    refetchInterval,
  });

  const [live, setLive] = React.useState<ReadonlyMap<string, LiveTruckPosition>>(new Map());

  React.useEffect(() => {
    if (!query.data) return;
    setLive(new Map(query.data.map((entry) => [entry.truckId, entry])));
  }, [query.data]);

  /** A vehicle this account does not already show is left for the next refetch. */
  const patch = (truckId: string, change: Partial<LiveTruckPosition>): void => {
    setLive((previous) => {
      const existing = previous.get(truckId);
      return existing ? new Map(previous).set(truckId, { ...existing, ...change }) : previous;
    });
  };

  useRealtimeEvent(RealtimeEvent.TRUCK_LOCATION, ({ payload }) => {
    patch(payload.truckId, {
      latitude: payload.latitude,
      longitude: payload.longitude,
      speedKph: payload.speedKph,
      heading: payload.heading,
      recordedAt: payload.recordedAt,
      stale: false,
    });
  });

  useRealtimeEvent(RealtimeEvent.TRUCK_STATUS, ({ payload }) => {
    patch(payload.truckId, { status: payload.status });
  });

  const positions = React.useMemo(() => [...live.values()], [live]);
  return { query, positions };
}

/** A position as the map draws it. */
export function toMapTruck(position: LiveTruckPosition): MapTruck {
  return {
    id: position.truckId,
    registrationNumber: position.registrationNumber,
    latitude: position.latitude,
    longitude: position.longitude,
    heading: position.heading,
    speedKph: position.speedKph,
    status: position.status,
    driverName: position.driver?.name ?? null,
    tripReference: position.trip?.reference ?? null,
    stale: position.stale,
    // The position's own provenance, not the environment's. Demo mode says a
    // simulator is available; it says nothing about whether this particular
    // vehicle's position came from one.
    simulated: position.simulated,
  };
}
