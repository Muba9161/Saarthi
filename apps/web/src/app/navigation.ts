import type { ComponentType } from 'react';
import {
  Activity,
  BadgeCheck,
  Boxes,
  UserRoundCog,
  Wallet,
  QrCode,
  CalendarDays,
  Siren,
  Radio,
  Plane,
  Cpu,
  Download,
  Car,
  CreditCard,
  Gift,
  Fingerprint,
  KeyRound,
  Lock,
  Scale,
  BarChart3,
  Bot,
  Building2,
  Landmark,
  FileCheck2,
  FileText,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Package,
  Route,
  ScanLine,
  PackageCheck,
  ScrollText,
  ShieldCheck,
  ShoppingCart,
  Gavel,
  ClipboardList,
  MonitorSmartphone,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Feature,
  Permission,
  REFERRAL_PROGRAM_EXCLUDED_ROLES,
  type RoleName,
} from '@saarthi/shared';

/**
 * Navigation model.
 *
 * Each item declares what it needs — a permission, a plan feature, a role —
 * and the shell hides what the signed-in user cannot use. The API enforces the
 * same rules, so hiding here is a courtesy, never the security boundary.
 */
export interface NavItem {
  label: string;
  /** A shorter name for the phone's tab bar, where the full one would be cut off. */
  tabLabel?: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  /** Any one of these permissions is enough. */
  permissions?: Permission[];
  feature?: Feature;
  roles?: RoleName[];
  /** Hidden from anyone holding one of these roles. */
  excludeRoles?: readonly RoleName[];
  /**
   * Only for an account that acts for an actual business.
   *
   * Not the same question as "has an organization", which is always yes: a
   * driver signing up without an employer's code is given a single-member one
   * named after them so their membership, documents and QR badge have
   * somewhere to hang. That seat is marked `isPersonalSeat`, and this flag is
   * what keeps business-only destinations — registration certificates, GST,
   * bank details — out of a driver's menu.
   */
  requiresBusiness?: boolean;
  /**
   * The mirror of `requiresBusiness` — only for an account that is one
   * person's seat.
   *
   * It exists so one menu can carry both wordings of the same destination
   * rather than a second navigation array that would drift from this one: a
   * freight operator reads "Trucks", and somebody running their own two cars
   * reads "Vehicles", which is the screen that actually fits what they own.
   */
  personalOnly?: boolean;
  /** Show a live count badge from this key of the nav-badge payload. */
  badgeKey?: 'sos' | 'verification' | 'notifications' | 'expiringDocuments';
  /** Match child routes too. */
  end?: boolean;
  /**
   * Other routes this one destination owns.
   *
   * One entry can stand for several screens — the running-cost roll-ups share
   * a tab strip rather than taking four rows in the sidebar. Without this the
   * entry would go unhighlighted on three of the four, because matching is
   * done against `to` alone.
   */
  alsoMatches?: string[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const FLEET_NAVIGATION: NavSection[] = [
  {
    title: 'Operations',
    items: [
      {
        label: 'Command centre',
        tabLabel: 'Centre',
        to: '/dashboard',
        icon: LayoutDashboard,
        end: true,
      },
      {
        label: 'Live map',
        tabLabel: 'Map',
        to: '/tracking',
        icon: MapPin,
        permissions: [Permission.TRACKING_READ],
        feature: Feature.TRACKING_LIVE,
      },
      {
        label: 'Trips',
        to: '/trips',
        icon: Route,
        permissions: [Permission.TRIPS_READ],
      },
      /*
       * Orders and the bid board are the freight marketplace, and a Personal
       * account is not in it: it runs its own vehicles, receives no marketplace
       * payments and has no payout account. It holds the grants only because it
       * is seated as a fleet owner, so `requiresBusiness` keeps both out of its
       * menu — the API refuses the provider side the same way.
       */
      {
        label: 'Orders',
        to: '/orders',
        icon: ShoppingCart,
        permissions: [Permission.ORDERS_READ],
        requiresBusiness: true,
      },
      {
        // Customer demand across every category this fleet can serve.
        //
        // There is no separate "Marketplace" entry beside this one any more.
        // Both rendered a screen headed "Open requirements", and this is the
        // wider of the two: `/orders/marketplace` lists freight orders only,
        // while the board carries freight transport plus the transport leg of
        // material supply. Every role granted ORDERS_QUOTE also holds
        // REQUIREMENTS_BID, so nothing became unreachable - and `/marketplace`
        // is still routed for anything linking to it directly.
        label: 'Bid on work',
        tabLabel: 'Bids',
        to: '/requirements/board',
        icon: Gavel,
        permissions: [Permission.REQUIREMENTS_BID],
        requiresBusiness: true,
      },
      {
        // The fleet owner is the bridge between customer and seller, so it is
        // the one that browses seller listings - to price a delivered bid.
        label: 'Find sellers',
        to: '/browse',
        icon: Package,
        permissions: [Permission.MATERIALS_READ],
        requiresBusiness: true,
      },
    ],
  },
  {
    // The operational core: the two rosters, and the two questions asked about a
    // vehicle before it leaves the yard. Everything that is a fleet-wide total
    // of per-vehicle records - paperwork, diesel, EMIs, toll - moved to
    // "Documents & costs" below, so this section stays short enough to scan.
    title: 'Fleet',
    items: [
      /*
       * The same roster under the name that fits the account.
       *
       * For a freight fleet every vehicle is a truck, and two links to the same
       * table under different names only makes the operator wonder which one is
       * authoritative — so a business sees "Trucks" and nothing else.
       *
       * A Personal account is not a freight fleet. It is sold to somebody who
       * owns a car, a tempo or a few of each, and sending them to a goods-vehicle
       * screen headed "Trucks" described a business they never said they ran.
       * `/fleet/vehicles` is the whole-fleet view of these same rows — the view
       * a travel operator already gets — so this is one destination worded two
       * ways, not two tables.
       */
      {
        label: 'Trucks',
        to: '/fleet/trucks',
        icon: Truck,
        permissions: [Permission.TRUCKS_READ],
        requiresBusiness: true,
      },
      {
        label: 'Vehicles',
        to: '/fleet/vehicles',
        icon: Car,
        permissions: [Permission.VEHICLES_READ],
        personalOnly: true,
      },
      {
        label: 'Drivers',
        to: '/fleet/drivers',
        icon: Users,
        permissions: [Permission.DRIVERS_READ],
      },
      {
        // Placed under Fleet rather than Safety: it is a roster decision made
        // several times a day, not an incident. It sits directly above
        // Maintenance because both are about whether a vehicle may go out.
        label: 'Terminal arrivals',
        to: '/fleet/terminal-approvals',
        icon: MonitorSmartphone,
        permissions: [Permission.TERMINAL_READ],
      },
      {
        label: 'Maintenance',
        to: '/fleet/maintenance',
        icon: Wrench,
        permissions: [Permission.MAINTENANCE_READ],
        feature: Feature.MAINTENANCE_BASIC,
      },
      {
        // One entry for four screens — documents, fuel, EMIs and toll — which
        // between them held four sidebar rows for records that are also on each
        // vehicle's own page. They remain distinct screens behind a tab
        // strip (see `features/fleet/running-costs-tabs`), each on the URL it
        // always had; the menu simply stopped listing them separately.
        label: 'Documents & costs',
        to: '/fleet/documents',
        icon: FileText,
        permissions: [
          Permission.DOCUMENTS_READ,
          Permission.FUEL_READ,
          Permission.LOANS_READ,
          Permission.TOLL_READ,
        ],
        badgeKey: 'expiringDocuments',
        alsoMatches: ['/fleet/fuel', '/fleet/expenses', '/fleet/loans', '/fleet/toll'],
      },
      // No QR entry. A code is an attribute of one vehicle or one driver, and it
      // is now issued with them automatically and shown as a tab on their own
      // page — so a menu row pointing at a fleet-wide list of codes only asked
      // the operator to match registration numbers by eye. `/qr` still exists
      // as the register of every code, reached from a vehicle or driver.
      // There is deliberately no "Vehicle registration" entry. A vehicle's RC
      // lives on its own page, with the free basic fetch and the ₹20 full
      // details - the same arrangement as the driver licence lookup, which
      // lives on the driver's page. The separate lookup screen was retired on
      // 2026-10-15; `/fleet/rc-lookup` now redirects to the vehicles list.
    ],
  },
  {
    // Everything that means something has gone wrong, or is about to. Telemetry
    // alerts belong here rather than in a section of their own: overspeed,
    // harsh braking and temperature are safety events, and an operator working
    // an SOS is the same person who works these.
    title: 'Safety',
    items: [
      {
        label: 'SOS incidents',
        to: '/sos',
        icon: LifeBuoy,
        permissions: [Permission.SOS_READ],
        badgeKey: 'sos',
      },
      {
        label: 'Telemetry alerts',
        to: '/telemetry/alerts',
        icon: Radio,
        permissions: [Permission.TELEMETRY_ALERTS_READ],
        feature: Feature.TELEMETRY_LIVE,
      },
      {
        label: 'Nearby services',
        tabLabel: 'Nearby',
        to: '/nearby',
        icon: Activity,
        permissions: [Permission.NEARBY_READ],
        feature: Feature.NEARBY_SERVICES,
      },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      {
        label: 'Analytics',
        to: '/analytics',
        icon: BarChart3,
        permissions: [Permission.ANALYTICS_READ],
      },
      {
        label: 'Saarthi Mitra',
        tabLabel: 'Mitra',
        to: '/copilot',
        icon: Bot,
        permissions: [Permission.AI_USE],
        feature: Feature.AI_COPILOT,
      },
    ],
  },
  // No Demo section. It held one entry pointing at `/simulator`, which the
  // command centre already offers as a primary button under the same demo-mode
  // gate, so the menu was carrying a section heading and a row to repeat a
  // control the operator lands on anyway. The route is untouched.
];

export const SUPPLIER_NAVIGATION: NavSection[] = [
  {
    title: 'Business',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true },
      {
        // Everything the seller sells, in any category.
        label: 'Products',
        to: '/supplier/materials',
        icon: Package,
        permissions: [Permission.MATERIALS_MANAGE],
      },
      // No requirement board: a Seller's buyer is the fleet owner that sources
      // from it, never the customer directly.
      { label: 'Orders', to: '/orders', icon: ShoppingCart, permissions: [Permission.ORDERS_READ] },
      {
        // Saarthi Mitra: prepares their work for review and guides them
        // through the product. Gated by the plan like every AI surface.
        label: 'Saarthi Mitra',
        tabLabel: 'Mitra',
        to: '/copilot',
        icon: Bot,
        permissions: [Permission.AI_USE],
        feature: Feature.AI_COPILOT,
      },
      {
        // The vehicles coming to collect from the Seller's yard. Not its
        // deliveries: where the goods go is the fleet's run to the customer,
        // which a Seller is never shown.
        label: 'Pickups',
        to: '/trips',
        icon: Route,
        permissions: [Permission.TRIPS_READ],
      },
      {
        label: 'Documents',
        to: '/fleet/documents',
        icon: FileText,
        permissions: [Permission.DOCUMENTS_READ],
      },
    ],
  },
];

export const CUSTOMER_NAVIGATION: NavSection[] = [
  {
    title: 'Buying',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true },
      {
        // First, and deliberately so. Stating a need is now the customer's main
        // way into Saarthi for every category — material, freight, a cab or a
        // tour — rather than browsing four different catalogues and hoping one
        // of them holds what they were after.
        label: 'My requirements',
        tabLabel: 'Needs',
        to: '/requirements',
        icon: ClipboardList,
        permissions: [Permission.REQUIREMENTS_READ],
      },
      {
        // Saarthi Mitra: prepares their work for review and guides them
        // through the product. Gated by the plan like every AI surface.
        label: 'Saarthi Mitra',
        tabLabel: 'Mitra',
        to: '/copilot',
        icon: Bot,
        permissions: [Permission.AI_USE],
        feature: Feature.AI_COPILOT,
      },
      // No seller catalogue: a customer states a need and a fleet owner sources
      // it, so the customer and the seller never deal directly.
      {
        label: 'My orders',
        tabLabel: 'Orders',
        to: '/orders',
        icon: ShoppingCart,
        permissions: [Permission.ORDERS_READ],
      },
      {
        label: 'Track deliveries',
        tabLabel: 'Track',
        to: '/tracking',
        icon: MapPin,
        permissions: [Permission.TRACKING_READ],
      },
      {
        // Fuel, food, workshops and help around them.
        //
        // Missing until now, which left the Free plan advertising nearby
        // services with no way to reach them: Free registers as a customer, and
        // this menu had no entry for the one screen that plan is mostly opened
        // for. The permission and the plan feature both gate it, so a customer
        // on a plan that does not include it still will not see it.
        label: 'Nearby services',
        tabLabel: 'Nearby',
        to: '/nearby',
        icon: Activity,
        permissions: [Permission.NEARBY_READ],
        feature: Feature.NEARBY_SERVICES,
      },
      {
        label: 'Find travel',
        to: '/travel',
        icon: Plane,
        permissions: [Permission.TRAVEL_BROWSE],
        feature: Feature.TRAVEL_BOOKINGS,
      },
      {
        label: 'My travel',
        to: '/travel/bookings',
        icon: CalendarDays,
        permissions: [Permission.BOOKINGS_READ],
        feature: Feature.TRAVEL_BOOKINGS,
      },
      {
        label: 'Documents',
        to: '/fleet/documents',
        icon: FileText,
        permissions: [Permission.DOCUMENTS_READ],
      },
    ],
  },
];

/**
 * Truck association navigation.
 *
 * Deliberately short. An association coordinates roadside assistance, so it has
 * an emergency queue, its own profile and nothing else — no fleet, no orders, no
 * telemetry. The permission grants make those unreachable anyway; this simply
 * does not offer them.
 */
export const ASSOCIATION_NAVIGATION: NavSection[] = [
  {
    title: 'Emergency network',
    items: [
      {
        label: 'Emergency desk',
        tabLabel: 'Emergency',
        to: '/association',
        icon: Siren,
        permissions: [Permission.ASSOCIATION_ALERTS_READ],
        end: true,
      },
      {
        label: 'Nearby services',
        tabLabel: 'Nearby',
        to: '/nearby',
        icon: Activity,
        permissions: [Permission.NEARBY_READ],
      },
    ],
  },
];

/**
 * Travel & tour operator navigation.
 *
 * Same operational spine as a fleet — vehicles, drivers, documents, live
 * map — but the commercial half is passenger journeys, not freight. There
 * is deliberately no Trucks, Orders or Marketplace here: a tours business
 * does not quote for loads, and offering it those screens would only
 * invite dead ends.
 */
export const MOBILITY_NAVIGATION: NavSection[] = [
  {
    title: 'Operations',
    items: [
      {
        label: 'Command centre',
        tabLabel: 'Centre',
        to: '/dashboard',
        icon: LayoutDashboard,
        end: true,
      },
      {
        label: 'Live map',
        tabLabel: 'Map',
        to: '/tracking',
        icon: MapPin,
        permissions: [Permission.TRACKING_READ],
        feature: Feature.TRACKING_LIVE,
      },
      {
        label: 'Trips',
        to: '/trips',
        icon: Route,
        permissions: [Permission.TRIPS_READ],
      },
    ],
  },
  {
    title: 'Travel',
    items: [
      {
        // Passenger demand, which until now an operator had no way to see: a
        // customer wanting a car to Ayodhya had to find a published package
        // rather than ask, so the operator only ever heard from the ones who
        // happened to match something already in the catalogue.
        label: 'Bid on work',
        tabLabel: 'Bids',
        to: '/requirements/board',
        icon: Gavel,
        permissions: [Permission.REQUIREMENTS_BID],
      },
      {
        label: 'Packages',
        to: '/travel/provider/packages',
        icon: Plane,
        permissions: [Permission.TRAVEL_PACKAGES_READ],
      },
      {
        label: 'Bookings',
        to: '/travel/provider/bookings',
        icon: CalendarDays,
        permissions: [Permission.BOOKINGS_READ],
      },
    ],
  },
  {
    // Same split as FLEET_NAVIGATION, and for the same reason: a taxi operator
    // reads this menu on a phone as often as at a desk.
    title: 'Fleet',
    items: [
      {
        label: 'Vehicles',
        to: '/fleet/vehicles',
        icon: Car,
        permissions: [Permission.VEHICLES_READ],
      },
      {
        label: 'Drivers',
        to: '/fleet/drivers',
        icon: Users,
        permissions: [Permission.DRIVERS_READ],
      },
      // No QR entry, for the reason given in FLEET_NAVIGATION: a passenger
      // checking the cab they were sent is answered by the vehicle's own code,
      // which now lives on the vehicle.
      {
        // Placed under Fleet rather than Safety: it is a roster decision made
        // several times a day, not an incident. It sits directly above
        // Maintenance because both are about whether a vehicle may go out.
        label: 'Terminal arrivals',
        to: '/fleet/terminal-approvals',
        icon: MonitorSmartphone,
        permissions: [Permission.TERMINAL_READ],
      },
      {
        label: 'Maintenance',
        to: '/fleet/maintenance',
        icon: Wrench,
        permissions: [Permission.MAINTENANCE_READ],
        feature: Feature.MAINTENANCE_BASIC,
      },
      {
        // One entry for four screens — documents, fuel, EMIs and toll — which
        // between them held four sidebar rows for records that are also on each
        // vehicle's own page. They remain distinct screens behind a tab
        // strip (see `features/fleet/running-costs-tabs`), each on the URL it
        // always had; the menu simply stopped listing them separately.
        label: 'Documents & costs',
        to: '/fleet/documents',
        icon: FileText,
        permissions: [
          Permission.DOCUMENTS_READ,
          Permission.FUEL_READ,
          Permission.LOANS_READ,
          Permission.TOLL_READ,
        ],
        badgeKey: 'expiringDocuments',
        alsoMatches: ['/fleet/fuel', '/fleet/expenses', '/fleet/loans', '/fleet/toll'],
      },
      // No "Vehicle registration" entry, for the reason given in
      // FLEET_NAVIGATION: it duplicates the vehicle's own Registration tab. The
      // Vehicles screen carries the button for looking up an outside plate.
    ],
  },
  {
    title: 'Safety',
    items: [
      {
        label: 'SOS incidents',
        to: '/sos',
        icon: LifeBuoy,
        permissions: [Permission.SOS_READ],
        badgeKey: 'sos',
      },
      {
        // A travel operator fits the same telematics hardware and holds the same
        // grants to work its alerts, including telemetry.alerts.manage. It sits
        // under Safety for the same reason as in FLEET_NAVIGATION.
        label: 'Telemetry alerts',
        to: '/telemetry/alerts',
        icon: Radio,
        permissions: [Permission.TELEMETRY_ALERTS_READ],
        feature: Feature.TELEMETRY_LIVE,
      },
      {
        label: 'Nearby services',
        tabLabel: 'Nearby',
        to: '/nearby',
        icon: Activity,
        permissions: [Permission.NEARBY_READ],
        feature: Feature.NEARBY_SERVICES,
      },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      {
        label: 'Analytics',
        to: '/analytics',
        icon: BarChart3,
        permissions: [Permission.ANALYTICS_READ],
      },
      {
        label: 'Saarthi Mitra',
        tabLabel: 'Mitra',
        to: '/copilot',
        icon: Bot,
        permissions: [Permission.AI_USE],
        feature: Feature.AI_COPILOT,
      },
    ],
  },
  // No Demo section, for the reason given in FLEET_NAVIGATION.
];

export const DRIVER_NAVIGATION: NavSection[] = [
  {
    title: 'Driving',
    items: [
      { label: 'My trip', to: '/driver', icon: Gauge, end: true },
      // Second, under the trip itself: signing on to a vehicle is the first
      // thing a driver does at the start of a shift and the thing they come
      // back to when a request is waiting on their arrival photo.
      {
        label: 'Scan a vehicle',
        tabLabel: 'Scan',
        to: '/driver/scan',
        icon: ScanLine,
        permissions: [Permission.TERMINAL_DRIVE],
      },
      { label: 'Nearby', to: '/driver/nearby', icon: MapPin },
      { label: 'My score', to: '/driver/score', icon: ShieldCheck },
      { label: 'Documents', to: '/driver/documents', icon: FileText },
      { label: 'Trip history', to: '/driver/trips', icon: Route },
      { label: 'My bookings', to: '/travel/bookings', icon: CalendarDays },
      { label: 'My QR badge', to: '/qr', icon: QrCode },
    ],
  },
];

/**
 * Selling Saarthi.
 *
 * A section of the same application, not a portal of its own. Read it for what
 * it does not contain: no live map, no trucks, no drivers, no telemetry. A
 * Saarthi Rahi's navigation is their pipeline and their earnings, and the
 * customer entry leads to a deliberately thin summary — see the API's
 * `dashboard.service`. The permissions on each row are the same ones the API
 * enforces, so nothing here can be reached by guessing a URL.
 */
/**
 * The driving screens for somebody who drives but is not an employed driver.
 *
 * The case this exists for: a Personal customer with three cars, two driven by
 * the people he employs and one by himself. He is the account holder — he buys
 * the plan, adds the vehicles, hires the drivers and pays the bill — and he is
 * also, on Tuesdays, the man behind the wheel.
 *
 * Before this, having a driver profile handed him `DRIVER_NAVIGATION` and
 * nothing else: the app decided he was an employee of his own company. He lost
 * Vehicles, Drivers, Tracking and Subscription, and had no way to add the very
 * vehicles the plan was sold to him for. Fixing that by simply not treating him
 * as a driver would have taken the opposite half away — his own trip, his own
 * score, his own SOS — which he needs precisely because he drives.
 *
 * So this is appended to whatever his account already shows, rather than
 * replacing it. It is deliberately shorter than `DRIVER_NAVIGATION`: the
 * entries an owner already has under his own menu are not repeated here.
 * Documents, Nearby and Trip history all exist on the fleet side against the
 * whole account, and offering a second, narrower copy of each would only raise
 * the question of which one to open.
 */
export const OWNER_DRIVER_NAVIGATION: NavSection[] = [
  {
    title: 'My driving',
    items: [
      // His own assignment, not the fleet's dispatch board.
      { label: 'My trip', to: '/driver', icon: Gauge, end: true },
      {
        label: 'Scan a vehicle',
        tabLabel: 'Scan',
        to: '/driver/scan',
        icon: ScanLine,
        permissions: [Permission.TERMINAL_DRIVE],
      },
      { label: 'My score', to: '/driver/score', icon: ShieldCheck },
      { label: 'My QR badge', to: '/qr', icon: QrCode },
    ],
  },
];

export const SALES_NAVIGATION: NavSection[] = [
  {
    title: 'Sales',
    items: [
      {
        label: 'Dashboard',
        to: '/sales',
        icon: LayoutDashboard,
        permissions: [Permission.SALES_READ],
        end: true,
      },
      {
        label: 'Leads',
        to: '/sales/leads',
        icon: ClipboardList,
        permissions: [Permission.LEADS_READ],
      },
      {
        label: 'My customers',
        tabLabel: 'Customers',
        to: '/sales/customers',
        icon: Building2,
        permissions: [Permission.SALES_READ],
      },
      {
        // Above Referrals on purpose: a Saarthi Rahi runs the demo in front of
        // somebody, and shares a link afterwards.
        label: 'Demo',
        to: '/sales/demo',
        icon: MonitorSmartphone,
        permissions: [Permission.DEMO_USE],
      },
      {
        label: 'Referrals',
        to: '/sales/referrals',
        icon: QrCode,
        permissions: [Permission.REFERRALS_READ],
      },
      {
        label: 'Tracker handover',
        to: '/sales/trackers',
        icon: PackageCheck,
        permissions: [Permission.TRACKER_HANDOVER_READ],
      },
      {
        // The Saarthi Rahi's wallet: a flat reward for every successful
        // referral, credited automatically and cashed out to their bank.
        label: 'Earnings',
        to: '/sales/earnings',
        icon: Wallet,
        permissions: [Permission.SALES_READ],
      },
    ],
  },
];

export const ADMIN_NAVIGATION: NavSection[] = [
  {
    title: 'Platform',
    items: [
      {
        label: 'Overview',
        to: '/admin',
        icon: LayoutDashboard,
        permissions: [Permission.ADMIN_PLATFORM],
        end: true,
      },
      {
        label: 'Verification queue',
        tabLabel: 'Verify',
        to: '/admin/verification',
        icon: FileCheck2,
        permissions: [Permission.VERIFICATION_REVIEW],
        badgeKey: 'verification',
      },
      {
        label: 'Users',
        to: '/admin/users',
        icon: Users,
        permissions: [Permission.ADMIN_USERS],
      },
      {
        label: 'Organizations',
        to: '/admin/organizations',
        icon: Building2,
        permissions: [Permission.ADMIN_ORGANIZATIONS],
      },
      {
        label: 'Devices',
        to: '/devices',
        icon: Cpu,
        permissions: [Permission.DEVICES_READ],
      },
      {
        // Beneath Devices, because that is where somebody goes when they are
        // thinking about the tablets in the trucks.
        label: 'Terminal releases',
        to: '/admin/terminal-releases',
        icon: PackageCheck,
        permissions: [Permission.ADMIN_PLATFORM],
      },
      {
        label: 'Audit log',
        to: '/admin/audit',
        icon: ScrollText,
        permissions: [Permission.ADMIN_AUDIT],
      },
      {
        // Saarthi Rahi profiles and GODID verification. Under Platform rather than
        // in the Sales section, because a Saarthi Rahi administers nobody.
        label: 'Saarthi Rahis',
        to: '/admin/salesmen',
        icon: BadgeCheck,
        permissions: [Permission.SALESMAN_MANAGE],
      },
      {
        // The shared taxonomy every Seller product and customer requirement
        // is classified against.
        label: 'Product categories',
        to: '/admin/commerce',
        icon: Boxes,
        permissions: [Permission.ADMIN_PLATFORM],
      },
    ],
  },
];

/**
 * The account menu — everything about the person and their relationship with
 * Saarthi, as opposed to the work they do in it.
 *
 * Rendered in the header's profile menu, at every breakpoint, and nowhere else.
 * It used to be a second list at the foot of the sidebar as well, which put
 * account housekeeping in the same column as the operational workflows and
 * repeated the header's own notification bell. Operational resources — vehicles,
 * drivers, documents, trips — stay in the sidebar; this is not a place to park
 * features to shorten it.
 *
 * Filtered by exactly the same rules as the sidebar (`useNavItemVisible`).
 */
export const ACCOUNT_NAVIGATION: NavSection[] = [
  {
    title: 'Account',
    items: [
      // Every account type on every plan can complete its own profile, so this
      // carries no permission or feature requirement.
      //
      // This is also where account settings live. There is no separate Settings
      // destination: everything it held is either a profile section already, or
      // was moved onto this screen as a step of its own.
      { label: 'My profile', to: '/settings/profile', icon: UserRoundCog },
      { label: 'Verification', to: '/verification', icon: ShieldCheck },
      // Signed-in people never see the public page, which is where the apps are offered.
      { label: 'Get the apps', to: '/apps', icon: Download },
      /*
       * Plan, capacity, trackers and payments. The screen existed with no menu
       * entry at all — reachable only from an upgrade prompt — so somebody
       * wanting to see what they pay had no way to find it. SUBSCRIPTION_READ is
       * held by the account holders who have a plan of their own, and by no
       * employed driver or Saarthi Rahi.
       */
      {
        label: 'Billing & subscription',
        to: '/settings/subscription',
        icon: CreditCard,
        permissions: [Permission.SUBSCRIPTION_READ],
      },
      /*
       * Refer & Earn. Eligibility is a business rule of the program, not a plan
       * feature: a Free customer can refer as well as a Business one. A
       * Saarthi Rahi refers through their GODID link on the Sales screens
       * instead, so the two programs never appear side by side.
       */
      {
        label: 'Refer & earn',
        to: '/referrals',
        icon: Gift,
        excludeRoles: REFERRAL_PROGRAM_EXCLUDED_ROLES,
      },
    ],
  },
  {
    title: 'Business',
    items: [
      /*
       * Business documents and the GST check.
       *
       * `DOCUMENTS_READ` alone was never the right gate. A driver holds it — on
       * purpose, so they can read their own licence, Aadhaar and PAN — so this
       * asked "do you have documents?" when it meant "are you a business?", and
       * drivers were offered a screen wanting a registration certificate and a
       * GSTIN they will never have. The page's own "not acting for a business"
       * empty state could not save them either: it checked whether an
       * organization existed, and a driver always has one.
       *
       * `requiresBusiness` asks the question that was actually meant.
       */
      {
        label: 'Business documents',
        to: '/settings/business-documents',
        icon: Building2,
        permissions: [Permission.DOCUMENTS_READ],
        requiresBusiness: true,
      },
      /*
       * The bank account marketplace payments reach, and Saarthi's 2% of profit
       * on each order. Only the businesses that receive marketplace money —
       * fleet, mobility provider, supplier — hold the permission.
       */
      {
        label: 'Payouts & commission',
        to: '/settings/payouts',
        icon: Landmark,
        permissions: [Permission.PAYOUT_ACCOUNT_MANAGE],
        requiresBusiness: true,
      },
    ],
  },
  {
    title: 'Security',
    items: [
      // The password step of the profile screen, opened directly.
      { label: 'Change password', to: '/settings/profile?step=security', icon: KeyRound },
      { label: 'Security', to: '/settings/security', icon: Fingerprint },
    ],
  },
  {
    title: 'Legal',
    items: [
      { label: 'Terms of Service', to: '/terms', icon: Scale },
      { label: 'Privacy Policy', to: '/privacy', icon: Lock },
    ],
  },
];
