import * as React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, LogOut, QrCode, Wallet } from 'lucide-react';
import { canJoinReferralProgram, formatCurrency, humanizeEnum, initialsOf } from '@saarthi/shared';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/features/i18n';
import { MediaImage } from '@/features/media/media-image';
import { useWallet } from '@/features/wallet/use-wallet';
import { useQrRcVisibility } from '@/features/qr/use-qr-rc-visibility';
import { AnimatedNumber } from '@/components/motion';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useVisibleAccountNavigation } from './use-nav-visibility';

/**
 * The profile photograph, or the person's initials on the brand colour.
 *
 * Media like any other: fetched with the session token rather than referenced
 * by address, so it cannot be an `<img src>`. No `variant` is asked for: the
 * URL mirrored onto the user already names the rendition it wants.
 */
function UserAvatar({ className }: { className: string }) {
  const { session } = useAuth();
  const t = useT();
  const user = session?.user;
  const names = (user?.fullName ?? '').trim().split(/\s+/);

  return (
    <Avatar className={className}>
      <MediaImage
        source={user?.avatarUrl}
        alt={user?.fullName ?? t('Your profile photo')}
        className="aspect-square size-full object-cover"
        fallback={
          <AvatarFallback className="bg-primary text-[15px] font-bold text-primary-foreground">
            {initialsOf(names[0], names.length > 1 ? names.at(-1) : null)}
          </AvatarFallback>
        }
      />
    </Avatar>
  );
}

/** Who is signed in, and as what: the person, their organization and role, and the plan. */
function ProfileCard() {
  const { session } = useAuth();
  const user = session?.user;
  const organization = session?.organization;
  const planName = session?.subscription?.planName;

  return (
    <div className="flex items-center gap-3 bg-secondary p-3">
      <UserAvatar className="size-12 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user?.fullName}</p>
        <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
        {organization && !organization.isPersonalSeat ? (
          <p className="truncate text-2xs text-muted-foreground">
            {organization.name} · {humanizeEnum(organization.membershipRole)}
          </p>
        ) : null}
        {planName ? (
          <Badge variant="secondary" size="sm" className="mt-1.5">
            {planName}
          </Badge>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The wallet at a glance, linking to where its rewards come from — Refer & earn,
 * or a Saarthi Rahi's Earnings.
 *
 * Rendered inside the open menu only, so the wallet is fetched when the menu
 * is opened rather than on every screen. A real menu item, so it is reachable
 * with the arrow keys like the rest.
 */
function WalletStrip({ to }: { to: string }) {
  const wallet = useWallet();
  const data = wallet.data;

  return (
    <DropdownMenuItem
      asChild
      // The shared item style turns a highlighted item muted; on this orange
      // block the highlight is a thin inner edge and the text stays dark.
      className="mt-2 p-0 focus:bg-primary focus:text-primary-foreground data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-black/40"
    >
      <Link
        to={to}
        className="group flex items-center gap-3 bg-primary p-3 text-primary-foreground"
      >
        <Wallet className="size-6 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium">
            Wallet balance
          </span>
          {data ? (
            <>
              <AnimatedNumber
                value={data.available}
                format={(value) => formatCurrency(Math.round(value))}
                className="block text-lg font-semibold tabular-nums leading-tight"
              />
              {data.held > 0 ? (
                <span className="block text-[13px]">
                  +{formatCurrency(data.held)} unlocking soon
                </span>
              ) : null}
            </>
          ) : wallet.isLoading ? (
            <Skeleton className="mt-1 h-5 w-20 bg-black/15" />
          ) : (
            <span className="block text-sm">Open your wallet</span>
          )}
        </span>
        <ChevronRight
          className="size-4 shrink-0 opacity-70 transition-transform duration-200 group-hover:translate-x-0.5 group-focus:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </DropdownMenuItem>
  );
}

/**
 * The profile menu in the top bar — the one home of account navigation.
 *
 * Opens on a profile card and the wallet balance; then the groups (Account,
 * Business, Security and Legal), each shown only when it has something this user can open. Items are real links, so they
 * can be opened in a new tab and read as links to assistive technology, and
 * Radix supplies the keyboard model (arrow keys, type-ahead, Escape).
 *
 * The content scrolls within the space Radix measures below the trigger, so on
 * a short phone screen the lower groups and Sign out stay reachable.
 */
export function AccountMenu(): React.ReactElement {
  const { session, logout } = useAuth();
  const sections = useVisibleAccountNavigation();
  const rcOnQr = useQrRcVisibility();
  const t = useT();
  // Everybody has a wallet: Refer & Earn pays into it, and so does a
  // Saarthi Rahi's every successful referral.
  const walletHome = canJoinReferralProgram(session?.user.roles ?? [])
    ? '/referrals'
    : '/sales/earnings';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={t('Account menu')}>
          <UserAvatar className="size-11" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        collisionPadding={8}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 overflow-y-auto"
      >
        <div className="p-1">
          <ProfileCard />
          <WalletStrip to={walletHome} />
        </div>

        {sections.map((section) => (
          <React.Fragment key={section.title}>
            <DropdownMenuSeparator />
            <DropdownMenuGroup aria-label={t(section.title)}>
              <DropdownMenuLabel className="pb-1 pt-2 text-2xs">{t(section.title)}</DropdownMenuLabel>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to}>
                      <Icon className="size-4" aria-hidden />
                      <span className="truncate">{t(item.label)}</span>
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </React.Fragment>
        ))}

        {/*
          RC details on QR scans: off by default, and flipping it either way
          asks for the secure PIN. The prompt is rendered beside the menu, not
          in it, because the menu closes as soon as the item is chosen.
        */}
        {rcOnQr.available ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              role="menuitemcheckbox"
              aria-checked={rcOnQr.enabled}
              disabled={rcOnQr.loading || rcOnQr.pending}
              onSelect={() => rcOnQr.setEnabled(!rcOnQr.enabled)}
            >
              <QrCode className="size-4" aria-hidden />
              <span className="flex-1 truncate">{t('RC details on QR scans')}</span>
              <Switch
                checked={rcOnQr.enabled}
                tabIndex={-1}
                aria-hidden
                className="pointer-events-none"
              />
            </DropdownMenuItem>
          </>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void logout()}>
          <LogOut className="size-4" aria-hidden />
          {t('Sign out')}
        </DropdownMenuItem>
      </DropdownMenuContent>

      {rcOnQr.dialog}
    </DropdownMenu>
  );
}
