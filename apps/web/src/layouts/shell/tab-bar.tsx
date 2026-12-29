import * as React from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_LOCALE } from '@saarthi/shared';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { useLocale, useT } from '@/features/i18n';
import { useNavBadges } from './use-nav-badges';
import { useActiveNavPath, useVisibleNavigation } from './use-shell-navigation';

/** The first destinations of the menu within reach of a thumb, on a phone. */
export function TabBar() {
  const sections = useVisibleNavigation();
  const badges = useNavBadges();
  const activePath = useActiveNavPath();
  const { isDriver } = useAuth();
  const t = useT();
  const { locale } = useLocale();

  const items = React.useMemo(
    () => sections.flatMap((section) => section.items).slice(0, isDriver ? 4 : 5),
    [sections, isDriver],
  );

  if (items.length === 0) return null;

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-sidebar-border bg-sidebar lg:hidden">
      {items.map((item) => {
        const count = item.badgeKey ? badges[item.badgeKey] : 0;
        const Icon = item.icon;
        const isActive = activePath === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-h-[62px] min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[13px] font-medium transition-colors',
              'focus-visible:ring-inset focus-visible:ring-offset-0',
              isActive
                ? 'text-sidebar-foreground shadow-[inset_0_4px_hsl(var(--primary))]'
                : 'text-sidebar-muted',
            )}
          >
            <span className="relative">
              <Icon className="size-[22px]" />
              {count > 0 ? (
                <span className="absolute -right-1.5 -top-1 size-2 rounded-full bg-destructive" />
              ) : null}
            </span>
            <span className="max-w-full truncate px-1 leading-tight">
              {locale === DEFAULT_LOCALE ? (item.tabLabel ?? item.label) : t(item.label)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
