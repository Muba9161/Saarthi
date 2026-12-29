import type {
  RegistrationCheckField,
  RegistrationCheckInput,
  RegistrationCheckResult,
} from '@saarthi/shared';
import { type Db, prisma } from '../database/prisma';
import { AppError, errors } from '../lib/errors';
import { assertLicenceFreeInOrganization } from '../modules/drivers/driver-licence.service';
import { resolveJoinableFleet } from '../modules/organizations/fleet-invite.service';

/**
 * The registration rules that depend on who already has an account.
 *
 * `register` enforces them inside its transaction, and that stays the final
 * word. `checkRegistration` asks the very same rules while the form is being
 * filled in, so a number that is already taken is reported beside its box
 * rather than after the last step.
 */

export async function assertEmailUnregistered(email: string, db: Db = prisma): Promise<void> {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!existing) return;
  const message = 'An account already exists for this email address.';
  throw errors.duplicate(message, { fields: { email: [message] } });
}

export async function assertPhoneUnregistered(phone: string, db: Db = prisma): Promise<void> {
  const existing = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (!existing) return;
  const message = 'An account already exists for this mobile number.';
  throw errors.duplicate(message, { fields: { phone: [message] } });
}

/** The message a rule refuses with, or null when it is satisfied. */
async function refusal(rule: Promise<unknown>): Promise<string | null> {
  try {
    await rule;
    return null;
  } catch (error) {
    if (error instanceof AppError && error.expected) return error.message;
    throw error;
  }
}

async function assertDriverMayJoin(code: string, licenseNumber: string): Promise<void> {
  const fleet = await resolveJoinableFleet(code);
  await assertLicenceFreeInOrganization(prisma, fleet.id, licenseNumber);
}

export async function checkRegistration(
  input: RegistrationCheckInput,
): Promise<RegistrationCheckResult> {
  const { email, phone, fleetInviteCode, licenseNumber } = input;

  const answers: Partial<Record<RegistrationCheckField, string | null>> = {
    email: email ? await refusal(assertEmailUnregistered(email)) : null,
    phone: phone ? await refusal(assertPhoneUnregistered(phone)) : null,
    fleetInviteCode: fleetInviteCode ? await refusal(resolveJoinableFleet(fleetInviteCode)) : null,
  };
  // A code that is itself refused has no fleet to look the licence up in.
  if (fleetInviteCode && licenseNumber && !answers.fleetInviteCode) {
    answers.licenseNumber = await refusal(assertDriverMayJoin(fleetInviteCode, licenseNumber));
  }

  return {
    problems: Object.fromEntries(Object.entries(answers).filter(([, message]) => message)),
  };
}
