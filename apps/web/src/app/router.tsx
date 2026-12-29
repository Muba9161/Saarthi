import * as React from 'react';
import {
  Navigate,
  Outlet,
  createBrowserRouter,
  useLocation,
  useMatches,
  useRouteError,
} from 'react-router-dom';
import { AppShell } from '@/layouts/app-shell';
import { RunningCostsTabs } from '@/features/fleet/running-costs-tabs';
import { AuthLayout } from '@/layouts/auth/auth-layout';
import { PublicLayout } from '@/layouts/public/public-layout';
import { useAuth } from '@/features/auth/auth-context';
import { movedAuthHref } from '@/features/auth-views';
import { useT } from '@/features/i18n';
import { LoadingState } from '@/components/common/states';
import { SplashScreen, useHoldBootSplash } from '@/components/common/splash';
import { NotFoundPage } from '@/pages/not-found';
import { RouteErrorPage } from '@/pages/route-error';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from '@/pages/lazy-pages';
import { NOT_FOUND_HANDLE, bindRouteSeo, isNotFoundHandle } from '@/features/seo';

/**
 * Routing.
 *
 * Feature pages are code-split so the driver app does not download the fleet
 * analytics bundle. `RequireAuth` gates the shell; individual pages re-check
 * their own permissions, and the API is authoritative regardless.
 */

/**
 * A page's code still downloading. On the first load that happens behind the
 * boot splash, so it holds the splash rather than lifting it onto a spinner;
 * on every navigation after, it is the spinner.
 */
function PageLoading({ className }: { className: string }) {
  const holdingBoot = useHoldBootSplash();
  return holdingBoot ? null : <LoadingState className={className} />;
}

const suspendedPage = (Component: React.ComponentType) => (
  <React.Suspense fallback={<PageLoading className="min-h-[60vh]" />}>
    <Component />
  </React.Suspense>
);

const lazyPage = (loader: () => Promise<{ default: React.ComponentType }>) =>
  suspendedPage(React.lazy(loader));

/** The address this page load arrived on, before the router moved anywhere. */
const ARRIVED_AT = window.location.pathname;

/**
 * The root path: the public website when signed out, the app when signed in.
 *
 * The website is a static page of its own (`apps/site`), which the server
 * answers `/` with, so a signed-out visitor who comes back here leaves the app
 * with a real page load. Where the server handed out the app itself for `/`,
 * as the development server does, loading it again would go round in circles;
 * they get the sign-in page instead.
 */
function RootPage() {
  const { status } = useAuth();
  const leaving = status === 'unauthenticated' && ARRIVED_AT !== '/';

  React.useEffect(() => {
    if (leaving) window.location.assign('/');
  }, [leaving]);

  // The boot splash has just handed over, so this continues it rather than
  // cutting to a spinner.
  if (status === 'loading' || leaving) return <SplashScreen />;
  return status === 'authenticated' ? <HomeRedirect /> : <Navigate to="/login" replace />;
}

/**
 * Around every route: sends an older `?auth=` address, which opened the
 * account forms over a page, on to the account pages.
 */
function RootLayout() {
  const { status } = useAuth();
  const movedTo = movedAuthHref(useLocation());

  if (movedTo && status === 'unauthenticated') return <Navigate to={movedTo} replace />;
  return <Outlet />;
}

function RequireAuth() {
  const { status } = useAuth();
  const t = useT();
  const { pathname, search } = useLocation();
  const notFound = useMatches().some((match) => isNotFoundHandle(match.handle));

  if (status === 'loading') return <SplashScreen label={t('Checking your session')} />;
  if (status === 'unauthenticated') {
    // A URL that is no page at all is a 404 for everyone. Sending a signed-out
    // visitor to sign in first would imply the page exists behind the wall,
    // and it hands crawlers a sign-in form for every mistyped link.
    if (notFound) {
      return (
        <main className="flex min-h-screen items-center justify-center px-4">
          <NotFoundPage />
        </main>
      );
    }
    // Back to this page once signed in.
    return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  }
  return <Outlet />;
}

/** Sends each account type to the home screen that suits it. */
function HomeRedirect() {
  const { isDriver, isPlatformAdmin, session } = useAuth();

  if (isDriver) return <Navigate to="/driver" replace />;
  if (isPlatformAdmin && !session?.organization) return <Navigate to="/admin" replace />;
  /*
   * A Saarthi Rahi's home is their pipeline.
   *
   * Below the admin check so operations staff who also carry a GODID still
   * land on the platform overview, and above the fleet dashboard because a
   * Saarthi Rahi has no fleet — that screen would be empty for them.
   */
  if (session?.user.roles.includes('SALESMAN')) return <Navigate to="/sales" replace />;
  // An association has no fleet dashboard to land on — its home is the queue.
  if (session?.organization?.type === 'TRUCK_ASSOCIATION') {
    return <Navigate to="/association" replace />;
  }
  return <Navigate to="/dashboard" replace />;
}

function RouteError({ inline = false }: { inline?: boolean }) {
  const error = useRouteError();
  return <RouteErrorPage error={error} inline={inline} />;
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <RootPage />, errorElement: <RouteError /> },

      /*
       * Pages a stranger opens from a link or a sticker, with no account.
       *
       * Registered outside `RequireAuth` on purpose: sent to sign in first,
       * these people would simply close the page. Nothing is trusted to the
       * client on any of them; the API decides what an anonymous caller sees,
       * and signing in only widens it.
       */
      {
        element: <PublicLayout footer={false} />,
        errorElement: <RouteError />,
        children: [
          // A vehicle's or driver's printed QR, scanned by an officer, a loading
          // supervisor or a customer at a gate.
          { path: '/q/:token', element: lazyPage(() => import('@/pages/qr/public-scan')) },
          // "Share my ride", followed by family on WhatsApp. The token is the
          // only key, and `/live/` is marked noindex in `features/seo`.
          { path: '/live/:token', element: lazyPage(() => import('@/pages/live/live-ride')) },
        ],
      },
      {
        element: <PublicLayout />,
        errorElement: <RouteError />,
        children: [
          // A Saarthi Rahi's referral link. Who is credited is decided by the
          // API at registration, so a hand-edited address credits nobody.
          { path: '/r/:code', element: lazyPage(() => import('@/pages/sales/referral-landing')) },
          { path: '/apps', element: lazyPage(() => import('@/pages/apps')) },
          // Read before joining, linked from the consent box in registration,
          // and by a regulator or lawyer who has the address and nothing else.
          { path: '/terms', element: lazyPage(() => import('@/pages/legal/terms')) },
          { path: '/privacy', element: lazyPage(() => import('@/pages/legal/privacy')) },
        ],
      },
      {
        element: <AuthLayout />,
        errorElement: <RouteError />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/reset-password', element: <ResetPasswordPage /> },
          // A Saarthi Rahi joining with their GODID.
          { path: '/sales/join', element: lazyPage(() => import('@/pages/sales/join')) },
        ],
      },
      {
        element: <RequireAuth />,
        errorElement: <RouteError />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                /*
                 * Every page sits under its own error boundary, inside the shell.
                 *
                 * Without this the nearest boundary was `RequireAuth`, above the
                 * shell, so one failing widget replaced the whole app (navigation
                 * included) and only a reload got the user back. Here the sidebar
                 * and header survive, and moving to any other page clears it.
                 */
                errorElement: <RouteError inline />,
                children: [
                  { path: '/dashboard', element: lazyPage(() => import('@/pages/dashboard')) },

                  // Fleet
                  {
                    path: '/fleet/trucks',
                    element: lazyPage(() => import('@/pages/fleet/trucks')),
                  },
                  {
                    path: '/fleet/trucks/:id',
                    element: lazyPage(() => import('@/pages/fleet/truck-detail')),
                  },
                  {
                    path: '/fleet/drivers',
                    element: lazyPage(() => import('@/pages/fleet/drivers')),
                  },
                  {
                    path: '/fleet/drivers/:id',
                    element: lazyPage(() => import('@/pages/fleet/driver-detail')),
                  },
                  {
                    // Retired: RC details live on each vehicle's page, with the free
                    // basic fetch and the ₹20 full details. Kept as a redirect so an
                    // old bookmark lands on the vehicles list, not a 404.
                    path: '/fleet/rc-lookup',
                    element: <Navigate to="/fleet/vehicles" replace />,
                  },
                  {
                    path: '/fleet/maintenance',
                    element: lazyPage(() => import('@/pages/fleet/maintenance')),
                  },
                  {
                    path: '/fleet/terminal-approvals',
                    element: lazyPage(() => import('@/pages/fleet/terminal-approvals')),
                  },

                  /*
                The fleet-wide running-cost roll-ups, behind one menu entry.

                A pathless layout route, so every path below is exactly what it was
                before — the dashboard's links, the notification `actionUrl`s the
                API sends for toll, and any bookmark all still resolve. All the
                layout adds is the strip that switches between them.
              */
                  {
                    element: <RunningCostsTabs />,
                    children: [
                      {
                        path: '/fleet/documents',
                        element: lazyPage(() => import('@/pages/fleet/documents')),
                      },
                      {
                        path: '/fleet/fuel',
                        element: lazyPage(() => import('@/pages/fleet/fuel')),
                      },
                      {
                        path: '/fleet/expenses',
                        element: lazyPage(() => import('@/pages/fleet/expenses')),
                      },
                      {
                        path: '/fleet/loans',
                        element: lazyPage(() => import('@/pages/fleet/loans')),
                      },
                      {
                        path: '/fleet/toll',
                        element: lazyPage(() => import('@/pages/fleet/toll')),
                      },
                    ],
                  },

                  // Outside the strip on purpose: a single loan is a detail screen
                  // reached from the list, not a fifth peer of it.
                  {
                    path: '/fleet/loans/:id',
                    element: lazyPage(() => import('@/pages/fleet/loan-detail')),
                  },

                  // Operations
                  {
                    path: '/tracking',
                    element: lazyPage(() => import('@/pages/tracking/live-map')),
                  },
                  { path: '/trips', element: lazyPage(() => import('@/pages/trips/trips')) },
                  {
                    path: '/trips/:id',
                    element: lazyPage(() => import('@/pages/trips/trip-detail')),
                  },
                  { path: '/orders', element: lazyPage(() => import('@/pages/orders/orders')) },
                  {
                    path: '/orders/new',
                    element: lazyPage(() => import('@/pages/orders/new-order')),
                  },
                  {
                    path: '/orders/:id',
                    element: lazyPage(() => import('@/pages/orders/order-detail')),
                  },
                  {
                    path: '/marketplace',
                    element: lazyPage(() => import('@/pages/marketplace/requirements')),
                  },

                  /*
                   * Requirements — the customer's cross-category front door, and the
                   * board the businesses that serve it bid on.
                   *
                   * `/requirements/board` is declared before `/requirements/:id` so
                   * "board" is matched as the route it is rather than as an id.
                   */
                  {
                    path: '/requirements',
                    element: lazyPage(() => import('@/pages/requirements/requirements')),
                  },
                  {
                    path: '/requirements/new',
                    element: lazyPage(() => import('@/pages/requirements/new-requirement')),
                  },
                  {
                    path: '/requirements/board',
                    element: lazyPage(() => import('@/pages/requirements/board')),
                  },
                  {
                    path: '/requirements/board/:id',
                    element: lazyPage(() => import('@/pages/requirements/requirement-detail')),
                  },
                  {
                    path: '/requirements/:id',
                    element: lazyPage(() => import('@/pages/requirements/requirement-detail')),
                  },
                  {
                    path: '/browse',
                    element: lazyPage(() => import('@/pages/marketplace/browse')),
                  },
                  {
                    path: '/marketplace/vehicles',
                    element: lazyPage(() => import('@/pages/resale/marketplace')),
                  },
                  {
                    path: '/supplier/materials',
                    element: lazyPage(() => import('@/pages/supplier/materials')),
                  },
                  {
                    path: '/supplier/materials/new',
                    element: lazyPage(() => import('@/pages/supplier/new-product')),
                  },

                  // Generalized vehicles
                  {
                    path: '/fleet/vehicles',
                    element: lazyPage(() => import('@/pages/fleet/vehicles')),
                  },
                  // The type-aware detail screen. `/fleet/trucks/:id` renders the same
                  // page, so a car opened from either list is presented as a car.
                  {
                    path: '/fleet/vehicles/:id',
                    element: lazyPage(() => import('@/pages/fleet/vehicle-detail')),
                  },
                  {
                    path: '/fleet/vehicles/:id/telemetry',
                    element: lazyPage(() => import('@/pages/telemetry/vehicle-telemetry')),
                  },

                  // Hardware & telemetry
                  { path: '/devices', element: lazyPage(() => import('@/pages/devices/devices')) },
                  {
                    path: '/devices/:id',
                    element: lazyPage(() => import('@/pages/devices/device-detail')),
                  },
                  {
                    path: '/telemetry/alerts',
                    element: lazyPage(() => import('@/pages/telemetry/alerts')),
                  },

                  // Travel — customer
                  { path: '/travel', element: lazyPage(() => import('@/pages/travel/search')) },
                  {
                    path: '/travel/packages/:id',
                    element: lazyPage(() => import('@/pages/travel/package-detail')),
                  },
                  {
                    path: '/travel/bookings',
                    element: lazyPage(() => import('@/pages/travel/bookings')),
                  },
                  {
                    path: '/travel/bookings/:id',
                    element: lazyPage(() => import('@/pages/travel/booking-detail')),
                  },

                  // Travel — provider
                  {
                    path: '/travel/provider/packages',
                    element: lazyPage(() => import('@/pages/travel/provider-packages')),
                  },
                  {
                    path: '/travel/provider/bookings',
                    element: lazyPage(() => import('@/pages/travel/provider-bookings')),
                  },

                  // Truck association
                  {
                    path: '/association',
                    element: lazyPage(() => import('@/pages/association/dashboard')),
                  },
                  {
                    path: '/association/alerts/:id',
                    element: lazyPage(() => import('@/pages/association/alert-detail')),
                  },

                  // Safety
                  { path: '/sos', element: lazyPage(() => import('@/pages/sos/incidents')) },
                  {
                    path: '/sos/:id',
                    element: lazyPage(() => import('@/pages/sos/incident-detail')),
                  },
                  { path: '/nearby', element: lazyPage(() => import('@/pages/nearby/nearby')) },

                  // Intelligence
                  {
                    path: '/analytics',
                    element: lazyPage(() => import('@/pages/analytics/analytics')),
                  },
                  { path: '/copilot', element: lazyPage(() => import('@/pages/ai/copilot')) },

                  // Demo
                  {
                    path: '/simulator',
                    element: lazyPage(() => import('@/pages/simulator/simulator')),
                  },

                  // Driver app
                  { path: '/driver', element: lazyPage(() => import('@/pages/driver/home')) },
                  /*
                   * The driver's own scanner.
                   *
                   * Inside the authenticated shell, unlike `/q/:token` above, and that
                   * is the whole point of it: a sign-on request has to be made by a
                   * signed-in driver. Sending them out to the phone's camera app meant
                   * landing back in whichever browser the OS preferred, often without a
                   * session, where the scan resolved but the sign-on card never
                   * appeared.
                   */
                  { path: '/driver/scan', element: lazyPage(() => import('@/pages/driver/scan')) },
                  {
                    path: '/driver/nearby',
                    element: lazyPage(() => import('@/pages/driver/nearby')),
                  },
                  {
                    path: '/driver/score',
                    element: lazyPage(() => import('@/pages/driver/score')),
                  },
                  {
                    path: '/driver/documents',
                    element: lazyPage(() => import('@/pages/driver/documents')),
                  },
                  {
                    path: '/driver/trips',
                    element: lazyPage(() => import('@/pages/driver/trips')),
                  },
                  {
                    path: '/driver/trips/:id',
                    element: lazyPage(() => import('@/pages/trips/trip-detail')),
                  },
                  { path: '/driver/sos', element: lazyPage(() => import('@/pages/driver/sos')) },
                  {
                    path: '/driver/sos/:id',
                    element: lazyPage(() => import('@/pages/sos/incident-detail')),
                  },

                  // Account
                  {
                    path: '/notifications',
                    element: lazyPage(() => import('@/pages/notifications')),
                  },
                  {
                    path: '/settings/profile',
                    element: lazyPage(() => import('@/pages/settings/profile-builder')),
                  },
                  { path: '/qr', element: lazyPage(() => import('@/pages/qr/qr-codes')) },
                  {
                    path: '/verification',
                    element: lazyPage(() => import('@/pages/verification')),
                  },
                  // The Settings screen was folded into the profile builder. Kept as a
                  // redirect so bookmarks and older links still land somewhere useful.
                  { path: '/settings', element: <Navigate to="/settings/profile" replace /> },
                  // The business's own documents. The organization is the one subject
                  // with no detail screen of its own, so its documents — and the GST
                  // check on them — need a destination rather than a tab.
                  {
                    path: '/settings/business-documents',
                    element: lazyPage(() => import('@/pages/settings/business-documents')),
                  },
                  // A vehicle another account shared — its own screen, not the owner's page.
                  {
                    path: '/fleet/shared/:shareId',
                    element: lazyPage(() => import('@/pages/fleet/shared-vehicle')),
                  },
                  {
                    path: '/settings/security',
                    element: lazyPage(() => import('@/pages/settings/security')),
                  },
                  {
                    path: '/settings/qr-privacy',
                    element: lazyPage(() => import('@/pages/settings/qr-privacy')),
                  },
                  {
                    path: '/settings/subscription',
                    element: lazyPage(() => import('@/pages/settings/subscription')),
                  },
                  // Straight after registering on a paid plan: pay for extras, approve autopay.
                  {
                    path: '/activate',
                    element: lazyPage(() => import('@/pages/onboarding/activate')),
                  },
                  {
                    path: '/settings/payouts',
                    element: lazyPage(() => import('@/pages/settings/payouts')),
                  },
                  // Refer & Earn — the generic referral program, from the profile menu.
                  // Not under /sales: that is the Saarthi Rahi/GODID channel.
                  {
                    path: '/referrals',
                    element: lazyPage(() => import('@/pages/referrals/referral-center')),
                  },

                  // Sales — one section of this application, not a portal of its own.
                  { path: '/sales', element: lazyPage(() => import('@/pages/sales/dashboard')) },
                  { path: '/sales/leads', element: lazyPage(() => import('@/pages/sales/leads')) },
                  {
                    path: '/sales/leads/:id',
                    element: lazyPage(() => import('@/pages/sales/lead-detail')),
                  },
                  {
                    path: '/sales/customers',
                    element: lazyPage(() => import('@/pages/sales/customers')),
                  },
                  { path: '/sales/demo', element: lazyPage(() => import('@/pages/sales/demo')) },
                  {
                    path: '/sales/referrals',
                    element: lazyPage(() => import('@/pages/sales/referrals')),
                  },
                  {
                    path: '/sales/trackers',
                    element: lazyPage(() => import('@/pages/sales/trackers')),
                  },
                  {
                    path: '/sales/earnings',
                    element: lazyPage(() => import('@/pages/sales/earnings')),
                  },
                  // Commission was replaced by a flat reward paid into the wallet.
                  // Kept as a redirect so bookmarks still land somewhere useful.
                  { path: '/sales/commission', element: <Navigate to="/sales/earnings" replace /> },

                  // Platform administration
                  { path: '/admin', element: lazyPage(() => import('@/pages/admin/overview')) },
                  {
                    path: '/admin/verification',
                    element: lazyPage(() => import('@/pages/admin/verification-queue')),
                  },
                  { path: '/admin/users', element: lazyPage(() => import('@/pages/admin/users')) },
                  {
                    path: '/admin/organizations',
                    element: lazyPage(() => import('@/pages/admin/organizations')),
                  },
                  {
                    path: '/admin/terminal-releases',
                    element: lazyPage(() => import('@/pages/admin/terminal-releases')),
                  },
                  { path: '/admin/audit', element: lazyPage(() => import('@/pages/admin/audit')) },
                  {
                    path: '/admin/salesmen',
                    element: lazyPage(() => import('@/pages/admin/salesmen')),
                  },
                  { path: '/admin/commission', element: <Navigate to="/admin/salesmen" replace /> },
                  {
                    path: '/admin/commerce',
                    element: lazyPage(() => import('@/pages/admin/commerce-taxonomy')),
                  },

                  { path: '*', element: <NotFoundPage />, handle: NOT_FOUND_HANDLE },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]);

bindRouteSeo(router);
