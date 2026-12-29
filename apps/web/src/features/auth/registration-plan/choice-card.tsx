import * as React from 'react';
import { cn } from '@/lib/utils';

/** Arrow keys move through a radio group, as they do through native radios. */
const ARROW_STEP: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/**
 * A single-choice list of `ChoiceCard`s.
 *
 * Tab enters the group once and the arrows move the selection, which is what
 * a keyboard user expects of `role="radiogroup"` — tabbing through every card
 * was the old behaviour, and it made a five-answer question fifteen presses.
 */
export function ChoiceGroup({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const step = ARROW_STEP[event.key];
    if (!step) return;

    const radios = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    const current = radios.findIndex((radio) => radio === document.activeElement);
    if (current === -1) return;

    event.preventDefault();
    const next = radios[(current + step + radios.length) % radios.length];
    next?.focus();
    next?.click();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('grid grid-cols-1 gap-2.5', className)}
    >
      {children}
    </div>
  );
}

/**
 * One answer in a `ChoiceGroup`: a name, one line under it and, for a plan,
 * its price on the right where prices line up to be compared. The chosen one
 * is filled in orange with a dark edge, so it is obvious in bright sunlight
 * and to someone reading a script they are new to.
 */
export function ChoiceCard({
  title,
  description,
  meta,
  selected,
  focusable,
  onSelect,
}: {
  title: string;
  description: string;
  meta?: React.ReactNode;
  selected: boolean;
  /** The one card Tab lands on: the selected one, or the first. */
  focusable: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={focusable ? 0 : -1}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-4 border-l-[5px] py-4 pl-[18px] pr-[18px] text-left transition-colors duration-300',
        'focus-visible:ring-inset focus-visible:ring-foreground focus-visible:ring-offset-0',
        selected
          ? 'border-foreground bg-primary text-primary-foreground'
          : 'border-transparent bg-secondary hover:bg-border/70',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[19px] font-bold leading-snug tracking-[-0.02em]">{title}</span>
        <span
          className={cn(
            'mt-0.5 block text-[15px] leading-snug',
            !selected && 'text-muted-foreground',
          )}
        >
          {description}
        </span>
      </span>

      {meta ? <span className="shrink-0 text-right">{meta}</span> : null}
    </button>
  );
}
