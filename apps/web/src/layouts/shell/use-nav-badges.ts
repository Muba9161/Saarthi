import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RealtimeEvent } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import { useAuth } from '@/features/auth/auth-context';
import { useRealtimeEvent } from '@/hooks/use-realtime';

export interface NavBadges {
  sos: number;
  verification: number;
  notifications: number;
  expiringDocuments: number;
}

/** The counts shown beside menu entries and on the bell. */
export function useNavBadges(): NavBadges {
  const { can, session } = useAuth();
  const queryClient = useQueryClient();

  const notifications = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api.get<{ unreadCount: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });

  const sos = useQuery({
    queryKey: ['sos', 'active-count'],
    queryFn: () =>
      api.get<{ pagination: { total: number } }>('/sos', { activeOnly: true, pageSize: 1 }),
    enabled: can('sos.read'),
    refetchInterval: 30_000,
  });

  const verification = useQuery({
    queryKey: ['verification', 'pending-count'],
    queryFn: () =>
      api.get<{ pagination: { total: number } }>('/verification', {
        status: 'SUBMITTED,UNDER_REVIEW',
        pageSize: 1,
      }),
    enabled: can('verification.review'),
    refetchInterval: 60_000,
  });

  const documents = useQuery({
    queryKey: ['documents', 'expiring-count'],
    queryFn: () => api.get<unknown[]>('/documents/expiring', { withinDays: 30 }),
    enabled: can('documents.read') && Boolean(session?.organization),
    refetchInterval: 5 * 60_000,
  });

  // A pushed event invalidates the badge immediately rather than waiting for
  // the next poll.
  useRealtimeEvent(RealtimeEvent.NOTIFICATION, () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  });
  useRealtimeEvent(RealtimeEvent.SOS_TRIGGERED, () => {
    void queryClient.invalidateQueries({ queryKey: ['sos'] });
  });

  return {
    notifications: notifications.data?.unreadCount ?? 0,
    sos: sos.data?.pagination.total ?? 0,
    verification: verification.data?.pagination.total ?? 0,
    expiringDocuments: Array.isArray(documents.data) ? documents.data.length : 0,
  };
}
