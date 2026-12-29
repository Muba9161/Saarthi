import { Check, Globe } from 'lucide-react';
import { LANGUAGE_CATALOGUE, languageByCode } from '@saarthi/shared';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from './locale-context';
import { cn } from '@/lib/utils';

/** The most widely spoken first; a language not named here follows at the end. */
const READING_ORDER = 'en hi mr gu ta te kn ml bn pa or as ur raj mai kok doi ne sa'.split(' ');
const placeOf = (code: string): number => {
  const place = READING_ORDER.indexOf(code.split('-')[0] ?? '');
  return place === -1 ? READING_ORDER.length : place;
};
const LANGUAGES = [...LANGUAGE_CATALOGUE].sort((a, b) => placeOf(a.code) - placeOf(b.code));

/**
 * Choosing a language.
 *
 * Two presentations of one list. The grid is for the registration step, where
 * the choice is the only thing on screen and deserves room; the menu is for
 * the header, where it sits beside the theme toggle.
 *
 * Both label every option in its own script first. Someone who needs this
 * control is, by definition, someone who may not be able to read the word
 * "Marathi" — but they can read "मराठी".
 *
 * Every option is a fully translated language: the shared catalogue lists
 * nothing without a catalogue behind it, so picking one never lands someone
 * on screens that are silently still English.
 */

/** The full grid, for the registration step. */
export function LanguageGrid({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (locale: string) => void;
  className?: string;
}) {
  const { t } = useLocale();

  return (
    <div
      role="radiogroup"
      aria-label={t('Choose your language')}
      className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', className)}
    >
      {LANGUAGES.map((language) => {
        const selected = language.code === value;

        return (
          <button
            key={language.code}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(language.code)}
            lang={language.code}
            dir={language.direction}
            className={cn(
              'grid min-h-[52px] place-items-center px-2 text-center text-base font-semibold transition-colors duration-200',
              'focus-visible:ring-inset focus-visible:ring-foreground focus-visible:ring-offset-0',
              selected ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-border/70',
            )}
          >
            {language.endonym}
            {/* Read in the language's own script, heard in English too. */}
            <span className="sr-only" lang="en" dir="ltr">
              {language.english}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The header control, beside the theme toggle. */
export function LanguageMenu({ triggerClassName }: { triggerClassName?: string }) {
  const { locale, setLocale, t } = useLocale();
  const active = languageByCode(locale);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={t('Language')}
          title={active.endonym}
          className={triggerClassName}
        >
          <Globe className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-60 overflow-y-auto">
        <DropdownMenuLabel>{t('Choose your language')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGUAGES.map((language) => (
          <DropdownMenuItem
            key={language.code}
            onSelect={() => setLocale(language.code)}
            className="gap-2"
          >
            <Check
              className={cn(
                'size-4 shrink-0',
                language.code === locale ? 'opacity-100' : 'opacity-0',
              )}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-sm"
                lang={language.code}
                dir={language.direction}
              >
                {language.endonym}
              </span>
              <span className="block truncate text-2xs text-muted-foreground">
                {language.english}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
