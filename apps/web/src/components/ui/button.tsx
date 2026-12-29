import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  [
    'relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold',
    'transition-all duration-200 ease-smooth',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-50',
    'active:scale-[0.985]',
    '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/85',
        outline:
          'bg-card ring-1 ring-inset ring-border-strong hover:bg-foreground hover:text-background hover:ring-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
        ghost: 'hover:bg-muted hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        accent: 'bg-accent text-accent-foreground hover:bg-accent/85',
        success: 'bg-success text-success-foreground hover:bg-success/85',
        // For controls floating over a map or imagery.
        glass: 'glass text-foreground hover:bg-muted',
        // An outlined control on the dark bar and dark bands, in either theme.
        stage: 'border border-white/15 text-white hover:bg-white hover:text-[#170900]',
        // The one action a page is for. Same orange as `default`, and it rises
        // a little under the pointer, like the buttons of the public website.
        gradient: 'bg-primary text-primary-foreground hover:-translate-y-0.5',
      },
      size: {
        // One step taller than before. The reference language buys its calm
        // with air, and a 40px control is the smallest that reads as roomy
        // while still fitting a dense operational toolbar.
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-md px-3 text-xs',
        lg: 'h-11 px-6',
        xl: 'h-[54px] px-7 text-base',
        bar: 'h-[46px] px-3 text-[15px] sm:px-5',
        icon: 'size-10',
        'icon-sm': 'size-9 rounded-md',
        'icon-lg': 'size-11',
      },
      /**
       * Fully round controls, for the pill chrome the reference language uses
       * on filter rows and floating map buttons. Additive — every existing
       * call site keeps the default rounding.
       */
      shape: {
        default: '',
        pill: 'rounded-full',
      },
    },
    compoundVariants: [
      // Beside an orange button of the same size, the outline is drawn in ink.
      { variant: 'outline', size: 'xl', className: 'ring-[1.5px] ring-foreground' },
    ],
    defaultVariants: { variant: 'default', size: 'default', shape: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner and blocks interaction while an action is in flight. */
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      shape,
      asChild = false,
      loading = false,
      children,
      disabled,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';

    if (asChild) {
      return (
        <Comp
          className={cn(buttonVariants({ variant, size, shape, className }))}
          ref={ref}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, shape, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {/* Always mounted, only shown while loading. Inserted on demand it went
            in front of the label's text node, which page translation swaps
            out, and React threw "insertBefore … not a child of this node". */}
        <Loader2 className={cn('animate-spin', !loading && 'hidden')} aria-hidden />
        {children}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
