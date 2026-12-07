import { Permission, RoleName } from '@saarthi/shared';
import type { AuthContext } from '../../auth/context';

/**
 * A caller who is a driver and nothing more.
 *
 * The distinction matters because "is there a driver profile on this account?"
 * is the wrong question: an owner running his own three cars who assigned
 * one to himself has a driver profile too, and he owns the fleet. What
 * separates them is what they may do with the vehicles — an employed driver
 * cannot alter one — so that is what is tested.
 *
 * The same idiom as `isDriverOnly` in `qr.service.ts`, deliberately: the two
 * answer the same question about the same person and must not drift apart. A
 * dispatcher is unaffected, holding no DRIVER role at all.
 */
export function isDriverOnly(auth: AuthContext): boolean {
  return (
    auth.user.roles.includes(RoleName.DRIVER) &&
    !auth.permissions.includes(Permission.TRUCKS_UPDATE)
  );
}
