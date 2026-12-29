import { Link, useNavigate } from 'react-router-dom';
import { Bell, LifeBuoy, Menu, Store } from 'lucide-react';
import { Feature, Permission } from '@saarthi/shared';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { AppearanceMenu } from '@/features/theme/appearance-menu';
import { LanguageMenu, useT } from '@/features/i18n';
import { useRealtime } from '@/hooks/use-realtime';
import { BrandLockup } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { AccountMenu } from '../account-menu';
import { OrganizationSwitcher } from '../organization-switcher';
import { useNavBadges } from './use-nav-badges';

/** Whether live updates are arriving. */
function LiveState() {
  const { connected } = useRealtime();
  const t = useT();

  return (
    <span
      className={cn(
        'mr-2.5 hidden items-center gap-2 text-[15px] font-semibold md:inline-flex',
        connected ? 'text-success' : 'text-muted-foreground',
      )}
      title={connected ? 'Live updates connected' : 'Reconnecting to live updates…'}
    >
      <span
        className={cn('size-[9px] rounded-full bg-current', connected && 'animate-pulse')}
        aria-hidden
      />
      {connected ? t('Live') : t('Offline')}
    </span>
  );
}

/**
 * The resale marketplace: a destination for every kind of account that may
 * browse it, so it sits with the header's tools rather than in one account's
 * menu.
 */
export function MarketplaceButton({ className }: { className?: string }) {
  const { can, hasFeature } = useAuth();
  const navigate = useNavigate();

  if (!can(Permission.RESALE_BROWSE) || !hasFeature(Feature.RESALE_MARKETPLACE)) return null;

  return (
    <Button
      variant="ghost"
      size="icon-lg"
      onClick={() => navigate('/marketplace/vehicles')}
      aria-label="Vehicle marketplace"
      title="Vehicles for sale"
      className={className}
    >
      <Store className="size-5" />
    </Button>
  );
}

function NotificationsButton() {
  const navigate = useNavigate();
  const { notifications } = useNavBadges();

  return (
    <Button
      variant="ghost"
      size="icon-lg"
      onClick={() => navigate('/notifications')}
      aria-label={`Notifications${notifications > 0 ? ` (${notifications} unread)` : ''}`}
      className="relative"
    >
      <Bell className="size-5" />
      {notifications > 0 ? (
        <span className="absolute right-2.5 top-2.5 size-[9px] rounded-full bg-primary ring-2 ring-sidebar" />
      ) : null}
    </Button>
  );
}

/**
 * The header over every signed-in screen.
 *
 * On a phone there is room for the name, the bell, the account and the menu
 * button; the organization, language, appearance and marketplace controls move
 * into the menu (see `phone-menu.tsx`).
 */
export function ShellHeader({
  menuOpen,
  onOpenMenu,
}: {
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  const { hasDriverProfile } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="z-30 flex h-header shrink-0 items-center gap-[clamp(12px,1.8vw,26px)] border-b border-sidebar-border bg-sidebar px-gutter text-sidebar-foreground">
      <Link to="/" aria-label="VorldX Vahak">
        {/* A driver's phone keeps the mark and gives the name's room to SOS. */}
        <BrandLockup textClassName={hasDriverProfile ? 'hidden sm:block' : 'max-[359px]:hidden'} />
      </Link>

      <OrganizationSwitcher className="hidden md:inline-flex" />

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <LiveState />
        <MarketplaceButton className="hidden md:inline-flex" />

        {/* Whoever is behind the wheel, including an owner driving his own car.
            An SOS button that appears only for employees would be missing from
            the screen of the one person most likely to be alone on the road. */}
        {hasDriverProfile ? (
          <Button
            variant="destructive"
            className="h-11 gap-1.5"
            onClick={() => navigate('/driver/sos')}
          >
            <LifeBuoy />
            SOS
          </Button>
        ) : null}

        <NotificationsButton />
        <span className="hidden md:contents">
          <LanguageMenu />
          <AppearanceMenu />
        </span>
        <AccountMenu />

        <Button
          variant="ghost"
          size="icon-lg"
          className="lg:hidden"
          onClick={onOpenMenu}
          aria-label="Open navigation"
          aria-expanded={menuOpen}
        >
          <Menu className="size-6" />
        </Button>
      </div>
    </header>
  );
}
