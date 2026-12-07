import * as React from 'react';
import { ConfettiBurst } from '@/components/common/confetti-burst';
import { AnimatedBar, AnimatedNumber } from '@/components/motion';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BadgeMedallion, type AchievementState } from './badge-medallion';
import { TIER_FINISH, badgeMeta } from './badge-style';

/** Earned first, then the closest to being earned: the next goal leads. */
function byNearness(a: AchievementState, b: AchievementState): number {
  if (a.earned !== b.earned) return a.earned ? -1 : 1;
  return b.progress - a.progress;
}

/**
 * The driver's badges as a cabinet of medallions, with the story of each one
 * a tap away.
 */
export function BadgeGallery({ achievements }: { achievements: AchievementState[] }) {
  const [openCode, setOpenCode] = React.useState<string | null>(null);
  const ordered = React.useMemo(() => [...achievements].sort(byNearness), [achievements]);
  const earned = achievements.filter((achievement) => achievement.earned).length;
  const open = achievements.find((achievement) => achievement.code === openCode) ?? null;

  if (achievements.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Badges appear once the driver has trips on record.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <AnimatedNumber
            value={earned}
            className="tabular text-3xl font-semibold text-foreground"
          />
          <span className="ml-1.5">of {achievements.length} badges earned</span>
        </p>
        <AnimatedBar
          value={(earned / achievements.length) * 100}
          className="w-full max-w-56"
          height="h-1.5"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {ordered.map((achievement, index) => (
          <BadgeMedallion
            key={achievement.code}
            achievement={achievement}
            index={index}
            onOpen={() => setOpenCode(achievement.code)}
          />
        ))}
      </div>

      <Dialog open={open !== null} onOpenChange={(next) => (next ? null : setOpenCode(null))}>
        {open ? <BadgeDetail achievement={open} /> : null}
      </Dialog>
    </div>
  );
}

function BadgeDetail({ achievement }: { achievement: AchievementState }) {
  const meta = badgeMeta(achievement.code);
  const finish = TIER_FINISH[meta.tier];
  const Icon = meta.icon;
  const percent = Math.round(achievement.progress * 100);

  return (
    <DialogContent className="overflow-hidden sm:max-w-md">
      {achievement.earned ? <ConfettiBurst /> : null}
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <span
          className="flex size-24 items-center justify-center rounded-full border border-white/40 shadow-xl"
          style={{
            background: achievement.earned
              ? `linear-gradient(145deg, ${finish.from}, ${finish.to})`
              : undefined,
            boxShadow: achievement.earned ? `0 12px 40px ${finish.glow}` : undefined,
          }}
        >
          <Icon
            className={
              achievement.earned ? 'size-11 text-black/70' : 'size-11 text-muted-foreground'
            }
            strokeWidth={1.75}
          />
        </span>

        <DialogHeader className="items-center space-y-1.5 text-center sm:text-center">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            {finish.label} badge
          </p>
          <DialogTitle className="text-xl">{meta.name}</DialogTitle>
          <DialogDescription>{meta.description}</DialogDescription>
        </DialogHeader>

        <div className="w-full space-y-2 rounded-xl border bg-muted/40 p-4 text-left">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            How it is earned
          </p>
          <p className="text-sm">{meta.criteria}</p>
          {achievement.earned ? (
            achievement.earnedAt ? (
              <p className="text-xs text-muted-foreground">
                Earned on{' '}
                {new Date(achievement.earnedAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            ) : null
          ) : (
            <div className="space-y-1.5 pt-1">
              <AnimatedBar value={percent} height="h-1.5" />
              <p className="tabular text-xs text-muted-foreground">{percent}% of the way there</p>
            </div>
          )}
        </div>
      </div>
    </DialogContent>
  );
}
