import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Car,
  ChevronsUpDown,
  IdCard,
  Loader2,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
  Users,
} from 'lucide-react';
import { ProfileAudience, resolveProfileAudience } from '@saarthi/shared';
import { toast } from 'sonner';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * The icon beside the account name, by what the account is rather than a
 * building for everybody: a Personal holder is a person, not a company.
 */
const ACCOUNT_ICON: Record<ProfileAudience, React.ComponentType<{ className?: string }>> = {
  [ProfileAudience.PERSONAL]: UserRound,
  [ProfileAudience.DRIVER]: IdCard,
  [ProfileAudience.FLEET]: Truck,
  [ProfileAudience.MOBILITY]: Car,
  [ProfileAudience.SUPPLIER]: Store,
  [ProfileAudience.CUSTOMER]: ShoppingBag,
  [ProfileAudience.ASSOCIATION]: Users,
  [ProfileAudience.PLATFORM]: ShieldCheck,
};

interface DirectoryOrganization {
  id: string;
  name: string;
  type: string;
}

/** How many matches the admin search lists; the name narrows it further. */
const SEARCH_RESULTS = 8;
const SEARCH_DEBOUNCE_MS = 250;

function useDebounced(value: string, delayMs: number): string {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Which organization the session works in.
 *
 * A member switches between their own organizations. A platform admin can
 * also search every organization and work inside any of them, which is how
 * Saarthi's staff register and fit hardware such as an ESP32-CAM for a
 * customer: device registration is admin-only and belongs to the organization
 * the session is in. The API audits an admin entering one they are not a
 * member of.
 */
export function OrganizationSwitcher({ className }: { className?: string }) {
  const { session, switchOrganization, isPlatformAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [switching, setSwitching] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const term = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS);

  const directory = useQuery({
    queryKey: ['/admin/organizations', 'switcher', term],
    queryFn: () =>
      api.get<{ items: DirectoryOrganization[] }>('/admin/organizations', {
        page: 1,
        pageSize: SEARCH_RESULTS,
        ...(term ? { search: term } : {}),
      }),
    enabled: isPlatformAdmin && open,
    staleTime: 30_000,
  });

  const organizations = session?.organizations ?? [];
  const current = session?.organization ?? null;

  if (!current && !isPlatformAdmin) return null;

  const AccountIcon = current
    ? (ACCOUNT_ICON[
        resolveProfileAudience({
          roles: session?.user.roles ?? [],
          membershipRole: current.membershipRole,
          organizationType: current.type,
          isPersonalSeat: current.isPersonalSeat,
        })
      ] ?? Building2)
    : Building2;

  if (!isPlatformAdmin && organizations.length <= 1) {
    return (
      <div className={cn('inline-flex h-11 min-w-0 items-center bg-secondary px-4', className)}>
        <span className="truncate text-[15px] font-semibold">{current?.name}</span>
      </div>
    );
  }

  const handleSwitch = async (organizationId: string): Promise<void> => {
    setOpen(false);
    if (organizationId === current?.id) return;
    setSwitching(true);
    try {
      await switchOrganization(organizationId);
      // The cache is tenant-scoped; drop it rather than risk showing stale data.
      queryClient.clear();
      setSearch('');
      toast.success('Switched organization');
    } catch {
      toast.error('Could not switch organization');
    } finally {
      setSwitching(false);
    }
  };

  const ownIds = new Set(organizations.map((organization) => organization.id));
  const others = (directory.data?.items ?? []).filter(
    (organization) => !ownIds.has(organization.id),
  );

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          className={cn('h-11 min-w-0 max-w-[260px] gap-2.5 px-3.5 text-[15px]', className)}
          disabled={switching}
        >
          <AccountIcon className="size-4 shrink-0" />
          <span className="truncate">{current?.name ?? 'Choose organization'}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {organizations.length > 0 ? (
          <>
            <DropdownMenuLabel>Your organizations</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {organizations.map((organization) => (
              <DropdownMenuItem
                key={organization.id}
                onSelect={() => void handleSwitch(organization.id)}
                className={cn(organization.id === current?.id && 'bg-secondary')}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm">{organization.name}</p>
                  <p className="truncate text-2xs text-muted-foreground">
                    {organization.membershipRole.replace(/_/g, ' ').toLowerCase()}
                  </p>
                </div>
              </DropdownMenuItem>
            ))}
          </>
        ) : null}

        {isPlatformAdmin ? (
          <>
            {organizations.length > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel>All organizations</DropdownMenuLabel>
            <div className="relative px-2 pb-2">
              <Search className="pointer-events-none absolute left-4 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                // The menu's type-to-select would otherwise take the keystrokes.
                onKeyDown={(event) => event.stopPropagation()}
                placeholder="Search by name"
                aria-label="Search organizations"
                className="h-8 pl-7 text-sm"
                autoFocus
              />
            </div>
            {directory.isLoading ? (
              <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Searching
              </div>
            ) : directory.isError ? (
              <p className="px-3 py-2 text-xs text-destructive">Could not load organizations.</p>
            ) : others.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">No organization matches.</p>
            ) : (
              others.map((organization) => (
                <DropdownMenuItem
                  key={organization.id}
                  onSelect={() => void handleSwitch(organization.id)}
                  className={cn(organization.id === current?.id && 'bg-secondary')}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm">{organization.name}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {organization.type.replace(/_/g, ' ').toLowerCase()}
                    </p>
                  </div>
                </DropdownMenuItem>
              ))
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
