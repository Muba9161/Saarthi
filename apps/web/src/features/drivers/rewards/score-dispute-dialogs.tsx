import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api-client';
import type { DriverScoreDetail } from '@/lib/api-types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type ScoreEvent = DriverScoreDetail['recentEvents'][number];

const REASON_MIN = 10;
const NOTE_MIN = 5;

/** The measured deduction under discussion, quoted exactly as it was recorded. */
function QuotedEvent({ event }: { event: ScoreEvent }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border bg-muted/40 p-3">
      <p className="text-sm">{event.reason}</p>
      <span className="tabular shrink-0 text-sm font-semibold text-destructive">
        {event.points}
      </span>
    </div>
  );
}

/** A driver contesting one of their own deductions. */
export function RaiseDisputeDialog({
  event,
  driverId,
  onOpenChange,
}: {
  event: ScoreEvent | null;
  driverId: string;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = React.useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post(`/drivers/${driverId}/score/disputes`, { scoreEventId: event?.id, reason }),
    onSuccess: () => {
      toast.success('Dispute sent', {
        description: 'Your fleet manager will review it. You will be told the outcome.',
      });
      void queryClient.invalidateQueries({ queryKey: ['driver', driverId] });
      setReason('');
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error('Could not send the dispute', { description: errorMessage(error) }),
  });

  return (
    <Dialog open={event !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dispute this deduction</DialogTitle>
          <DialogDescription>
            Explain what really happened. If your manager agrees, the points come back.
          </DialogDescription>
        </DialogHeader>

        {event ? <QuotedEvent event={event} /> : null}

        <div className="space-y-1.5">
          <Label htmlFor="dispute-reason" required>
            What happened
          </Label>
          <Textarea
            id="dispute-reason"
            value={reason}
            onChange={(change) => setReason(change.target.value)}
            placeholder="For example: an animal ran onto the road and I braked to avoid it."
            rows={4}
            maxLength={500}
          />
          <p className="text-xs text-muted-foreground">
            {reason.trim().length < REASON_MIN ? (
              <span>At least {REASON_MIN} characters.</span>
            ) : (
              <span className="tabular">{500 - reason.length} characters left</span>
            )}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={reason.trim().length < REASON_MIN}
            loading={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            Send dispute
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A fleet manager answering a pending dispute. */
export function DecideDisputeDialog({
  event,
  driverId,
  onOpenChange,
}: {
  event: ScoreEvent | null;
  driverId: string;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = React.useState('');
  const dispute = event?.dispute ?? null;

  const mutation = useMutation({
    mutationFn: (decision: 'ACCEPTED' | 'REJECTED') =>
      api.post(`/drivers/score-disputes/${dispute?.id}/decision`, {
        decision,
        note: note.trim() || undefined,
      }),
    onSuccess: (_result, decision) => {
      toast.success(decision === 'ACCEPTED' ? 'Dispute upheld' : 'Dispute rejected', {
        description:
          decision === 'ACCEPTED'
            ? 'The points are back on the driver’s score.'
            : 'The driver has been told why.',
      });
      void queryClient.invalidateQueries({ queryKey: ['driver', driverId] });
      setNote('');
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error('Could not decide the dispute', { description: errorMessage(error) }),
  });

  return (
    <Dialog open={event !== null && dispute !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Review dispute</DialogTitle>
          <DialogDescription>
            Upholding returns the points. Rejecting keeps the deduction and tells the driver why.
          </DialogDescription>
        </DialogHeader>

        {event ? <QuotedEvent event={event} /> : null}

        {dispute ? (
          <div className="space-y-1 rounded-xl border-l-2 border-primary bg-primary/5 p-3">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
              The driver says
            </p>
            <p className="text-sm">{dispute.reason}</p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="dispute-note">Note to the driver</Label>
          <Textarea
            id="dispute-note"
            value={note}
            onChange={(change) => setNote(change.target.value)}
            placeholder="Needed when rejecting. For example: the dashcam shows a clear road."
            rows={3}
            maxLength={500}
          />
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            disabled={note.trim().length < NOTE_MIN || mutation.isPending}
            onClick={() => mutation.mutate('REJECTED')}
          >
            Reject
          </Button>
          <Button
            loading={mutation.isPending && mutation.variables === 'ACCEPTED'}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate('ACCEPTED')}
          >
            Uphold and return points
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
