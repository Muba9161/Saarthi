import * as React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AnimatedNumber, Stagger, StaggerItem } from '@/components/motion';
import { SectionHeader } from '@/components/common/page-header';
import { MiniChart, hasPlottableData, type MiniChartSpec } from '@/components/common/mini-chart';
import { cn } from '@/lib/utils';

/**
 * The dashboard grid.
 *
 * Twelve columns, so a tile claims the area its content deserves: the live map
 * is worth two thirds of the board, a queue of things needing attention a
 * narrow column beside it. Twelve columns rather than a masonry library: an
 * operator needs the same tile in the same place every morning, and measured
 * reflow is what makes a board feel unstable while it loads.
 *
 * On a phone every tile takes the full width, in source order, which is the
 * order of importance.
 */
export function BentoGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('grid grid-cols-12 content-start gap-3.5', className)}>{children}</div>;
}

/** How much of the twelve columns a tile claims on a wide screen. */
type Span = 3 | 4 | 5 | 6 | 8 | 9 | 12;

const COL: Record<Span, string> = {
  3: 'lg:col-span-3',
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  8: 'lg:col-span-8',
  9: 'lg:col-span-9',
  12: 'lg:col-span-12',
};

/** The same spans, waiting for a screen wide enough for three panels in a row. */
const WIDE_COL: Record<Span, string> = {
  3: 'min-[1241px]:col-span-3',
  4: 'min-[1241px]:col-span-4',
  5: 'min-[1241px]:col-span-5',
  6: 'min-[1241px]:col-span-6',
  8: 'min-[1241px]:col-span-8',
  9: 'min-[1241px]:col-span-9',
  12: '',
};

const ROW: Record<number, string> = {
  1: '',
  2: 'lg:row-span-2',
  3: 'lg:row-span-3',
};

interface TilePlace {
  span?: Span;
  /**
   * What it claims on a tablet or a small laptop, where `span` would be too
   * narrow. Without it, `span` applies from 1024px.
   */
  medium?: 6 | 12;
  rows?: 1 | 2 | 3;
  className?: string;
}

/**
 * A cell in the grid.
 *
 * `plain` skips the surface, for a tile that already brings its own panel.
 * Wrapping one in another card gives it a double edge.
 */
export function BentoTile({
  span = 6,
  medium,
  rows = 1,
  plain = false,
  className,
  children,
}: TilePlace & { plain?: boolean; children: React.ReactNode }) {
  const position = cn(
    'col-span-12 min-w-0',
    medium === 6 && 'min-[761px]:col-span-6',
    medium ? WIDE_COL[span] : COL[span],
    ROW[rows],
  );

  if (plain) return <div className={cn(position, className)}>{children}</div>;

  return (
    <Card variant="glass" className={cn(position, 'flex flex-col overflow-hidden', className)}>
      {children}
    </Card>
  );
}

/** The line a panel opens with: what it is, and the way to all of it. */
export function PanelHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 px-[18px] py-2">
      <SectionHeader
        className="w-full items-center"
        title={title}
        {...(description ? { description } : {})}
        {...(actions ? { actions } : {})}
      />
    </div>
  );
}

/** "View all", "Open live map": the way out of a panel. */
export function PanelLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

/**
 * A titled panel inside a tile, the common case.
 *
 * The header keeps its own padding and the body scrolls, so a tile given a
 * height shows a long list without pushing the grid taller.
 */
export function BentoPanel({
  title,
  description,
  actions,
  bodyClassName,
  children,
  ...place
}: TilePlace & {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <BentoTile {...place}>
      <PanelHeader title={title} description={description} actions={actions} />
      <div className={cn('min-h-0 flex-1 overflow-y-auto px-[18px] pb-[18px]', bodyClassName)}>
        {children}
      </div>
    </BentoTile>
  );
}

/**
 * How many figures sit across the strip: two on anything up to a small laptop,
 * then the count asked for. A cell holds a label, a figure and a line, and
 * below about 240px those stop fitting side by side.
 */
const METRIC_COLUMNS: Record<2 | 3 | 4, string> = {
  2: '',
  3: 'min-[1241px]:grid-cols-3',
  4: 'min-[1241px]:grid-cols-4',
};

/**
 * One tile holding a band of figures, divided by hairlines.
 *
 * The negative margins are what let a ragged final row work: every cell draws a
 * right and bottom hairline, and the grid is pulled one pixel past the tile's
 * clipped edge so the outermost of those lines lands outside it.
 *
 * Keep this at `span={12}`: the cell count comes from the screen's width, so a
 * narrower tile would be told to draw more columns than it has room for.
 */
export function BentoMetrics({
  span = 12,
  columns = 4,
  delay = 0,
  className,
  children,
}: {
  span?: Span;
  columns?: 2 | 3 | 4;
  /** Stagger offset, so a second strip does not animate in step with the first. */
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <BentoTile span={span} className={className}>
      <Stagger
        delay={delay}
        className={cn(
          '-mb-px -mr-px grid flex-1 grid-cols-1 min-[301px]:grid-cols-2',
          METRIC_COLUMNS[columns],
          '[&>*]:min-w-0 [&>*]:border-b [&>*]:border-r [&>*]:border-border',
        )}
      >
        {children}
      </Stagger>
    </BentoTile>
  );
}

/** A figure inside a `BentoMetrics` tile, with the fortnight behind it. */
export function BentoMetric({
  label,
  icon: Icon,
  value,
  numericValue,
  format,
  hint,
  chart,
  trend,
  tone = 'default',
  live,
  onClick,
}: {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** Drawn as it is when `numericValue` is not supplied. */
  value?: React.ReactNode;
  /** Supply this (with `format`) to animate the figure. */
  numericValue?: number;
  format?: (value: number) => string;
  hint?: React.ReactNode;
  /**
   * Never synthesised: the series comes from the same answer as the figure, so
   * the line and the number cannot disagree.
   */
  chart?: MiniChartSpec;
  /** Percentage change against the comparison period. */
  trend?: { value: number; label: string };
  tone?: 'default' | 'success' | 'warning' | 'destructive' | 'info' | 'accent';
  /** Shows a pulsing dot: the figure is updating in real time. */
  live?: boolean;
  onClick?: () => void;
}) {
  const Cell = onClick ? 'button' : 'div';

  return (
    <StaggerItem className="h-full">
      <Cell
        {...(onClick ? { type: 'button' as const, onClick } : {})}
        className={cn(
          'flex h-full w-full flex-col justify-between gap-1 bg-card p-3.5 text-left text-[15px] min-[521px]:px-[18px] min-[521px]:py-4',
          onClick && 'transition-colors duration-200 hover:bg-secondary',
          'focus-visible:ring-inset focus-visible:ring-offset-0',
        )}
      >
        <span className="flex items-center gap-2 font-medium leading-normal text-muted-foreground">
          {Icon ? <Icon className="size-[17px] shrink-0" /> : null}
          {label}
          {live ? <span className="live-dot" aria-label="Updating live" /> : null}
        </span>
        <span className="flex w-full items-end justify-between gap-2.5 max-[520px]:flex-col max-[520px]:items-start max-[520px]:gap-1">
          <span
            className={cn(
              'tabular min-w-0 whitespace-nowrap text-[clamp(24px,2vw,32px)] font-bold leading-[1.15] tracking-[-0.05em]',
              METRIC_TONES[tone],
            )}
          >
            {numericValue !== undefined ? (
              <AnimatedNumber value={numericValue} {...(format ? { format } : {})} />
            ) : (
              value
            )}
          </span>
          {chart && hasPlottableData(chart) ? (
            <span className="shrink-0 max-[520px]:w-full">
              <MiniChart spec={chart} tone="default" />
            </span>
          ) : null}
        </span>
        <span className="block min-h-[21px] text-sm text-muted-foreground">
          {hint}
          {trend ? (
            <span
              className={cn(
                'ml-2 font-semibold',
                Math.abs(trend.value) < 0.5
                  ? 'text-muted-foreground'
                  : trend.value > 0
                    ? 'text-success'
                    : 'text-destructive',
              )}
            >
              {trend.value > 0 ? '+' : ''}
              {trend.value.toFixed(Math.abs(trend.value) < 10 ? 1 : 0)}% {trend.label}
            </span>
          ) : null}
        </span>
      </Cell>
    </StaggerItem>
  );
}

const METRIC_TONES = {
  default: '',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-info',
  accent: 'text-accent',
} as const;

/**
 * The board's opening tile: what this account is here to do, and the control
 * that starts it.
 *
 * A brand wash rather than a neutral panel, because it is the only tile on the
 * board that is an invitation rather than a reading, and an operator should be
 * able to find it without reading it. Everything it holds is optional — a board
 * with nothing to look up simply renders its action.
 */
export function BentoHero({
  span = 4,
  eyebrow,
  title,
  description,
  lookup,
  action,
  footer,
  className,
}: {
  span?: Span;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /**
   * A reference field.
   *
   * Present only where the account has something to look up: no board here
   * shows a search box over an endpoint that cannot answer it.
   */
  lookup?: {
    placeholder: string;
    /** Accessible name for the field — the tile's heading is not a label. */
    label: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    pending?: boolean;
    /** Matches, or a line saying there were none. Rendered under the field. */
    results?: React.ReactNode;
  };
  action?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <BentoTile span={span} plain className={className}>
      <Card variant="gradient" className="flex h-full flex-col gap-4 p-[18px]">
        <div className="space-y-1.5">
          {eyebrow ? <p className="section-label">{eyebrow}</p> : null}
          <h2 className="text-xl font-bold tracking-[-0.03em]">{title}</h2>
          {description ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>

        {lookup ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              lookup.onSubmit();
            }}
          >
            {/*
              The submit sits inside the field rather than beside it. A hero is
              a third of the board, which at a laptop width is about 220px: a
              44px control taken off the side of that leaves a field too short
              to show a reference number while it is being typed.
            */}
            <div className="relative">
              <Input
                aria-label={lookup.label}
                placeholder={lookup.placeholder}
                value={lookup.value}
                onChange={(event) => lookup.onChange(event.target.value)}
                className="h-12 pl-4 pr-14"
              />
              <Button
                type="submit"
                size="icon"
                className="absolute right-1 top-1 size-10"
                loading={lookup.pending ?? false}
                disabled={lookup.value.trim().length === 0}
                aria-label={lookup.label}
              >
                <ArrowRight className="size-4" />
              </Button>
            </div>
            {lookup.results}
          </form>
        ) : null}

        {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
        {footer ? <div className="mt-auto pt-1">{footer}</div> : null}
      </Card>
    </BentoTile>
  );
}

const ROW_TONES = {
  default: 'text-muted-foreground',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-info',
  accent: 'text-accent',
  muted: 'text-muted-foreground',
} as const;

/**
 * A line in a panel's list: what it is about, what it says, and where it
 * stands. Borderless, because the only edge drawn on a board is the panel's
 * own; the row lights up under the pointer, past the panel's text on each side.
 */
export function BentoRow({
  to,
  onClick,
  icon: Icon,
  tone = 'default',
  title,
  subtitle,
  trailing,
  className,
}: {
  /** Renders the row as a link. Takes precedence over `onClick`. */
  to?: string;
  onClick?: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof ROW_TONES;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Status, figure or both: whatever the row is answering. */
  trailing?: React.ReactNode;
  className?: string;
}) {
  const inner = (
    <>
      {Icon ? (
        <span className={cn('grid size-10 place-items-center bg-secondary', ROW_TONES[tone])}>
          <Icon className="size-5" />
        </span>
      ) : null}
      <span className="min-w-0 text-left">
        <span className="block text-[15px] font-semibold leading-[1.3] [overflow-wrap:anywhere]">
          {title}
        </span>
        {subtitle ? (
          <span className="mt-0.5 block text-sm leading-[1.35] text-muted-foreground [overflow-wrap:anywhere]">
            {subtitle}
          </span>
        ) : null}
      </span>
      {trailing ? (
        <span
          className={cn(
            'flex items-center gap-2 text-right',
            Icon && 'max-[520px]:col-start-2 max-[520px]:-mt-1',
          )}
        >
          {trailing}
        </span>
      ) : null}
    </>
  );

  const shell = cn(
    '-mx-3 grid w-[calc(100%+1.5rem)] items-center gap-3 px-3 py-2.5 transition-colors duration-200',
    Icon ? 'grid-cols-[40px_1fr_auto] max-[520px]:grid-cols-[40px_1fr]' : 'grid-cols-[1fr_auto]',
    to !== undefined || onClick !== undefined
      ? 'hover:bg-secondary focus-visible:ring-inset focus-visible:ring-offset-0'
      : undefined,
    className,
  );

  if (to !== undefined) {
    return (
      <Link to={to} className={shell}>
        {inner}
      </Link>
    );
  }
  if (onClick !== undefined) {
    return (
      <button type="button" onClick={onClick} className={shell}>
        {inner}
      </button>
    );
  }
  return <div className={shell}>{inner}</div>;
}
