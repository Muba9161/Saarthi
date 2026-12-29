import { FestiveParticles, FestiveWish, useFestive } from '@/features/festive';
import { useT } from '@/features/i18n';
import vehicles from './vehicles.webp';
import vehiclesSmall from './vehicles-900.webp';
import './auth-layout.css';

/** What Vahak gives you, in four lines. The same four on the public page. */
const HIGHLIGHTS = [
  'One fleet command centre',
  'Live tracking that actually moves',
  'Driver safety network',
  'AI grounded in your data',
] as const;

function Hexagon() {
  return (
    <svg viewBox="0 0 22 24" className="h-6 w-[22px] shrink-0" aria-hidden focusable="false">
      <path
        d="M11 2.6 19.3 7.3v9.4L11 21.4 2.7 16.7V7.3z"
        fill="none"
        className="stroke-primary"
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The picture side of the account pages: every kind of vehicle Vahak is for,
 * in the smoke of the public page. On a festival day the wish, in the
 * visitor's language, takes the heading's place.
 */
export function AuthStage() {
  const t = useT();
  const { active } = useFestive();

  return (
    <aside className="auth-stage">
      <div className="auth-smoke" aria-hidden />
      <span className="auth-stage__word" aria-hidden translate="no">
        Vahak
      </span>
      <img
        className="auth-stage__vehicles"
        src={vehicles}
        srcSet={`${vehiclesSmall} 900w, ${vehicles} 1500w`}
        sizes="(max-width: 960px) 74vw, 55vw"
        alt=""
        width={1500}
        height={449}
        decoding="async"
      />
      <FestiveParticles count={18} travel={760} />

      <div className="auth-stage__words">
        {active ? (
          <FestiveWish tone="dark" size="lg" />
        ) : (
          <h2 className="max-w-[14em] text-[clamp(24px,2.4vw,38px)] font-bold leading-[1.1] tracking-[-0.04em]">
            {t('Every vehicle you run, in one place')}
          </h2>
        )}
        <ul className="mt-[18px] grid grid-cols-2 gap-x-6 gap-y-2.5 text-[15px] font-medium">
          {HIGHLIGHTS.map((line) => (
            <li key={line} className="flex items-center gap-2.5">
              <Hexagon />
              {t(line)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
