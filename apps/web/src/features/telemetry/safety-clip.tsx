import * as React from 'react';
import { AlertTriangle, Clapperboard, Loader2, Play, RotateCw } from 'lucide-react';
import { EVENT_CLIP, SafetyClipStatus, humanizeEnum } from '@saarthi/shared';
import type { TelemetryAlertSummary } from '@/lib/mobility-types';
import { fetchMediaBlob } from '@/features/media/fetch-media';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/**
 * The road-camera clip around a harsh-driving alert.
 *
 * The cell says where the clip is (on its way, ready, or why there is none), and
 * the dialog plays it. The video is fetched with the session's token and played
 * from memory, so the footage never sits at a URL a forwarded link could open.
 */

function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Why there is no video, in the words a fleet manager would use. */
const MISSING: Record<string, { label: string; detail: string }> = {
  [SafetyClipStatus.UNAVAILABLE]: {
    label: 'No clip',
    detail: 'The camera had no footage for this moment.',
  },
  [SafetyClipStatus.EXPIRED]: { label: 'No answer', detail: 'The camera did not answer in time.' },
  [SafetyClipStatus.PURGED]: {
    label: 'Deleted',
    detail: 'Removed once it passed its retention period.',
  },
};

export function SafetyClipCell({
  alert,
  onWatch,
}: {
  alert: TelemetryAlertSummary;
  onWatch: (alert: TelemetryAlertSummary) => void;
}): React.ReactElement {
  const clip = alert.clip;
  if (!clip) return <span className="text-sm text-muted-foreground">-</span>;

  if (clip.status === SafetyClipStatus.UPLOADED) {
    return (
      <button
        type="button"
        onClick={() => onWatch(alert)}
        className={cn(
          'group inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-xs font-medium',
          'transition-all duration-200 hover:border-primary/40 hover:bg-primary/5 hover:shadow-sm',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
        aria-label={`Watch the clip of ${humanizeEnum(alert.type).toLowerCase()} on ${alert.vehicleRegistration}`}
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100">
          <Play className="size-3 translate-x-px fill-current" />
        </span>
        <span className="tabular-nums">
          {clip.durationMs ? `Watch ${formatDuration(clip.durationMs)}` : 'Watch'}
        </span>
      </button>
    );
  }

  if (clip.status === SafetyClipStatus.REQUESTED) {
    return (
      <Badge
        variant="info"
        size="sm"
        dot
        className="motion-safe:[&>span:first-child]:animate-pulse"
        title="The camera is sending the clip."
      >
        <span>Clip on its way</span>
      </Badge>
    );
  }

  const missing = MISSING[clip.status];
  return (
    <Badge variant="muted" size="sm" title={clip.reason ?? missing?.detail}>
      <span>{missing?.label ?? humanizeEnum(clip.status)}</span>
    </Badge>
  );
}

type Playback =
  | { state: 'loading' }
  | { state: 'ready'; url: string; alertId: string }
  | { state: 'failed'; alertId: string };

/** Fetch the clip into memory and hand back a URL the video element can play. */
function useClipVideo(alertId: string | null, attempt: number): Playback {
  const [playback, setPlayback] = React.useState<Playback>({ state: 'loading' });

  React.useEffect(() => {
    if (!alertId) return undefined;
    const controller = new AbortController();
    let created: string | null = null;
    setPlayback({ state: 'loading' });

    fetchMediaBlob(`/telemetry/alerts/${alertId}/clip`, { signal: controller.signal })
      .then((blob) => {
        created = URL.createObjectURL(blob);
        setPlayback({ state: 'ready', url: created, alertId });
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== 'AbortError') setPlayback({ state: 'failed', alertId });
      });

    return () => {
      controller.abort();
      // A clip is megabytes; holding every one watched until the tab closes adds up.
      if (created) URL.revokeObjectURL(created);
    };
  }, [alertId, attempt]);

  // Until the effect catches up, another alert's (already released) video is not this one's.
  return playback.state !== 'loading' && playback.alertId !== alertId
    ? { state: 'loading' }
    : playback;
}

export function SafetyClipDialog({
  alert,
  onClose,
}: {
  alert: TelemetryAlertSummary | null;
  onClose: () => void;
}): React.ReactElement {
  const [attempt, setAttempt] = React.useState(0);
  const playback = useClipVideo(alert?.id ?? null, attempt);

  return (
    <Dialog open={alert !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0 sm:p-0 [&>button:last-child]:bg-slate-950/60 [&>button:last-child]:text-white [&>button:last-child]:hover:bg-slate-950/80">
        {alert ? (
          <>
            <div className="relative aspect-video w-full bg-slate-950">
              {playback.state === 'ready' ? (
                <video
                  key={playback.url}
                  src={playback.url}
                  className="size-full object-contain"
                  controls
                  autoPlay
                  muted
                  playsInline
                  aria-label={`Road camera, ${EVENT_CLIP.beforeSeconds} seconds either side of the event`}
                />
              ) : playback.state === 'loading' ? (
                <div className="flex size-full flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="size-6 motion-safe:animate-spin" />
                  <span className="text-xs">Loading the clip</span>
                </div>
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center text-slate-300">
                  <AlertTriangle className="size-6 text-warning" />
                  <span className="text-sm">The clip could not be loaded.</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setAttempt((n) => n + 1)}
                  >
                    <RotateCw className="size-3.5" />
                    <span>Try again</span>
                  </Button>
                </div>
              )}
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-slate-950/70 px-2.5 py-1 text-2xs font-medium uppercase tracking-wider text-white backdrop-blur-sm">
                <Clapperboard className="size-3" />
                <span>{alert.vehicleRegistration}</span>
              </div>
            </div>

            <div className="space-y-3 p-5 sm:p-6">
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>{humanizeEnum(alert.type)}</span>
                  <Badge
                    variant={alert.severity === 'CRITICAL' ? 'destructive' : 'warning'}
                    size="sm"
                  >
                    {alert.severity.toLowerCase()}
                  </Badge>
                </DialogTitle>
                <DialogDescription>{alert.message}</DialogDescription>
              </DialogHeader>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-2xs uppercase tracking-wider text-muted-foreground">
                    Driver
                  </dt>
                  <dd className="truncate">{alert.driverName ?? 'Not signed on'}</dd>
                </div>
                <div>
                  <dt className="text-2xs uppercase tracking-wider text-muted-foreground">When</dt>
                  <dd className="tabular-nums">
                    {new Date(alert.occurredAt).toLocaleString('en-IN')}
                  </dd>
                </div>
                <div>
                  <dt className="text-2xs uppercase tracking-wider text-muted-foreground">
                    Window
                  </dt>
                  <dd>
                    {`${EVENT_CLIP.beforeSeconds} s before, ${EVENT_CLIP.afterSeconds} s after`}
                  </dd>
                </div>
              </dl>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
