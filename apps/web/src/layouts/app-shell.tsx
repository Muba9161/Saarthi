import * as React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { FestiveBand } from '@/features/festive';
import { FleetWelcomeDialog } from '@/features/fleet/fleet-welcome-dialog';
import { ArchivedAccountScreen } from '@/features/subscriptions/archived-account-screen';
import { BillingBanner } from '@/features/subscriptions/billing-banner';
import { SplashScreen } from '@/components/common/splash';
import { PageTransition } from '@/components/motion';
import { CriticalAlerts } from './shell/critical-alerts';
import { PhoneMenu } from './shell/phone-menu';
import { ShellHeader } from './shell/shell-header';
import { SideMenu } from './shell/side-menu';
import { TabBar } from './shell/tab-bar';

/**
 * The signed-in shell: a header across the top, the menu down the left
 * (collapsible to icons), the page beside it. Under `lg` the menu opens over
 * the page and the main destinations sit in a tab bar at the bottom.
 */

const SIDEBAR_STORAGE_KEY = 'saarthi.sidebar.collapsed';

// Storage throws when the browser blocks site data. This is read on the
// shell's first render, so unguarded it took down every signed-in screen.
function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function storeSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  } catch {
    // Not remembered across visits; the toggle still works for this one.
  }
}

/** SOS and the association's emergency desk: no festive decoration there. */
function isEmergencyPath(pathname: string): boolean {
  return /^\/(sos|driver\/sos|association)(\/|$)/.test(pathname);
}

export function AppShell() {
  const { status, session } = useAuth();
  // Archived for non-payment: every screen gives way to the renewal screen.
  const archived = session?.organization?.billingArchivedAt ? session.organization : null;
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(readSidebarCollapsed);
  const location = useLocation();

  // Close the phone's menu whenever the route changes.
  React.useEffect(() => setMenuOpen(false), [location.pathname]);

  const toggleCollapse = React.useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous;
      storeSidebarCollapsed(next);
      return next;
    });
  }, []);

  if (status === 'loading') {
    return <SplashScreen label="Restoring your session…" />;
  }

  return (
    <div className="flex h-full flex-col bg-canvas">
      <ShellHeader menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            'hidden shrink-0 overflow-hidden border-r border-sidebar-border transition-[width] duration-300 ease-smooth lg:block',
            collapsed ? 'w-[72px]' : 'w-[clamp(216px,17vw,256px)]',
          )}
        >
          <SideMenu {...(collapsed ? { collapsed } : {})} onToggleCollapse={toggleCollapse} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <CriticalAlerts />
          {archived ? null : <BillingBanner />}

          <main className="flex-1 overflow-y-auto pb-20 lg:pb-0">
            {/* The festival's garland, scrolling away with the page. Never on an
                emergency screen: an SOS must not look like a celebration. */}
            {isEmergencyPath(location.pathname) ? null : (
              <FestiveBand className="-mb-6 opacity-95" />
            )}
            <div className="mx-auto w-full max-w-[1760px] px-page pb-10 pt-page-top">
              {archived ? (
                <ArchivedAccountScreen dataPurgeAt={archived.dataPurgeAt ?? null} />
              ) : (
                <PageTransition key={location.pathname}>
                  <Outlet />
                </PageTransition>
              )}
            </div>
          </main>
        </div>
      </div>

      <PhoneMenu open={menuOpen} onOpenChange={setMenuOpen} />
      <TabBar />
      {/* Once, straight after an owner registers: their joining code. */}
      <FleetWelcomeDialog />
    </div>
  );
}
