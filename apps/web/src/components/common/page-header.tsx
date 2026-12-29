import * as React from 'react';
import { motion } from '@/components/motion';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Small label above the title — section or breadcrumb context. */
  eyebrow?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={cn('space-y-5', className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <motion.div
          className="min-w-0 space-y-1"
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        >
          {eyebrow ? <p className="text-[15px] font-semibold text-primary">{eyebrow}</p> : null}
          <h1 className="text-[clamp(28px,2.8vw,42px)] font-bold leading-[1.08] tracking-[-0.05em] [word-spacing:0.1em]">
            {title}
          </h1>
          {description ? <p className="text-[15px] text-muted-foreground">{description}</p> : null}
        </motion.div>

        {actions ? (
          <motion.div
            className="flex shrink-0 flex-wrap items-center gap-2"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          >
            {actions}
          </motion.div>
        ) : null}
      </div>
      {children}
    </header>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.02em]">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A horizontally scrolling row of filter chips. */
export function FilterBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'fade-edge-r -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 scrollbar-none',
        className,
      )}
    >
      {children}
    </div>
  );
}
