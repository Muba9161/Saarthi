import * as React from 'react';
import { Check, Truck } from 'lucide-react';
import { animate, useMotionValue, useTransform } from 'framer-motion';
import { CLEAN_STREAK_MILESTONES, type StreakProgress } from '@saarthi/shared';
import { AnimatedNumber, EASE, motion, useReducedMotion } from '@/components/motion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * The clean-driving streak, drawn as the road it was earned on.
 *
 * Milestones are stops along a route. The travelled stretch draws itself to
 * where the driver stands today, a vehicle rides to the end of it, and each stop
 * it passes lights up. The streak is a journey, so it is shown as one.
 */

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 160;
const ROAD = 'M 30 110 C 180 45, 300 150, 480 100 S 780 45, 970 90';
/** Where each milestone sits along the road, as a fraction of its length. */
const STOP_AT = CLEAN_STREAK_MILESTONES.map(
  (_, index) => 0.1 + (0.82 * index) / Math.max(1, CLEAN_STREAK_MILESTONES.length - 1),
);

/** The road fraction for a streak: linear between the stops either side. */
function fractionFor(streak: number): number {
  if (streak <= 0) return 0;
  let previousCount = 0;
  let previousAt = 0;
  for (let index = 0; index < CLEAN_STREAK_MILESTONES.length; index += 1) {
    const count = CLEAN_STREAK_MILESTONES[index]!;
    const at = STOP_AT[index]!;
    if (streak <= count) {
      return previousAt + ((streak - previousCount) / (count - previousCount)) * (at - previousAt);
    }
    previousCount = count;
    previousAt = at;
  }
  return 1;
}

interface Point {
  x: number;
  y: number;
}

export function StreakRoad({ streak }: { streak: StreakProgress }) {
  const reduced = useReducedMotion();
  const pathRef = React.useRef<SVGPathElement>(null);
  const [length, setLength] = React.useState(0);
  const [stops, setStops] = React.useState<Point[]>([]);
  const target = fractionFor(streak.current);
  const travelled = useMotionValue(reduced ? target : 0);

  // Measure the road once it is in the document; every position derives from it.
  React.useLayoutEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const total = path.getTotalLength();
    setLength(total);
    setStops(STOP_AT.map((at) => path.getPointAtLength(total * at)));
  }, []);

  React.useEffect(() => {
    if (reduced) {
      travelled.set(target);
      return;
    }
    const controls = animate(travelled, target, { duration: 1.6, delay: 0.25, ease: EASE });
    return () => controls.stop();
  }, [reduced, target, travelled]);

  const vehicleX = useTransform(travelled, (fraction) =>
    length && pathRef.current ? pathRef.current.getPointAtLength(length * fraction).x : 30,
  );
  const vehicleY = useTransform(travelled, (fraction) =>
    length && pathRef.current ? pathRef.current.getPointAtLength(length * fraction).y : 110,
  );
  // A zero-length stroke with round caps still paints a dot, so the travelled
  // road stays hidden until there is some road behind the vehicle.
  const travelledOpacity = useTransform(travelled, (fraction) => (fraction > 0.002 ? 1 : 0));
  const vehicleLeft = useTransform(vehicleX, (x) => `${(x / VIEW_WIDTH) * 100}%`);
  const vehicleTop = useTransform(vehicleY, (y) => `${(y / VIEW_HEIGHT) * 100}%`);

  const remaining = streak.next === null ? 0 : streak.next - streak.current;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Clean-driving streak
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <AnimatedNumber
              value={streak.current}
              className="tabular text-5xl font-semibold tracking-tight"
            />
            <span className="text-sm text-muted-foreground">
              {streak.current === 1 ? 'trip in a row' : 'trips in a row'}
            </span>
          </p>
        </div>
        <p className="max-w-xs text-sm text-muted-foreground sm:text-right">
          {streak.next === null ? (
            <span>Every milestone reached. Keep the road clean.</span>
          ) : streak.current === 0 ? (
            <span>
              Finish a trip with no overspeed, harsh braking or harsh acceleration to start a
              streak.
            </span>
          ) : (
            <span>
              <span className="tabular font-medium text-foreground">{remaining}</span>{' '}
              {remaining === 1 ? 'more clean trip' : 'more clean trips'} to reach {streak.next}.
            </span>
          )}
        </p>
      </div>

      <div className="relative w-full" style={{ aspectRatio: `${VIEW_WIDTH} / ${VIEW_HEIGHT}` }}>
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="absolute inset-0 size-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id="streak-road-travelled" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.55" />
              <stop offset="100%" stopColor="hsl(var(--success))" />
            </linearGradient>
          </defs>
          {/* The road ahead. */}
          <path
            ref={pathRef}
            d={ROAD}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className="stroke-border"
          />
          <path
            d={ROAD}
            fill="none"
            strokeWidth="2"
            strokeDasharray="10 14"
            strokeLinecap="round"
            className="stroke-background"
          />
          {/* The road behind. */}
          <motion.path
            d={ROAD}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            stroke="url(#streak-road-travelled)"
            style={{ pathLength: travelled, opacity: travelledOpacity }}
          />
        </svg>

        {stops.map((point, index) => (
          <MilestoneStop
            key={CLEAN_STREAK_MILESTONES[index]}
            count={CLEAN_STREAK_MILESTONES[index]!}
            point={point}
            reached={streak.reached.includes(CLEAN_STREAK_MILESTONES[index]!)}
            isNext={streak.next === CLEAN_STREAK_MILESTONES[index]}
            order={index}
          />
        ))}

        {length > 0 ? (
          // A pin above the road rather than a disc on it, so it never hides
          // the stop the driver has just passed.
          <motion.span
            aria-hidden
            className="pointer-events-none absolute z-10 -translate-x-1/2"
            style={{ left: vehicleLeft, top: vehicleTop }}
          >
            <span className="absolute left-1/2 top-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background" />
            <span className="absolute bottom-2 left-1/2 flex -translate-x-1/2 flex-col items-center">
              <span className="flex size-7 items-center justify-center rounded-full bg-foreground text-background shadow-lg sm:size-9">
                <Truck className="size-3.5 sm:size-4" />
              </span>
              <span className="h-2 w-0.5 bg-foreground" />
            </span>
          </motion.span>
        ) : null}
      </div>
    </div>
  );
}

function MilestoneStop({
  count,
  point,
  reached,
  isNext,
  order,
}: {
  count: number;
  point: Point;
  reached: boolean;
  isNext: boolean;
  order: number;
}) {
  const reduced = useReducedMotion();
  const badgeStop = count === 25;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <motion.button
          type="button"
          aria-label={`${count} clean trips${badgeStop ? ', unlocks the Zero Incident Streak badge' : ''}: ${reached ? 'reached' : 'not reached yet'}`}
          className={cn(
            'absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] font-semibold sm:size-8 sm:text-[11px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            reached
              ? 'border-success bg-success text-success-foreground'
              : 'border-border bg-background text-muted-foreground',
          )}
          style={{
            left: `${(point.x / VIEW_WIDTH) * 100}%`,
            top: `${(point.y / VIEW_HEIGHT) * 100}%`,
          }}
          initial={reduced ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={
            reduced
              ? undefined
              : { type: 'spring', stiffness: 380, damping: 16, delay: 0.4 + order * 0.18 }
          }
          whileHover={reduced ? undefined : { scale: 1.15 }}
        >
          {isNext && !reduced ? (
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-full border-2 border-primary"
              animate={{ scale: [1, 1.7], opacity: [0.7, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
            />
          ) : null}
          {reached ? <Check className="size-3 sm:size-4" strokeWidth={3} /> : <span>{count}</span>}
        </motion.button>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-medium">{count} clean trips in a row</p>
        {badgeStop ? (
          <p className="text-xs opacity-80">Unlocks the Zero Incident Streak badge</p>
        ) : null}
        <p className="text-xs opacity-80">
          {reached ? 'Reached' : isNext ? 'Next milestone' : 'Ahead'}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
