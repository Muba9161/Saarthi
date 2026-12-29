import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Card surfaces.
 *
 * A card is a flat plane of card colour edged by a hairline: see the panel
 * note in globals.css.
 *
 * `solid` is the workhorse. `glass` is the older name for the same panel, kept
 * because much of the product asks for it by that name; it also clips.
 *
 * `CardContent` and `CardFooter` drop their top padding only when something
 * precedes them, rather than unconditionally. The old flat `pt-0` assumed a
 * `CardHeader` was always above; used without one — which sixty-odd panels in
 * this product do — it left the content flush against the card's top edge.
 * Keying it on `:not(:first-child)` makes the common case correct with no call
 * site involved. Note the rule carries a pseudo-class, so it outranks a plain
 * `pt-*` from a caller: to add room under a header, pad the header.
 *
 * The padding on the sections below is deliberately NOT responsive. A
 * breakpoint-prefixed utility outranks an unprefixed one in tailwind-merge
 * regardless of which came first, so a base of `sm:p-6 sm:pt-0` silently voids
 * every caller that passes `pb-3` or `py-4` — at every width above `sm`, which
 * is most of them. The symptom is content sitting flush against the card's top
 * edge and header gaps that vary by card. Give a section more room by passing
 * it from the call site, not by adding a breakpoint here.
 */
const cardVariants = cva('text-card-foreground transition-shadow duration-200', {
  variants: {
    variant: {
      solid: 'surface',
      glass: 'glass-panel overflow-hidden',
      /** A quieter plane — used where a card must not compete with the one beside it. */
      outline: 'bg-transparent ring-1 ring-border',
      ghost: 'bg-transparent shadow-none ring-0',
      /** Feature cards: the panel under an orange rule. */
      gradient: 'surface border-t-4 border-t-primary',
      /** An inset well inside another panel. */
      sunken: 'surface-sunken shadow-none',
    },
    interactive: {
      true: 'surface-interactive cursor-pointer',
      false: '',
    },
  },
  defaultVariants: { variant: 'solid', interactive: false },
});

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof cardVariants> {}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant, interactive, ...props }, ref) => (
    <div ref={ref} className={cn(cardVariants({ variant, interactive }), className)} {...props} />
  ),
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-5', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn('text-base font-semibold leading-tight tracking-[-0.01em]', className)}
      {...props}
    />
  ),
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('p-5 [&:not(:first-child)]:pt-0', className)} {...props} />
  ),
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex items-center gap-2 p-5 [&:not(:first-child)]:pt-0', className)}
      {...props}
    />
  ),
);
CardFooter.displayName = 'CardFooter';

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent, cardVariants };
