import type * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Package } from 'lucide-react';
import { Permission, formatNumber, humanizeEnum, relativeTimeFrom } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import type { OrderSummary, Paginated } from '@/lib/api-types';
import type { BookingSummary } from '@/lib/mobility-types';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/features/i18n';
import { BentoPanel, BentoRow, PanelLink } from '@/components/common/bento';
import { StatusBadge } from '@/components/common/status-badge';
import { LoadingState } from '@/components/common/states';

/**
 * The work waiting on a decision. A freight fleet works an order book and a
 * travel operator a booking sheet: the same place on the board, the same row.
 */

const ROWS = { activeOnly: true, pageSize: 6 } as const;

function WorkList({
  title,
  to,
  loading,
  loadingLabel,
  emptyLabel,
  children,
}: {
  title: string;
  to: string;
  loading: boolean;
  loadingLabel: string;
  emptyLabel: string;
  children: React.ReactNode[];
}) {
  const t = useT();
  return (
    <BentoPanel
      span={4}
      medium={6}
      title={title}
      actions={<PanelLink to={to}>{t('View all')}</PanelLink>}
    >
      {loading ? (
        <LoadingState label={loadingLabel} />
      ) : children.length === 0 ? (
        <p className="py-4 text-[15px] text-muted-foreground">{emptyLabel}</p>
      ) : (
        children
      )}
    </BentoPanel>
  );
}

export function OrdersPanel() {
  const { session } = useAuth();
  const t = useT();
  const organizationId = session?.organization?.id;
  const orders = useQuery({
    queryKey: ['orders', 'recent', organizationId],
    queryFn: () => api.get<Paginated<OrderSummary>>('/orders', ROWS),
    enabled: Boolean(organizationId),
  });

  return (
    <WorkList
      title={t('Orders needing action')}
      to="/orders"
      loading={orders.isLoading}
      loadingLabel={t('Loading orders…')}
      emptyLabel={t('No open orders right now.')}
    >
      {(orders.data?.items ?? []).map((order) => (
        <BentoRow
          key={order.id}
          to={`/orders/${order.id}`}
          icon={Package}
          title={`${order.materialName} · ${formatNumber(order.quantity)} ${humanizeEnum(order.unit).toLowerCase()}`}
          subtitle={`${order.reference}, ${order.customerName}`}
          trailing={<StatusBadge status={order.status} size="sm" />}
        />
      ))}
    </WorkList>
  );
}

export function BookingsPanel() {
  const { session, can } = useAuth();
  const t = useT();
  const organizationId = session?.organization?.id;
  const bookings = useQuery({
    queryKey: ['travel', 'bookings', 'provider', 'dashboard', organizationId],
    queryFn: () => api.get<Paginated<BookingSummary>>('/travel/me/bookings', ROWS),
    enabled: Boolean(organizationId) && can(Permission.BOOKINGS_READ),
  });

  return (
    <WorkList
      title={t('Bookings needing action')}
      to="/travel/provider/bookings"
      loading={bookings.isLoading}
      loadingLabel={t('Loading bookings…')}
      emptyLabel={t('No bookings need attention right now.')}
    >
      {(bookings.data?.items ?? []).map((booking) => (
        <BentoRow
          key={booking.id}
          to={`/travel/bookings/${booking.id}`}
          icon={CalendarDays}
          title={`${booking.packageTitle} · ${formatNumber(booking.passengers)} ${
            booking.passengers === 1 ? t('passenger') : t('passengers')
          }`}
          subtitle={`${booking.reference}, ${booking.contactName}, ${relativeTimeFrom(booking.startDate)}`}
          trailing={<StatusBadge status={booking.status} size="sm" />}
        />
      ))}
    </WorkList>
  );
}
