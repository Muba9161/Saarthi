import {
  Award,
  BadgeCheck,
  Clock3,
  Flag,
  Fuel,
  HeartHandshake,
  Milestone,
  Route,
  ShieldCheck,
  Star,
  type LucideIcon,
} from 'lucide-react';
import { AchievementCode, achievementDefinition } from '@saarthi/shared';

/**
 * How each badge looks. Presentation only: what a badge means and how it is
 * earned lives in `@saarthi/shared` (`ACHIEVEMENT_DEFINITIONS`).
 */

export type BadgeTier = 'BRONZE' | 'SILVER' | 'GOLD';

const ICONS: Record<string, LucideIcon> = {
  [AchievementCode.FIRST_TRIP]: Flag,
  [AchievementCode.SAFE_DRIVER]: ShieldCheck,
  [AchievementCode.ON_TIME_CHAMPION]: Clock3,
  [AchievementCode.CENTURY_TRIPS]: Milestone,
  [AchievementCode.ZERO_INCIDENT_STREAK]: Route,
  [AchievementCode.DOCUMENT_PERFECT]: BadgeCheck,
  [AchievementCode.FUEL_EFFICIENT]: Fuel,
  [AchievementCode.CUSTOMER_FAVOURITE]: Star,
  [AchievementCode.EMERGENCY_HELPER]: HeartHandshake,
  [AchievementCode.LONG_HAULER]: Award,
};

/**
 * Metal finishes, as raw colour stops so the SVG ring and the medallion's
 * gradient can share them. Restrained on purpose: the shine is in the motion,
 * not in saturation.
 */
export const TIER_FINISH: Record<
  BadgeTier,
  { from: string; to: string; glow: string; label: string }
> = {
  GOLD: { from: '#f5d27a', to: '#b8862b', glow: 'rgba(245, 196, 81, 0.45)', label: 'Gold' },
  SILVER: { from: '#e6ebf2', to: '#8d99ab', glow: 'rgba(170, 186, 208, 0.45)', label: 'Silver' },
  BRONZE: { from: '#f0b48a', to: '#9a5b34', glow: 'rgba(214, 140, 92, 0.42)', label: 'Bronze' },
};

export interface BadgeMeta {
  name: string;
  description: string;
  criteria: string;
  tier: BadgeTier;
  icon: LucideIcon;
}

export function badgeMeta(code: string): BadgeMeta {
  const definition = achievementDefinition(code as AchievementCode);
  return {
    name: definition?.name ?? code,
    description: definition?.description ?? '',
    criteria: definition?.criteria ?? '',
    tier: definition?.tier ?? 'BRONZE',
    icon: ICONS[code] ?? Award,
  };
}
