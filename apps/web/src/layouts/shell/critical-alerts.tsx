import { useNavigate } from 'react-router-dom';
import { RealtimeEvent } from '@saarthi/shared';
import { toast } from 'sonner';
import { backhaulTripOf, enableBackhaulPath } from '@/features/backhaul/backhaul-link';
import { useRealtimeEvent } from '@/hooks/use-realtime';

/** Surfaces critical pushes wherever the user happens to be. */
export function CriticalAlerts() {
  const navigate = useNavigate();

  useRealtimeEvent(RealtimeEvent.SOS_TRIGGERED, (message) => {
    toast.error('SOS raised', {
      description: message.payload.description ?? `${message.payload.type} emergency reported.`,
      duration: 30_000,
      action: { label: 'Open', onClick: () => navigate(`/sos/${message.payload.incidentId}`) },
    });
  });

  useRealtimeEvent(RealtimeEvent.SOS_RESPONDER_REQUEST, (message) => {
    toast.warning('A driver nearby needs help', {
      description: `${message.payload.distanceKm.toFixed(1)} km away - ${message.payload.incidentType.toLowerCase()}.`,
      duration: 60_000,
      action: {
        label: 'Respond',
        onClick: () => navigate(`/driver/sos/${message.payload.incidentId}`),
      },
    });
  });

  useRealtimeEvent(RealtimeEvent.NOTIFICATION, (message) => {
    if (message.payload.priority !== 'CRITICAL' && message.payload.priority !== 'HIGH') return;
    // A completed trip offers backhaul on the spot, not just a link to read later.
    const backhaulTripId = backhaulTripOf(message.payload.data);
    toast(message.payload.title, {
      description: message.payload.body,
      ...(backhaulTripId
        ? {
            duration: 30_000,
            action: {
              label: 'Enable backhaul',
              onClick: () => navigate(enableBackhaulPath(backhaulTripId)),
            },
          }
        : {}),
    });
  });

  return null;
}
