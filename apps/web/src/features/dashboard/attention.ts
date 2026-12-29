import { CalendarDays, Clock, FileText, LifeBuoy, Wrench, type LucideIcon } from 'lucide-react';
import type { DashboardMetrics } from '@/lib/api-types';

export interface AttentionItem {
  tone: 'destructive' | 'warning';
  icon: LucideIcon;
  title: string;
  /** English source text, translated where it is drawn. */
  detail: string;
  to: string;
}

const counted = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/**
 * What needs a person today, worst first, each a link to the screen that fixes
 * it. An unanswered booking outranks a late trip: the trip is at least under way.
 */
export function attentionItems(metrics: DashboardMetrics): AttentionItem[] {
  const { safety, compliance, travel, trips } = metrics;

  const candidates: (AttentionItem & { count: number })[] = [
    {
      count: safety.activeSosIncidents,
      tone: 'destructive',
      icon: LifeBuoy,
      title: counted(safety.activeSosIncidents, 'active SOS incident'),
      detail: 'Someone is waiting on a response right now',
      to: '/sos',
    },
    {
      count: compliance.documentsExpired,
      tone: 'destructive',
      icon: FileText,
      title: counted(compliance.documentsExpired, 'expired document'),
      detail: 'A vehicle on the road against a lapsed paper is a stopped vehicle',
      to: '/fleet/documents',
    },
    {
      count: compliance.maintenanceOverdue,
      tone: 'destructive',
      icon: Wrench,
      title: `${counted(compliance.maintenanceOverdue, 'maintenance job')} overdue`,
      detail: 'Past the due date on the service schedule',
      to: '/fleet/maintenance',
    },
    {
      count: travel?.awaitingConfirmation ?? 0,
      tone: 'warning',
      icon: CalendarDays,
      title: `${counted(travel?.awaitingConfirmation ?? 0, 'booking')} awaiting confirmation`,
      detail: 'A customer has asked and not yet been answered',
      to: '/travel/provider/bookings',
    },
    {
      count: trips.delayed,
      tone: 'warning',
      icon: Clock,
      title: `${counted(trips.delayed, 'trip')} running late`,
      detail: 'Behind the planned arrival',
      to: '/trips?activeOnly=true',
    },
    {
      count: compliance.documentsExpiringSoon,
      tone: 'warning',
      icon: FileText,
      title: `${counted(compliance.documentsExpiringSoon, 'document')} expiring within 30 days`,
      detail: 'Renew before the vehicle is grounded',
      to: '/fleet/documents?filter=expiring',
    },
  ];

  return candidates.flatMap(({ count, ...item }) => (count > 0 ? [item] : []));
}
