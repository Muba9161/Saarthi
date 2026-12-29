import { useQuery } from '@tanstack/react-query';
import { CircleCheck, FileText } from 'lucide-react';
import { Permission } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import type { DashboardMetrics, DocumentSummary } from '@/lib/api-types';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/features/i18n';
import { BentoPanel, BentoRow } from '@/components/common/bento';
import { StatusNote } from '@/components/common/status-badge';
import { attentionItems } from './attention';

const PAPERS_SHOWN = 5;

/** How long a paper has left, or that it has none. */
function TimeLeft({ document }: { document: DocumentSummary }) {
  const t = useT();
  const days = document.daysRemaining;

  if (document.validity === 'EXPIRED' || (days !== null && days < 0)) {
    return <StatusNote tone="destructive">{t('Expired')}</StatusNote>;
  }
  if (days === null) return null;
  return (
    <StatusNote tone="warning">
      {days === 0
        ? t('Last day today')
        : days === 1
          ? t('1 day left')
          : `${days} ${t('days left')}`}
    </StatusNote>
  );
}

/**
 * Everything that wants a person today, in one column: the counted alerts,
 * each one click from its fix, then the papers by name, because a name and a
 * date are what turn "4 documents" into a morning's work.
 */
export function NeedsYouNow({
  metrics,
  wide,
}: {
  metrics: DashboardMetrics | undefined;
  /** Beside no map, it takes the whole row. */
  wide: boolean;
}) {
  const { session, can } = useAuth();
  const t = useT();
  const organizationId = session?.organization?.id;

  const expiring = useQuery({
    queryKey: ['documents', 'expiring', organizationId],
    queryFn: () => api.get<DocumentSummary[]>('/documents/expiring', { withinDays: 30 }),
    enabled: Boolean(organizationId) && can(Permission.DOCUMENTS_READ),
  });

  const attention = metrics ? attentionItems(metrics) : [];
  const papers = expiring.data ?? [];

  return (
    <BentoPanel
      span={wide ? 12 : 4}
      medium={12}
      title={t('Needs you now')}
      // As tall as the map beside it; a longer list scrolls.
      className="min-[1241px]:h-0 min-[1241px]:min-h-full"
    >
      {attention.length === 0 && papers.length === 0 ? (
        <BentoRow
          icon={CircleCheck}
          tone="success"
          title={t('Nothing needs attention')}
          subtitle={t('No open incident, no lapsed paper, no overdue work.')}
        />
      ) : null}

      {attention.map((item) => (
        <BentoRow
          key={item.to}
          to={item.to}
          icon={item.icon}
          tone={item.tone}
          title={item.title}
          subtitle={t(item.detail)}
        />
      ))}

      {papers.length > 0 ? (
        <>
          <h3 className="pb-1 pt-3.5 text-sm font-semibold text-muted-foreground">
            {t('Papers coming due')}
          </h3>
          {papers.slice(0, PAPERS_SHOWN).map((document) => (
            <BentoRow
              key={document.id}
              to="/fleet/documents"
              icon={FileText}
              tone={document.validity === 'EXPIRED' ? 'destructive' : 'warning'}
              title={document.documentTypeLabel}
              subtitle={document.ownerLabel ?? document.title ?? document.fileName}
              trailing={<TimeLeft document={document} />}
            />
          ))}
        </>
      ) : null}
    </BentoPanel>
  );
}
