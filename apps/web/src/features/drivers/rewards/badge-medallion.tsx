import * as React from 'react';
import { Lock } from 'lucide-react';
import { useMotionValue, useSpring, useTransform } from 'framer-motion';
import { EASE, motion, useReducedMotion } from '@/components/motion';
import { cn } from '@/lib/utils';
import { TIER_FINISH, badgeMeta } from './badge-style';

export interface AchievementState {
  code: string;
  earned: boolean;
  /** 0-1. */
  progress: number;
  earnedAt: string | null;
}

const RING_RADIUS = 44;
const TILT_DEGREES = 14;

/**
 * One badge, as a medallion.
 *
 * The ring is the progress: it draws to where the driver stands, so a locked
 * badge reads as "this far along" rather than as a grey refusal. An earned
 * badge takes its metal, tilts towards the pointer and catches a sweep of light
 * on hover. All of it is a button, so it opens with a keyboard as readily as
 * with a tap.
 */
export function BadgeMedallion({
  achievement,
  index,
  onOpen,
}: {
  achievement: AchievementState;
  index: number;
  onOpen: () => void;
}) {
  const reduced = useReducedMotion();
  const meta = badgeMeta(achievement.code);
  const finish = TIER_FINISH[meta.tier];
  const Icon = meta.icon;
  const gradientId = React.useId();
  const percent = Math.round(achievement.progress * 100);

  // Pointer position over the medallion, -0.5..0.5 on each axis.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-TILT_DEGREES, TILT_DEGREES]), {
    stiffness: 220,
    damping: 18,
  });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [TILT_DEGREES, -TILT_DEGREES]), {
    stiffness: 220,
    damping: 18,
  });

  function track(event: React.PointerEvent<HTMLButtonElement>) {
    if (reduced || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - bounds.left) / bounds.width - 0.5);
    pointerY.set((event.clientY - bounds.top) / bounds.height - 0.5);
  }

  function settle() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      onPointerMove={track}
      onPointerLeave={settle}
      aria-label={`${meta.name}: ${achievement.earned ? 'earned' : `${percent}% of the way`}. Open details.`}
      initial={reduced ? false : { opacity: 0, y: 18, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay: index * 0.06, ease: EASE }}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      className="group relative flex flex-col items-center gap-3 rounded-2xl p-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      style={{ perspective: 600 }}
    >
      <motion.span
        className="relative block size-28"
        style={reduced ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
      >
        {/* Glow under an earned medallion, brighter on hover. */}
        {achievement.earned ? (
          <span
            aria-hidden
            className="absolute inset-3 rounded-full opacity-60 blur-xl transition-opacity duration-500 group-hover:opacity-100"
            style={{ background: finish.glow }}
          />
        ) : null}

        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={finish.from} />
              <stop offset="100%" stopColor={finish.to} />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="4"
            className="stroke-border"
          />
          {/* Not drawn at all at zero: a round cap on an empty stroke is a dot. */}
          {achievement.progress > 0 ? (
            <motion.circle
              cx="50"
              cy="50"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
              stroke={`url(#${gradientId})`}
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: achievement.progress }}
              transition={{ duration: 1.1, delay: 0.2 + index * 0.06, ease: EASE }}
            />
          ) : null}
        </svg>

        {/* The disc. Metal when earned, a quiet well when not. */}
        <span
          className={cn(
            'absolute inset-[14%] flex items-center justify-center overflow-hidden rounded-full border',
            achievement.earned ? 'border-white/40 shadow-lg' : 'border-border bg-muted/60',
          )}
          style={
            achievement.earned
              ? { background: `linear-gradient(145deg, ${finish.from}, ${finish.to})` }
              : undefined
          }
        >
          {achievement.earned && !reduced ? (
            <span
              aria-hidden
              className="absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[400%]"
            />
          ) : null}
          <Icon
            className={cn(
              'relative size-9 transition-transform duration-300 group-hover:scale-110',
              achievement.earned ? 'text-black/70 drop-shadow-sm' : 'text-muted-foreground/70',
            )}
            strokeWidth={1.75}
          />
          {!achievement.earned ? (
            <span className="absolute bottom-[14%] flex size-5 items-center justify-center rounded-full bg-background shadow-sm">
              <Lock className="size-3 text-muted-foreground" />
            </span>
          ) : null}
        </span>
      </motion.span>

      <span className="space-y-0.5">
        <span className="block text-sm font-semibold leading-tight">{meta.name}</span>
        <span className="block text-xs text-muted-foreground">
          {achievement.earned ? (
            <span>{finish.label} · earned</span>
          ) : (
            <span className="tabular">{percent}% there</span>
          )}
        </span>
      </span>
    </motion.button>
  );
}
