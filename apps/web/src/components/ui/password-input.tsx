import * as React from 'react';
import { Input, type InputProps } from '@/components/ui/input';
import { useT } from '@/features/i18n';
import { cn } from '@/lib/utils';

/**
 * A password field that can be read back.
 *
 * Typing a ten-character password with three character classes into a row of
 * dots, on a phone, in a language the keyboard is guessing at, is where most
 * failed sign-ups come from. The reveal toggle is the fix — and it belongs in
 * one component rather than being re-implemented per screen, so every password
 * field in Saarthi behaves identically.
 *
 * The toggle is `tabIndex={-1}`: tabbing out of a password field should reach
 * the submit button, not this. It stays reachable by pointer and by
 * screen readers, which is who it is for.
 */
export type PasswordInputProps = Omit<InputProps, 'type'>;

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...props }, ref) => {
    const t = useT();
    const [revealed, setRevealed] = React.useState(false);
    const label = revealed ? t('Hide password') : t('Show password');

    return (
      <div className="relative">
        <Input
          {...props}
          ref={ref}
          type={revealed ? 'text' : 'password'}
          className={cn('pr-[78px]', className)}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setRevealed((current) => !current)}
          aria-pressed={revealed}
          aria-label={label}
          className="absolute inset-y-1 right-1 px-3 text-sm font-semibold focus-visible:ring-offset-0"
        >
          {revealed ? t('Hide') : t('Show')}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };
