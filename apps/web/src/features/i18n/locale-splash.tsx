import * as React from 'react';
import { createPortal } from 'react-dom';
import { languageByCode } from '@saarthi/shared';
import { useReducedMotion } from '@/components/motion';
import { LIFT_MS } from '@/components/common/boot-splash';
import { SplashSurface } from '@/components/common/splash';
import { greetingLetters } from './greeting-letters';
import { useLocale } from './locale-context';

/**
 * The screen that greets you in the language you just chose.
 *
 * Switching language changes every string at once. Doing that under the user's
 * cursor reads as a glitch; doing it behind a splash that says "नमस्ते" reads
 * as the product acknowledging them. It is also the one moment in the app
 * where a flourish is unambiguously worth the time it costs — a deliberate,
 * infrequent choice, not something on the path to getting work done.
 *
 * It *is* the boot splash, played again with a greeting in place of the name:
 * the disc rises, the letters come up one by one and the page lifts it away,
 * all from the same rules in `index.html`. Someone who changes language on the
 * sign-in screen would otherwise meet two unrelated interstitials back to back.
 *
 * The greeting is a real greeting, not the word "Welcome" translated. See
 * `LanguageDefinition.greeting` in the shared catalogue.
 */

/** From the disc rising until the greeting has been read. */
const SHOW_MS = 2700;

interface Showing {
  code: string;
  leaving: boolean;
}

export function LocaleSplash() {
  const { locale, switchNonce } = useLocale();
  const reduced = useReducedMotion();

  const [showing, setShowing] = React.useState<Showing | null>(null);
  /** The only part of this a screen reader receives; the splash is decorative. */
  const [announcement, setAnnouncement] = React.useState('');

  const remove = React.useCallback(() => setShowing(null), []);
  const leave = React.useCallback(
    () => setShowing((current) => (current ? { ...current, leaving: true } : null)),
    [],
  );

  React.useEffect(() => {
    // The nonce starts at zero and only a deliberate switch moves it, so this
    // never fires on first paint, and never when a session simply restores the
    // language somebody already chose.
    if (switchNonce === 0) return;

    const language = languageByCode(locale);
    setAnnouncement(`${language.greeting} - ${language.english}`);

    // Reduced motion gets the announcement and nothing else: a full-screen
    // takeover is exactly the kind of movement that setting asks us to skip.
    if (!reduced) setShowing({ code: locale, leaving: false });

    // `locale` is deliberately not a dependency: the nonce already moves with
    // it, and depending on both would replay the splash when the same language
    // is merely re-resolved.
  }, [switchNonce, reduced]);

  const leaving = showing?.leaving ?? false;
  React.useEffect(() => {
    if (!showing) return undefined;
    // The timer behind the lift is a fallback: a dropped `animationend` must
    // not strand the splash over the app.
    const timer = leaving
      ? window.setTimeout(remove, LIFT_MS)
      : window.setTimeout(leave, SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [showing, leaving, leave, remove]);

  // Any key gets you out early. This is short, but it is still the app refusing
  // input, and there should always be a way past it.
  React.useEffect(() => {
    if (!showing) return undefined;
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [showing, leave]);

  const language = showing ? languageByCode(showing.code) : null;

  const overlay = (
    <>
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>

      {language ? (
        <SplashSurface
          key={language.code}
          className="splash--cover"
          data-leaving={leaving}
          aria-hidden
          // Not `pointer-events-none`: the app underneath is hidden, and a
          // click landing on a control nobody can see would be worse than a
          // click that dismisses this.
          onClick={leave}
          onAnimationEnd={({ target, currentTarget }) => {
            if (target === currentTarget) remove();
          }}
          greeting={{
            text: language.greeting,
            letters: greetingLetters(language.greeting, language.code),
            lang: language.code,
            dir: language.direction,
          }}
          caption={
            <>
              <span lang={language.code} dir={language.direction}>
                {language.endonym}
              </span>
              {language.endonym === language.english ? null : ` · ${language.english}`}
            </>
          }
        />
      ) : null}
    </>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(overlay, document.body);
}
