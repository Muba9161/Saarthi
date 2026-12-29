import { Link } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Radio } from 'lucide-react';
import type { NavItem } from '@/app/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/features/i18n';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useNavBadges, type NavBadges } from './use-nav-badges';
import { useActiveNavPath, useVisibleNavigation } from './use-shell-navigation';

function CountSquare({ count, urgent }: { count: number; urgent: boolean }) {
  return (
    <span
      className={cn(
        'tabular ml-auto min-w-6 shrink-0 px-1 text-center text-[13px] font-bold leading-6',
        urgent
          ? 'bg-destructive text-destructive-foreground'
          : 'bg-primary text-primary-foreground',
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function MenuLink({
  item,
  badges,
  isActive,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  badges: NavBadges;
  /** Decided by `useActiveNavPath`, not by the link itself. */
  isActive: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const count = item.badgeKey ? badges[item.badgeKey] : 0;
  const Icon = item.icon;
  const t = useT();

  /*
   * A plain `Link` with the active state applied by hand, rather than
   * `NavLink`'s render-prop form, which would be the natural way to write this.
   *
   * Two reasons. `NavLink` decides active on its own and would disagree with
   * `useActiveNavPath`, putting `aria-current` on two links while only one is
   * styled. And the collapsed rail wraps each link in a Radix tooltip trigger,
   * whose `asChild` merges className by joining the two values as strings:
   * handed a function it writes the function's source into the class attribute.
   * A plain string merges correctly.
   */
  const link = (
    <Link
      to={item.to}
      aria-current={isActive ? 'page' : undefined}
      onClick={onNavigate}
      // Collapsing drops the visible label, so the icon needs its own name.
      {...(collapsed ? { 'aria-label': t(item.label) } : {})}
      className={cn(
        'relative flex min-h-[50px] items-center gap-3 text-[17px] leading-tight transition-colors duration-200 lg:min-h-11 lg:text-[15px]',
        'focus-visible:ring-inset focus-visible:ring-offset-0',
        collapsed ? 'justify-center px-0' : 'py-1.5 pl-gutter pr-3.5',
        isActive
          ? 'bg-sidebar-accent font-semibold text-sidebar-foreground'
          : 'font-medium text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground',
      )}
    >
      {isActive ? (
        <span
          className="absolute inset-y-0 left-0 w-[5px] bg-primary"
          data-active-bar
          aria-hidden
        />
      ) : null}

      <Icon className={cn('size-[18px] shrink-0', isActive && 'text-primary')} />

      {!collapsed ? (
        <span className="min-w-0 [overflow-wrap:anywhere]">{t(item.label)}</span>
      ) : null}

      {count > 0 ? (
        collapsed ? (
          <span className="absolute right-4 top-2 size-2 rounded-full bg-destructive" />
        ) : (
          <CountSquare count={count} urgent={item.badgeKey === 'sos'} />
        )
      ) : null}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" className="font-medium">
        {t(item.label)}
        {count > 0 ? ` (${count})` : ''}
      </TooltipContent>
    </Tooltip>
  );
}

/** The plan, and whether the positions on screen are simulated. */
function PlanLine() {
  const { session } = useAuth();
  const subscription = session?.subscription;
  if (!subscription) return null;

  return (
    <div className="min-w-0 flex-1 py-2.5">
      <p className="text-[13px] leading-tight text-sidebar-muted">Current plan</p>
      <p className="truncate text-sm font-semibold text-sidebar-foreground">
        {subscription.planName}
      </p>
      {session?.demoMode ? (
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-primary">
          <Radio className="size-3 shrink-0" />
          Demo mode, simulated GPS
        </p>
      ) : null}
    </div>
  );
}

/**
 * The menu down the left, and inside the phone's drawer.
 *
 * Collapsed, it is a rail of icons, each named by its tooltip.
 */
export function SideMenu({
  collapsed,
  onToggleCollapse,
  onNavigate,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}) {
  const badges = useNavBadges();
  const sections = useVisibleNavigation();
  const activePath = useActiveNavPath();
  const t = useT();

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <nav className="min-h-0 flex-1 overflow-y-auto pb-7 pt-[18px]">
        {sections.map((section, index) => (
          <div key={section.title}>
            {!collapsed ? (
              <p
                className={cn(
                  'pb-1.5 pl-gutter pr-3.5 text-[13px] font-semibold leading-normal text-sidebar-muted',
                  index > 0 && 'pt-4',
                )}
              >
                {t(section.title)}
              </p>
            ) : index > 0 ? (
              <Separator className="my-2 bg-sidebar-border" />
            ) : null}
            {section.items.map((item) => (
              <MenuLink
                key={item.to}
                item={item}
                badges={badges}
                isActive={activePath === item.to}
                {...(collapsed ? { collapsed } : {})}
                {...(onNavigate ? { onNavigate } : {})}
              />
            ))}
          </div>
        ))}
        {/* No account block here: account destinations live in the profile
            menu in the header, which is visible at every width. */}
      </nav>

      <div
        className={cn(
          'flex shrink-0 items-center gap-2 border-t border-sidebar-border',
          collapsed ? 'justify-center py-1.5' : 'pl-gutter pr-1.5',
        )}
      >
        {!collapsed ? <PlanLine /> : null}
        {onToggleCollapse ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            className="ml-auto shrink-0 text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
            aria-label={collapsed ? t('Expand navigation') : t('Collapse navigation')}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
