import {
  RoleName,
  emailSchema,
  phoneSchema,
  registrationRole,
  type RegisterInput,
  type RegistrationCheckField,
  type RegistrationCheckResult,
} from '@saarthi/shared';
import { ApiError, api } from '@/lib/api-client';

/**
 * The registration answers only the server can judge: whether an address or a
 * number already has an account, and whether a fleet code is real.
 *
 * Each answer is asked about once and remembered, keyed by what was asked, so
 * going back a step or typing the same thing again costs nothing. A question
 * that could not be answered is forgotten rather than held against the person:
 * registering asks the same rules again and has the final word.
 */

export const SERVER_CHECKED_FIELDS = [
  'email',
  'phone',
  'fleetInviteCode',
  'licenseNumber',
] as const satisfies readonly RegistrationCheckField[];

export type ServerCheckedField = (typeof SERVER_CHECKED_FIELDS)[number];
export type CheckState = 'unknown' | 'checking' | 'fine' | 'refused';

type Answers = Pick<RegisterInput, 'role' | 'planTier' | ServerCheckedField>;
type Question = Partial<Record<ServerCheckedField, string>>;

export function isServerChecked(field: string): field is ServerCheckedField {
  return (SERVER_CHECKED_FIELDS as readonly string[]).includes(field);
}

/** What to ask about a field, or null while its answer is blank or malformed. */
function questionFor(field: ServerCheckedField, answers: Partial<Answers>): Question | null {
  if (field === 'email') {
    const email = emailSchema.safeParse(answers.email);
    return email.success ? { email: email.data } : null;
  }
  if (field === 'phone') {
    const phone = phoneSchema.safeParse(answers.phone);
    return phone.success ? { phone: phone.data } : null;
  }

  // Left over from a driver's answers, these say nothing about anybody else.
  if (registrationRole(answers) !== RoleName.DRIVER) return null;
  const fleetInviteCode = answers.fleetInviteCode?.trim().toUpperCase();
  if (!fleetInviteCode) return null;
  if (field === 'fleetInviteCode') return { fleetInviteCode };
  const licenseNumber = answers.licenseNumber?.trim();
  return licenseNumber ? { fleetInviteCode, licenseNumber } : null;
}

export interface ServerChecks {
  /** Ask about these fields. Rejects only when the server cannot be reached. */
  ask: (fields: readonly string[], answers: Partial<Answers>) => Promise<void>;
  stateOf: (field: string, answers: Partial<Answers>) => CheckState;
  problemWith: (field: ServerCheckedField, answers: Partial<Answers>) => string | undefined;
  subscribe: (listener: () => void) => () => void;
}

export function createServerChecks(): ServerChecks {
  /** The problem found, or null for an answer the server is happy with. */
  const settled = new Map<string, string | null>();
  const pending = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  const notify = (): void => listeners.forEach((listener) => listener());

  const keyFor = (field: ServerCheckedField, answers: Partial<Answers>): string | null => {
    const question = questionFor(field, answers);
    return question && `${field}:${JSON.stringify(question)}`;
  };

  const askOne = (field: ServerCheckedField, answers: Partial<Answers>): Promise<void> => {
    const question = questionFor(field, answers);
    const key = keyFor(field, answers);
    if (!question || !key || settled.has(key)) return Promise.resolve();

    const running = pending.get(key);
    if (running) return running;

    const request = api
      .post<RegistrationCheckResult>('/auth/register/check', question)
      .then(({ problems }) => void settled.set(key, problems[field] ?? null))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.isUnreachable) throw error;
      })
      .finally(() => {
        pending.delete(key);
        notify();
      });
    pending.set(key, request);
    notify();
    return request;
  };

  return {
    ask: async (fields, answers) => {
      await Promise.all(fields.filter(isServerChecked).map((field) => askOne(field, answers)));
    },
    stateOf: (field, answers) => {
      const key = isServerChecked(field) ? keyFor(field, answers) : null;
      if (!key) return 'unknown';
      if (pending.has(key)) return 'checking';
      const problem = settled.get(key);
      if (problem === undefined) return 'unknown';
      return problem ? 'refused' : 'fine';
    },
    problemWith: (field, answers) => {
      const key = keyFor(field, answers);
      return (key && settled.get(key)) || undefined;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
