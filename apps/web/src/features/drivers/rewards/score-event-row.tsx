import { Gavel, MessageSquareWarning, Minus, Plus } from 'lucide-react';
import { humanizeEnum, relativeTimeFrom } from '@saarthi/shared';
import type { DriverScoreDetail } from '@/lib/api-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type ScoreEvent = DriverScoreDetail['recentEvents'][number];

const DISPUTE_LABEL = {
  PENDING: { text: 'Dispute under review', variant: 'warning' },
  ACCEPTED: { text: 'Dispute upheld', variant: 'success' },
  REJECTED: { text: 'Dispute rejected', variant: 'secondary' },
} as const;

/**
 * One line of "what changed the score", with the dispute that belongs to it.
 *
 * The driver sees a Dispute action on deductions they can still contest; a
 * manager sees Review on a dispute waiting for them. Neither sees the other's
 * action, because neither may take it.
 */
export function ScoreEventRow({
  event,
  canDispute,
  canDecide,
  onDispute,
  onDecide,
}: {
  event: ScoreEvent;
  canDispute: boolean;
  canDecide: boolean;
  onDispute: () => void;
  onDecide: () => void;
}) {
  const dispute = event.dispute;
  const label = dispute ? DISPUTE_LABEL[dispute.status] : null;

  return (
    <li className="flex items-start gap-3 py-2.5">
      <span
        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
          event.points >= 0 ? 'bg-success/12 text-success' : 'bg-destructive/12 text-destructive'
        }`}
      >
        {event.points >= 0 ? <Plus className="size-3" /> : <Minus className="size-3" />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm">{event.reason}</p>
        <p className="text-xs text-muted-foreground">
          {humanizeEnum(event.category)} · {relativeTimeFrom(event.createdAt)}
        </p>
        {label ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={label.variant} size="sm">
              {label.text}
            </Badge>
            {dispute?.decisionNote ? (
              <span className="text-xs text-muted-foreground">“{dispute.decisionNote}”</span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span
          className={`tabular text-sm font-medium ${
            event.points >= 0 ? 'text-success' : 'text-destructive'
          }`}
        >
          {event.points > 0 ? '+' : ''}
          {event.points}
        </span>
        {canDispute && event.disputable ? (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onDispute}>
            <MessageSquareWarning className="size-3.5" />
            <span>Dispute</span>
          </Button>
        ) : null}
        {canDecide && dispute?.status === 'PENDING' ? (
          <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={onDecide}>
            <Gavel className="size-3.5" />
            <span>Review</span>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
