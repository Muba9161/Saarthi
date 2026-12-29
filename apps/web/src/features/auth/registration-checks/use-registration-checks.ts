import * as React from 'react';
import type { FieldErrors, Resolver, UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { registerSchema, type RegisterInput } from '@saarthi/shared';
import { errorMessage } from '@/lib/api-client';
import {
  SERVER_CHECKED_FIELDS,
  createServerChecks,
  isServerChecked,
  type ServerChecks,
} from './server-checks';

/**
 * Checks each registration answer as it is given, so nobody reaches the last
 * step to be told about a box on the second.
 *
 * What the schema can judge is judged when a box is left, and on every key
 * after that once it is wrong. What only the server can judge is asked shortly
 * after typing pauses. Shared by the registration wizard and the guided
 * tutorial, which fill the same form.
 */

export type RegistrationField = keyof RegisterInput;

/** Long enough that a number being typed is not asked about digit by digit. */
const TYPING_PAUSE_MS = 600;

const schemaResolver = zodResolver(registerSchema);

/** The schema's verdict, plus whatever the server has already refused. */
export function registrationResolver(checks: ServerChecks): Resolver<RegisterInput> {
  return async (values, context, options) => {
    const result = await schemaResolver(values, context, options);
    const errors: FieldErrors<RegisterInput> = { ...result.errors };
    for (const field of SERVER_CHECKED_FIELDS) {
      const message = checks.problemWith(field, values);
      if (message && !errors[field]) errors[field] = { type: 'server', message };
    }
    return Object.keys(errors).length > 0 ? { values: {}, errors } : result;
  };
}

/** One set of remembered answers per registration page. */
export function useServerChecks(): ServerChecks {
  const [checks] = React.useState(createServerChecks);
  return checks;
}

/** Fields whose verdict can change when `field` does. */
function affectedBy(field: RegistrationField): readonly RegistrationField[] {
  // A licence is judged against the fleet named by the code.
  return field === 'fleetInviteCode' ? ['fleetInviteCode', 'licenseNumber'] : [field];
}

/**
 * Runs the checks while the form is filled in. Returns the gate for leaving a
 * step: every named field must satisfy the schema and then the server.
 */
export function useLiveRegistrationChecks(
  form: UseFormReturn<RegisterInput>,
  checks: ServerChecks,
): (fields: readonly RegistrationField[]) => Promise<boolean> {
  React.useEffect(() => {
    const timers = new Map<RegistrationField, number>();

    const askServer = async (field: RegistrationField): Promise<void> => {
      const fields = affectedBy(field);
      // Unreachable is reported when the step is left, not while typing.
      await checks.ask(fields, form.getValues()).catch(() => undefined);
      const refused = fields.filter((name) => checks.stateOf(name, form.getValues()) === 'refused');
      if (refused.length > 0) await form.trigger(refused);
    };

    const subscription = form.watch((_values, { name, type }) => {
      if (!name || type !== 'change') return;
      const field = name as RegistrationField;

      // react-hook-form re-checks a box as it is typed in only once it has
      // been left. One marked wrong by Continue may never have been.
      const state = form.getFieldState(field);
      if (state.error && !state.isTouched) void form.trigger(field);

      if (!isServerChecked(field)) return;
      window.clearTimeout(timers.get(field));
      timers.set(
        field,
        window.setTimeout(() => void askServer(field), TYPING_PAUSE_MS),
      );
    });

    return () => {
      subscription.unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [checks, form]);

  return React.useCallback(
    async (fields) => {
      const names = [...fields];
      if (!(await form.trigger(names, { shouldFocus: true }))) return false;
      try {
        await checks.ask(names, form.getValues());
      } catch (error) {
        toast.error(errorMessage(error));
        return false;
      }
      return form.trigger(names, { shouldFocus: true });
    },
    [checks, form],
  );
}
