import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { OrganizationType, type RoleName } from '@saarthi/shared';
import { useAuth } from '@/features/auth/auth-context';
import {
  OWNER_DRIVER_NAVIGATION,
  ADMIN_NAVIGATION,
  ASSOCIATION_NAVIGATION,
  CUSTOMER_NAVIGATION,
  DRIVER_NAVIGATION,
  FLEET_NAVIGATION,
  MOBILITY_NAVIGATION,
  SALES_NAVIGATION,
  SUPPLIER_NAVIGATION,
  type NavSection,
} from '@/app/navigation';
import { filterSections, useNavItemVisible } from '../use-nav-visibility';

/**
 * Which menu this account gets, and which entry of it is lit.
 *
 * Shared by the side menu and the phone's tab bar, so the two never disagree.
 * Navigation is filtered by permission, plan feature and role. The API enforces
 * the same rules, so this is convenience, not security.
 */

function navigationFor(
  organizationType: OrganizationType | undefined,
  isDriver: boolean,
  isPlatformAdmin: boolean,
  isSalesman: boolean,
  /**
   * The caller can be assigned to a vehicle, whether or not driving is all they
   * do. True for an employed driver and for a Personal owner who drives one of
   * his own cars.
   */
  hasDriverProfile = false,
): NavSection[] {
  // An employed driver, whose whole product this is.
  if (isDriver) return DRIVER_NAVIGATION;

  /*
   * A Saarthi Rahi, before the organization-type switch is consulted.
   *
   * Deliberately ahead of it: a Saarthi Rahi has no tenant of their own, so
   * whatever organization they happen to be seated in says nothing useful
   * about what they do here. Ordered after the driver check for the same
   * reason it is — the driver app is a different product surface — and before
   * the admin merge below, so a platform admin who also holds SALESMAN sees
   * both sections rather than losing one.
   */
  if (isSalesman && !isPlatformAdmin) return SALES_NAVIGATION;

  const base = (() => {
    switch (organizationType) {
      case OrganizationType.SUPPLIER:
        return SUPPLIER_NAVIGATION;
      case OrganizationType.CUSTOMER:
        return CUSTOMER_NAVIGATION;
      case OrganizationType.TRUCK_ASSOCIATION:
        return ASSOCIATION_NAVIGATION;
      case OrganizationType.MOBILITY_PROVIDER:
        return MOBILITY_NAVIGATION;
      case OrganizationType.PLATFORM:
        return [];
      default:
        return FLEET_NAVIGATION;
    }
  })();

  /*
   * An owner who also drives gets his own driving screens, beside the account
   * he owns rather than instead of it.
   *
   * This is the other half of the fix in `auth-context`. Sending him to the
   * driver app took his fleet away; simply not sending him there would have
   * taken his trip, his score and his QR badge away instead — and he has all
   * three, because he drives. So the driving section is appended to whatever
   * his account already shows.
   *
   * Guarded on `!isDriver` only for clarity: an employed driver returned above
   * and never reaches this.
   */
  const withDriving = hasDriverProfile && !isDriver ? [...base, ...OWNER_DRIVER_NAVIGATION] : base;

  if (!isPlatformAdmin) return withDriving;
  // A platform admin who also holds SALESMAN gets both, because they genuinely
  // do both — operations staff carrying a GODID is the ordinary arrangement in
  // a small sales team.
  return isSalesman
    ? [...withDriving, ...SALES_NAVIGATION, ...ADMIN_NAVIGATION]
    : [...withDriving, ...ADMIN_NAVIGATION];
}

/** Navigation the signed-in user can actually reach. */
export function useVisibleNavigation(): NavSection[] {
  const { session, isDriver, hasDriverProfile, isPlatformAdmin } = useAuth();
  const isVisible = useNavItemVisible();

  const isSalesman = session?.user.roles.includes('SALESMAN' as RoleName) ?? false;

  return React.useMemo(() => {
    const sections = navigationFor(
      session?.organization?.type,
      isDriver,
      isPlatformAdmin,
      isSalesman,
      hasDriverProfile,
    );

    return filterSections(sections, isVisible);
  }, [session, isVisible, isDriver, hasDriverProfile, isPlatformAdmin, isSalesman]);
}

/**
 * Which single destination the current URL belongs to.
 *
 * Router-side matching marks a link active for its whole subtree, so every
 * ancestor lights up at once — `/settings` was highlighted alongside
 * `/settings/profile`, and `/travel` alongside `/travel/bookings`. Individual
 * links cannot see each other, so no per-link flag fixes this in general.
 *
 * Resolving it once against the whole menu and keeping only the longest match
 * means the most specific destination wins and exactly one entry is ever
 * highlighted — including for routes that appear in no menu at all, which
 * correctly keep their parent lit.
 */
export function useActiveNavPath(): string | null {
  const { pathname } = useLocation();
  const sections = useVisibleNavigation();

  return React.useMemo(() => {
    const candidates = sections.flatMap((section) => section.items);

    let best: string | null = null;
    for (const { to, end, alsoMatches } of candidates) {
      // An entry can own more than one route — the running-cost roll-ups share
      // a single row — so every path it claims counts as a match, while the
      // entry still reports itself by `to`, keeping exactly one row lit.
      const owned = [to, ...(alsoMatches ?? [])];
      const matches = owned.some(
        (path) => pathname === path || (!end && pathname.startsWith(`${path.replace(/\/$/, '')}/`)),
      );
      if (matches && (best === null || to.length > best.length)) best = to;
    }
    return best;
  }, [pathname, sections]);
}
