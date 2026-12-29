import * as React from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { Check, Loader2 } from 'lucide-react';
import { registerSchema, type RegisterInput } from '@saarthi/shared';
import { Input, type InputProps } from '@/components/ui/input';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
} from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { isServerChecked, type ServerChecks } from './server-checks';

/** One text question of the registration form, with its live verdict. */

type TextField =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'organizationName'
  | 'fleetInviteCode'
  | 'licenseNumber';

const FIELD_RULES = registerSchema.innerType().shape;

/** A tick once the answer is good, a spinner while the server is being asked. */
function LiveMark({
  form,
  checks,
  name,
}: {
  form: UseFormReturn<RegisterInput>;
  checks: ServerChecks;
  name: TextField;
}) {
  const { error } = useFormField();
  const answers = useWatch({ control: form.control });
  const state = React.useSyncExternalStore(checks.subscribe, () => checks.stateOf(name, answers));

  if (state === 'checking') {
    return <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />;
  }

  const answer = answers[name]?.trim();
  if (!answer || error || state === 'refused' || !FIELD_RULES[name].safeParse(answer).success) {
    return null;
  }
  // The format is right, but whether the answer is free is still unknown.
  if (state === 'unknown' && isServerChecked(name) && name !== 'licenseNumber') return null;
  return <Check className="size-5 text-success" aria-hidden />;
}

export function RegistrationTextField({
  form,
  checks,
  name,
  label,
  required = false,
  hint,
  className,
  ...input
}: {
  form: UseFormReturn<RegisterInput>;
  checks: ServerChecks;
  name: TextField;
  label: React.ReactNode;
  required?: boolean;
  /** Shown under the box, above any error. */
  hint?: React.ReactNode;
} & Omit<InputProps, 'form' | 'name' | 'required' | 'value' | 'onChange' | 'onBlur'>) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required={required}>{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...input}
                {...field}
                value={field.value ?? ''}
                className={cn('pr-12', className)}
              />
            </FormControl>
            <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center">
              <LiveMark form={form} checks={checks} name={name} />
            </span>
          </div>
          {hint}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
