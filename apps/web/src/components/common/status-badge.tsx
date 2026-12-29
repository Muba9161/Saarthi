import type * as React from 'react';
import { CircleCheck, Clock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { humanizeEnum } from '@saarthi/shared';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * A single place that decides what colour every operational status is, so the
 * fleet board, the map, the tables and the driver app never disagree about
 * what "ON_TRIP" looks like.
 */

type Variant = NonNullable<BadgeProps['variant']>;

const STATUS_VARIANTS: Record<string, Variant> = {
  // Trucks
  AVAILABLE: 'success',
  ASSIGNED: 'info',
  ON_TRIP: 'default',
  LOADING: 'info',
  UNLOADING: 'info',
  IDLE: 'muted',
  MAINTENANCE: 'warning',
  OFFLINE: 'muted',
  EMERGENCY: 'destructive',
  SUSPENDED: 'destructive',

  // Trips
  DRAFT: 'muted',
  STARTED: 'default',
  IN_TRANSIT: 'default',
  DELAYED: 'warning',
  ARRIVED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'muted',

  // Orders
  REQUESTED: 'info',
  QUOTED: 'accent',
  CONFIRMED: 'info',
  PICKUP: 'info',
  DELIVERED: 'success',
  FAILED: 'destructive',

  // Requirements & bids. REJECTED, EXPIRED, CANCELLED and COMPLETED are shared
  // with the statuses above and deliberately not restated.
  OPEN: 'info',
  BIDDING: 'accent',
  PARTIALLY_AWARDED: 'warning',
  AWARDED: 'success',
  FULFILLED: 'success',
  OFFERED: 'info',
  SHORTLISTED: 'accent',
  ACCEPTED: 'success',
  WITHDRAWN: 'muted',

  // Verification & documents
  PENDING: 'muted',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'info',
  VERIFIED: 'success',
  REJECTED: 'destructive',
  EXPIRED: 'destructive',
  PENDING_VERIFICATION: 'warning',
  EXPIRING_SOON: 'warning',
  VALID: 'success',
  NO_EXPIRY: 'muted',

  // Identity checks (Aadhaar, PAN, Voter ID, GSTIN). VERIFIED and REJECTED are
  // shared with the statuses above and deliberately not restated.
  //
  // MISMATCH is destructive rather than a warning on purpose: it means the
  // number is real and belongs to somebody else, which is a worse answer than
  // NOT_FOUND, not a softer one.
  MISMATCH: 'destructive',
  NOT_FOUND: 'destructive',
  INVALID_FORMAT: 'destructive',
  UNCONFIRMED: 'warning',

  // SOS
  TRIGGERED: 'destructive',
  BROADCASTING: 'destructive',
  ACKNOWLEDGED: 'warning',
  HELP_ASSIGNED: 'warning',
  ASSISTANCE_ARRIVED: 'info',
  RESOLVED: 'success',
  NOTIFIED: 'info',
  DECLINED: 'muted',

  // Drivers
  OFF_DUTY: 'muted',
  ON_LEAVE: 'muted',

  // Maintenance
  SCHEDULED: 'info',
  IN_PROGRESS: 'warning',

  // Materials / subscriptions
  ACTIVE: 'success',
  INACTIVE: 'muted',
  OUT_OF_STOCK: 'warning',
  TRIALING: 'info',
  PAST_DUE: 'warning',

  // Sales leads. NEW, CANCELLED, PENDING and ACTIVE are shared with the
  // statuses above and deliberately not restated.
  CONTACTED: 'info',
  DEMO_SCHEDULED: 'info',
  DEMO_COMPLETED: 'accent',
  INTERESTED: 'accent',
  SIGNUP_PENDING: 'warning',
  PAYMENT_PENDING: 'warning',
  SUBSCRIBED: 'success',
  TRACKER_PENDING: 'warning',
  ONBOARDING: 'info',
  ACTIVATED: 'success',
  LOST: 'muted',
  DISQUALIFIED: 'muted',

  // Referral attribution
  CAPTURED: 'muted',
  ATTRIBUTED: 'info',
  CONVERTED: 'success',
  REVOKED: 'destructive',

  // Refer & Earn. Separate values from the Saarthi Rahi attribution above, so the
  // two programs can never be read as one.
  SIGNED_UP: 'info',
  QUALIFIED: 'success',

  // Wallet. A held reward is not money yet, so it is a warning rather than a
  // success; a cash-out's FAILED shares the colour above.
  HELD: 'warning',
  VOID: 'muted',
  PROCESSING: 'info',
  PAID: 'success',

  /*
   * Tracker custody.
   *
   * `LOST` is deliberately absent. It is a value of both `SalesLeadStatus` and
   * `TrackerHandoverStatus`, and the two want opposite colours — a lost
   * prospect is an ordinary outcome, a written-off tracker is not. This map is
   * keyed by the bare string, so it cannot serve both; the lead meaning wins
   * above because it is far the commoner, and the tracker screen states a
   * written-off unit in its own words rather than through a badge.
   */
  ASSIGNED_TO_SALESMAN: 'info',
  HANDED_TO_CUSTOMER: 'accent',
  INSTALLED: 'success',
  RETURNED: 'muted',
};

const TEXT_COLOURS: Record<Variant, string> = {
  default: 'text-primary',
  secondary: 'text-muted-foreground',
  outline: 'text-foreground',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-info',
  muted: 'text-muted-foreground',
  accent: 'text-accent',
};

/** What stands before a status, so it never rests on colour alone. */
const NOTE_ICONS: Partial<Record<Variant, LucideIcon>> = {
  success: CircleCheck,
  warning: Clock,
  destructive: TriangleAlert,
};

/** How something stands, as coloured words with an icon: "7 days left", "On time". */
export function StatusNote({
  tone,
  icon: Icon = NOTE_ICONS[tone],
  small = false,
  className,
  children,
}: {
  tone: Variant;
  /** Pass null where the words sit in a list too narrow for one. */
  icon?: LucideIcon | null;
  small?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap font-semibold',
        small ? 'text-[13px]' : 'text-sm',
        TEXT_COLOURS[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** The condition of a thing: a vehicle is on trip, a document has expired. */
export function StatusBadge({
  status,
  className,
  size,
  dot = true,
}: {
  status: string | null | undefined;
  className?: string;
  size?: 'default' | 'sm' | 'lg';
  /**
   * The icon in front. Pass false where the status already sits in a column
   * whose heading says "Status".
   */
  dot?: boolean;
}) {
  if (!status) return <span className="text-muted-foreground">-</span>;

  const pulses = status === 'TRIGGERED' || status === 'BROADCASTING' || status === 'EMERGENCY';

  return (
    <StatusNote
      tone={STATUS_VARIANTS[status] ?? 'secondary'}
      small={size === 'sm'}
      className={cn(pulses && 'animate-pulse', className)}
      {...(dot ? {} : { icon: null })}
    >
      {humanizeEnum(status)}
    </StatusNote>
  );
}

/**
 * The status's colour as a text class, for places that state a status in a
 * sentence or a meta line rather than as a pill. Same map as the badge, so the
 * two can never disagree.
 */
export function statusTextClass(status: string | null | undefined): string {
  return TEXT_COLOURS[(status && STATUS_VARIANTS[status]) || 'secondary'];
}

/** Coloured dot for dense tables where a full badge is too heavy. */
export function StatusDot({ status, className }: { status: string; className?: string }) {
  const variant = STATUS_VARIANTS[status] ?? 'secondary';
  const colours: Record<Variant, string> = {
    default: 'bg-primary',
    secondary: 'bg-secondary-foreground',
    outline: 'bg-foreground',
    success: 'bg-success',
    warning: 'bg-warning',
    destructive: 'bg-destructive',
    info: 'bg-info',
    muted: 'bg-muted-foreground',
    accent: 'bg-accent',
  };

  return (
    <span
      className={cn('inline-block size-2 shrink-0 rounded-full', colours[variant], className)}
      title={humanizeEnum(status)}
      aria-label={humanizeEnum(status)}
    />
  );
}

export function ScoreBadge({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) {
    return <span className="text-muted-foreground">-</span>;
  }
  const variant: Variant =
    score >= 90 ? 'success' : score >= 75 ? 'info' : score >= 60 ? 'warning' : 'destructive';

  return (
    <Badge variant={variant} className="tabular">
      {score}
    </Badge>
  );
}
