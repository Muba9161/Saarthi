import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * The parts every account page is built from. The frame around them is
 * `layouts/auth/auth-layout.tsx`.
 */

/** Holds one account form. `auth-fields` gives its fields their size (wizard.css). */
export function AuthCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={cn('glass-fields auth-fields', className)}>{children}</section>;
}

/** Eyebrow, title and one line of context. */
export function AuthHeading({
  eyebrow,
  title,
  description,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      {eyebrow ? <p className="text-[15px] font-semibold text-primary">{eyebrow}</p> : null}
      <h1 className="display-title mb-2 mt-1.5">{title}</h1>
      {description ? (
        <p className="text-[17px] leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

/** A hairline with a word in it: "New to Vahak?". */
export function AuthDivider({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3.5" role="presentation">
      <span className="h-px flex-1 bg-border" />
      {children ? <span className="text-[15px] text-muted-foreground">{children}</span> : null}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
