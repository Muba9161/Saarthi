import { cn } from '@/lib/utils';

/**
 * The brand's marks.
 *
 *  * `vorldx-mark.webp`: the VX monogram alone, for headers and small places.
 *  * `vorldx-saarthi.webp`: the family's whole lockup, for the splash. The PNG
 *    beside it is the source `tools/trace-logo.mjs` reads.
 *
 * The artwork is navy on transparency, so it always stands on a white tile:
 * on a dark surface the V would disappear.
 */

/** This product. */
export const BRAND_NAME = 'VorldX Vahak';
/** The family it belongs to, said under the name everywhere the name stands. */
export const BRAND_FAMILY_LINE = 'A VorldX Saarthi product';

/** The mark on its white tile. The name must stand beside it: the image is silent. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-grid h-11 w-[52px] shrink-0 place-items-center rounded-[12px] bg-white ring-1 ring-inset ring-black/10 dark:ring-0',
        className,
      )}
    >
      <img
        src="/vorldx-mark.webp"
        alt=""
        width={38}
        height={23}
        className="h-auto w-[73%] select-none"
        draggable={false}
      />
    </span>
  );
}

/** Mark, name and family line, in the same place on every page of every product. */
export function BrandLockup({
  className,
  textClassName,
}: {
  className?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn('flex shrink-0 items-center gap-3 font-brand', className)}>
      <BrandMark />
      <span className={cn('whitespace-nowrap', textClassName)}>
        <span className="block text-xl font-bold leading-[1.1] tracking-[-0.03em]">
          {BRAND_NAME}
        </span>
        <span className="block text-[13px] font-medium leading-[1.3] opacity-80">
          {BRAND_FAMILY_LINE}
        </span>
      </span>
    </span>
  );
}

/** The family's stacked lockup, drawn in by the splash. */
export function SaarthiLockup({ className }: { className?: string }) {
  return (
    <img
      src="/vorldx-saarthi.webp"
      alt="VorldX Saarthi"
      width={900}
      height={813}
      className={cn('h-auto w-40 select-none object-contain', className)}
      draggable={false}
    />
  );
}

/**
 * The VX monogram on its own.
 *
 * `decorative` empties the alt text, for the case where a visible wordmark sits
 * beside the mark — otherwise a screen reader announces the brand twice.
 */
export function SaarthiLogo({
  className,
  decorative = false,
  onDark = false,
}: {
  className?: string;
  decorative?: boolean;
  /**
   * Back the mark with a light chip.
   *
   * The logo is drawn in navy on transparency, so on a dark surface — the
   * sidebar, the sign-in panel, dark mode — the V simply disappears and only
   * the saffron and green survive. A white chip is the usual answer for a
   * single-colour mark and keeps the real artwork rather than inventing a
   * knockout variant of someone else's logo.
   */
  onDark?: boolean;
}) {
  const image = (
    <img
      src="/vorldx-mark.png"
      alt={decorative ? '' : BRAND_NAME}
      aria-hidden={decorative || undefined}
      className={cn('h-9 w-auto select-none object-contain', className)}
      draggable={false}
    />
  );

  if (!onDark) return image;

  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white px-1.5 py-1 shadow-sm">
      {image}
    </span>
  );
}

/** Mark plus typeset name, for headers and navigation rails. */
export function SaarthiWordmark({
  className,
  onDark = false,
}: {
  className?: string;
  onDark?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <SaarthiLogo className="h-9" decorative onDark={onDark} />
      <div className="leading-tight">
        <p className="text-lg font-semibold tracking-tight">{BRAND_NAME}</p>
        <p className="text-2xs uppercase tracking-widest text-muted-foreground">
          Fleet Operations
        </p>
      </div>
    </div>
  );
}
