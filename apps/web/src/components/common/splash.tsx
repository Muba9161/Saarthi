import * as React from 'react';
// The module rather than the feature barrel: the barrel re-exports the locale
// splash, which imports this file, and going through it would be a cycle.
import { useLocale } from '@/features/i18n/locale-context';
// The slot module directly: the feature barrel pulls in the boot hook, which
// reads the auth context this splash is shown before.
import { FestiveBand } from '@/features/festive/festive-slots';
import { cn } from '@/lib/utils';
import { holdBootSplash, isBootSplashShowing } from './boot-splash';

/**
 * Full-screen brand splash.
 *
 * There is exactly one per occasion. At boot it is the splash inlined in
 * `index.html`, held up until the session resolves (see `SplashScreen`), so a
 * visitor sees one screen from first byte to first page, not a boot screen
 * handing over to a second, different one. On a language switch it is
 * `SplashSurface` with a greeting in the language just chosen.
 *
 * Both are drawn and moved by the `.splash` rules in `index.html`, which are
 * already on the page before this bundle is.
 */

const NAME = [[...'Vahak']];

export interface SplashSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Large, in the language's own script, in place of the name. */
  greeting?: {
    text: string;
    /** The text in the pieces that come up one by one, grouped by word. */
    letters: readonly (readonly string[])[];
    /** BCP-47 tag, so it is spoken and shaped correctly. */
    lang: string;
    dir: 'ltr' | 'rtl';
  };
  /** The quiet line beneath the name or the greeting. */
  caption?: React.ReactNode;
}

/** Words whose letters come up one after another, wrapping only between words. */
function SplashLetters({ words }: { words: readonly (readonly string[])[] }) {
  let index = 0;
  return words.map((letters, word) => (
    <React.Fragment key={word}>
      {word > 0 ? ' ' : null}
      <div className="inline-block">
        {letters.map((letter, position) => (
          <span key={position} style={{ '--index': index++ } as React.CSSProperties}>
            {letter}
          </span>
        ))}
      </div>
    </React.Fragment>
  ));
}

/**
 * The shared visual. Holds no opinion about *why* it is on screen, which is
 * what lets the boot path and the language switch share it.
 */
export function SplashSurface({ greeting, caption, className, ...rest }: SplashSurfaceProps) {
  return (
    <div className={cn('splash', className)} {...rest}>
      <i className="splash__orb" aria-hidden />

      {/* On a festival day the garland runs along the top, as on the boot
          splash, which `features/festive` dresses the same way. */}
      <FestiveBand className="absolute inset-x-0 top-0" />

      <span className="splash__mark">
        <img src="/vorldx-mark.webp" alt="" width={78} height={47} />
      </span>

      <div className="relative grid justify-items-center gap-4 px-6 text-center">
        {greeting ? (
          <>
            <p lang={greeting.lang} className="sr-only">
              {greeting.text}
            </p>
            <div
              lang={greeting.lang}
              dir={greeting.dir}
              className="splash__word splash__word--greeting"
              aria-hidden
            >
              <SplashLetters words={greeting.letters} />
            </div>
          </>
        ) : (
          <div className="splash__word" aria-hidden>
            <SplashLetters words={NAME} />
          </div>
        )}

        {caption ? <p className="splash__caption">{caption}</p> : null}
      </div>
    </div>
  );
}

/**
 * Shown while the session resolves — the moment after the bundle has loaded
 * but before the app knows who is signed in.
 *
 * At boot the splash from `index.html` is still up, so this renders nothing
 * and simply keeps that one on screen until it unmounts: one continuous
 * splash. Only when there is no boot splash left
 * to hold does it draw its own.
 */
export function SplashScreen({ label, className }: { label?: string; className?: string }) {
  const { t } = useLocale();
  const holdingBoot = useHoldBootSplash();

  if (holdingBoot) return null;

  const text = label ?? t('Getting your fleet ready');
  return (
    <div role="status" aria-live="polite" aria-label={text}>
      <SplashSurface caption={text} {...(className ? { className } : {})} />
    </div>
  );
}

/**
 * Keep the boot splash on screen while the caller is mounted, if it is still
 * showing, and say whether it is — in which case the caller should draw
 * nothing of its own. For anything that is a loading screen at boot: the
 * session check, or the first page's code still downloading. Without it, the
 * splash would lift onto a spinner.
 */
export function useHoldBootSplash(): boolean {
  // Decided once: a boot splash that has already lifted is not coming back.
  const [holding] = React.useState(isBootSplashShowing);

  // Layout effect, so the hold is taken in the same commit as the first
  // paint — before the boot splash's own two-frame dismissal check runs.
  React.useLayoutEffect(() => (holding ? holdBootSplash() : undefined), [holding]);

  return holding;
}
