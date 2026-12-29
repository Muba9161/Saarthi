import { Feature, OrganizationType, Permission } from '@saarthi/shared';
import { useAuth } from '@/features/auth/auth-context';

/**
 * What kind of operator is reading the board, and so which parts it carries.
 *
 * Decided by what the organization is rather than by what it may do: a travel
 * operator holds the freight permissions too, being a fleet that operates, but
 * it sells seats and not tonnes.
 */
export function useDashboardAccount() {
  const { session, can, hasFeature } = useAuth();
  const organization = session?.organization ?? null;

  const isMobility = organization?.type === OrganizationType.MOBILITY_PROVIDER;
  const isPersonalSeat = Boolean(organization?.isPersonalSeat);

  return {
    organizationId: organization?.id,
    isMobility,
    isPersonalSeat,
    /**
     * Whether this account's screen is Vehicles rather than Trucks. A travel
     * operator has no Trucks screen, and a Personal account is not offered one,
     * so every link out of the board has to agree with its menu.
     */
    usesVehicleScreen: isMobility || isPersonalSeat,
    /**
     * Whether the board carries the freight order book. Bookings replace it for
     * a travel operator, and a Personal account is not in the marketplace.
     */
    worksOrderBook: !isMobility && !isPersonalSeat && can(Permission.ORDERS_READ),
    showsMap: can(Permission.TRACKING_READ) && hasFeature(Feature.TRACKING_LIVE),
    showsFigures: can(Permission.ANALYTICS_READ),
  };
}

export type DashboardAccount = ReturnType<typeof useDashboardAccount>;

/** The page of one vehicle, on the screen this account uses. */
export function vehiclePath(account: DashboardAccount, vehicleId: string): string {
  return `${account.usesVehicleScreen ? '/fleet/vehicles' : '/fleet/trucks'}/${vehicleId}`;
}
