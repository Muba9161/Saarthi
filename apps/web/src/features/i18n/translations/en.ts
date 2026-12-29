/**
 * The English source catalogue.
 *
 * Keys *are* the English text. Two reasons that beats invented key names here:
 * a missing translation falls through to a correct English sentence rather
 * than to `nav.fleet.trucks`, and existing screens can be wrapped in `t()` one
 * at a time without an ID-naming exercise across 142 files first.
 *
 * The cost is that changing the English wording orphans the translations for
 * that string. That is the right trade for this codebase — the alternative
 * failure is a driver seeing a raw key on a safety screen.
 *
 * Only what everybody sees is listed: the shell, navigation, sign-in and
 * registration, the wizard chrome, and the words that recur on every screen.
 * The deep operational surfaces are deliberately absent and render in English
 * until their copy has been through review.
 */
export const en = {
  // --- Navigation: section headings ----------------------------------------
  Operations: 'Operations',
  Fleet: 'Fleet',
  'Documents & costs': 'Documents & costs',
  Marketplace: 'Marketplace',
  Travel: 'Travel',
  Connect: 'Connect',
  Intelligence: 'Intelligence',
  Demo: 'Demo',
  Driving: 'Driving',
  // The section an owner who drives his own vehicle sees beside his account.
  'My driving': 'My driving',
  Safety: 'Safety',
  Platform: 'Platform',
  Administration: 'Administration',

  // --- Navigation: destinations --------------------------------------------
  'Command centre': 'Command centre',
  Dashboard: 'Dashboard',
  'Live map': 'Live map',
  Trips: 'Trips',
  Orders: 'Orders',
  Trucks: 'Trucks',
  Vehicles: 'Vehicles',
  Drivers: 'Drivers',
  Documents: 'Documents',
  Maintenance: 'Maintenance',
  Fuel: 'Fuel',
  Toll: 'Toll',
  Loans: 'Loans',
  Requirements: 'Requirements',
  Materials: 'Materials',
  Resale: 'Resale',
  'Find travel': 'Find travel',
  'My bookings': 'My bookings',
  Packages: 'Packages',
  Bookings: 'Bookings',
  'QR codes': 'QR codes',
  'Telemetry alerts': 'Telemetry alerts',
  Devices: 'Devices',
  Analytics: 'Analytics',
  'Saarthi Mitra': 'Saarthi Mitra',
  'GPS simulator': 'GPS simulator',
  'My trip': 'My trip',
  Nearby: 'Nearby',
  'My score': 'My score',
  SOS: 'SOS',
  Incidents: 'Incidents',
  Notifications: 'Notifications',
  'My profile': 'My profile',
  Verification: 'Verification',
  'Business documents': 'Business documents',
  'Payouts & commission': 'Payouts & commission',
  'Billing & subscription': 'Billing & subscription',
  'Refer & earn': 'Refer & earn',
  Legal: 'Legal',
  'Terminal releases': 'Terminal releases',
  'Saarthi Rahis': 'Saarthi Rahis',
  Commission: 'Commission',
  Overview: 'Overview',
  Organizations: 'Organizations',
  Users: 'Users',
  'Audit log': 'Audit log',

  // --- Shell ----------------------------------------------------------------
  Live: 'Live',
  Offline: 'Offline',
  'Account menu': 'Account menu',
  'Sign out': 'Sign out',
  'Expand navigation': 'Expand navigation',
  'Collapse navigation': 'Collapse navigation',
  Language: 'Language',
  'Choose your language': 'Choose your language',

  // --- Common actions -------------------------------------------------------
  Save: 'Save',
  'Save changes': 'Save changes',
  Cancel: 'Cancel',
  Delete: 'Delete',
  Remove: 'Remove',
  Edit: 'Edit',
  Add: 'Add',
  Close: 'Close',
  Search: 'Search',
  Filter: 'Filter',
  Continue: 'Continue',
  Back: 'Back',
  Done: 'Done',
  Next: 'Next',
  Submit: 'Submit',
  Discard: 'Discard',
  Retry: 'Retry',
  'Try again': 'Try again',
  Yes: 'Yes',
  No: 'No',
  Optional: 'Optional',
  optional: 'optional',
  Required: 'Required',

  // --- States ---------------------------------------------------------------
  'Loading…': 'Loading…',
  'Nothing here yet': 'Nothing here yet',
  'No results': 'No results',
  'Something went wrong': 'Something went wrong',
  'You do not have access to this': 'You do not have access to this',
  Saved: 'Saved',
  'Saving…': 'Saving…',

  // --- Sign in --------------------------------------------------------------
  'Welcome back': 'Welcome back',
  'Sign in to Vahak': 'Sign in to Vahak',
  'Enter your details to reach your fleet.': 'Enter your details to reach your fleet.',
  'Email address': 'Email address',
  Password: 'Password',
  'Forgot password?': 'Forgot password?',
  'Sign in': 'Sign in',
  'New to Vahak?': 'New to Vahak?',
  'Create an account': 'Create an account',
  'Already have an account?': 'Already have an account?',
  'Back to sign in': 'Back to sign in',

  // --- Registration ---------------------------------------------------------
  'Create your account': 'Create your account',
  'Account type': 'Account type',
  'Your details': 'Your details',
  'Your business': 'Your business',
  'Driver details': 'Driver details',
  Security: 'Security',
  'First name': 'First name',
  'Last name': 'Last name',
  'Mobile number': 'Mobile number',
  'Company name': 'Company name',
  'Business name': 'Business name',
  'Create account': 'Create account',
  'Fleet owner': 'Fleet owner',
  Customer: 'Customer',
  Supplier: 'Supplier',
  'Travel & tour operator': 'Travel & tour operator',
  'Truck association': 'Truck association',
  Driver: 'Driver',

  // --- Language step --------------------------------------------------------
  'Your language': 'Your language',
  'How Vahak speaks to you.': 'How Vahak speaks to you.',
  'Which language should Vahak use?': 'Which language should Vahak use?',
  'You can change this later from your profile.': 'You can change this later from your profile.',

  // --- Wizard chrome --------------------------------------------------------
  'Step {current} of {total}': 'Step {current} of {total}',

  // --- Profile --------------------------------------------------------------
  Account: 'Account',
  'Your profile': 'Your profile',
  'Profile completion': 'Profile completion',
  'Save section': 'Save section',
  'Change password': 'Change password',
  'Current password': 'Current password',
  'New password': 'New password',
  Email: 'Email',
  Organization: 'Organization',
  'Your role': 'Your role',
  // --- Registration: step descriptions and helper copy ----------------------
  'Who we should reach.': 'Who we should reach.',
  'Your fleet and licence.': 'Your fleet and licence.',
  'The organization we create for you.': 'The organization we create for you.',
  'Password and terms.': 'Password and terms.',
  'This decides what Vahak sets up for you. It cannot be changed later from here.':
    'This decides what Vahak sets up for you. It cannot be changed later from here.',
  'Indian mobile number, with or without +91.': 'Indian mobile number, with or without +91.',
  'Fleet invite code': 'Fleet invite code',
  'Driving licence number': 'Driving licence number',
  'Vahak creates this organization and makes you its administrator.':
    'Vahak creates this organization and makes you its administrator.',
  'At least 10 characters, with upper case, lower case and a number.':
    'At least 10 characters, with upper case, lower case and a number.',
  'I agree to the VorldX Saarthi terms of service and privacy policy.':
    'I agree to the VorldX Saarthi terms of service and privacy policy.',
  'Terms of Service': 'Terms of Service',
  'Privacy Policy': 'Privacy Policy',
  'Get the apps': 'Get the apps',
  'Association name': 'Association name',
  'Travel business name': 'Travel business name',

  // --- Registration: email verification --------------------------------------
  'We will email a 6-digit code to this address at the last step, to confirm it is yours. Use an inbox you can open now.':
    'We will email a 6-digit code to this address at the last step, to confirm it is yours. Use an inbox you can open now.',
  'Verify email': 'Verify email',
  'The code we emailed you.': 'The code we emailed you.',
  'Check your inbox': 'Check your inbox',
  'Confirm your email address': 'Confirm your email address',
  'We sent a 6-digit code to {email}. Enter it below to finish creating your account.':
    'We sent a 6-digit code to {email}. Enter it below to finish creating your account.',
  'We will email a 6-digit code to {email}.': 'We will email a 6-digit code to {email}.',
  'Enter the code to confirm this email address is yours. It keeps fake accounts out of Vahak.':
    'Enter the code to confirm this email address is yours. It keeps fake accounts out of Vahak.',
  'Verification code': 'Verification code',
  'Send code': 'Send code',
  'Resend code': 'Resend code',
  'Resend in {seconds}s': 'Resend in {seconds}s',
  'Not arrived? Check your spam folder. Wrong address? Go back and change it.':
    'Not arrived? Check your spam folder. Wrong address? Go back and change it.',
  'We emailed a verification code to {email}.': 'We emailed a verification code to {email}.',
  'The code could not be sent. Please try again.': 'The code could not be sent. Please try again.',

  // --- Account types --------------------------------------------------------
  'I own trucks and want to manage my fleet and win loads.':
    'I own trucks and want to manage my fleet and win loads.',
  'I need materials, transport, a cab or a tour, and want offers to compare.':
    'I need materials, transport, a cab or a tour, and want offers to compare.',
  'I run taxis, buses or tour packages and sell passenger journeys.':
    'I run taxis, buses or tour packages and sell passenger journeys.',
  'I represent a district association coordinating roadside help.':
    'I represent a district association coordinating roadside help.',
  'I drive for a fleet that already uses Vahak.': 'I drive for a fleet that already uses Vahak.',

  // --- The panel beside the sign-in and registration forms ------------------
  'One fleet command centre': 'One fleet command centre',
  'Live tracking that actually moves': 'Live tracking that actually moves',
  'Driver safety network': 'Driver safety network',
  'AI grounded in your data': 'AI grounded in your data',

  // --- Demo accounts --------------------------------------------------------
  'Platform admin': 'Platform admin',

  // --- Password reset -------------------------------------------------------
  'Reset your password': 'Reset your password',
  'Enter your email address and we will send you a reset link.':
    'Enter your email address and we will send you a reset link.',
  'Send reset link': 'Send reset link',
  'If an account exists for that address, a password reset link has been generated.':
    'If an account exists for that address, a password reset link has been generated.',
  'Development shortcut': 'Development shortcut',
  'No email provider is configured locally, so use this link directly:':
    'No email provider is configured locally, so use this link directly:',
  'Choose a new password': 'Choose a new password',
  'Setting a new password signs you out of every other device.':
    'Setting a new password signs you out of every other device.',
  'Confirm new password': 'Confirm new password',
  'Update password': 'Update password',
  'This link is not valid': 'This link is not valid',
  'The reset link is missing its token. Request a new one and try again.':
    'The reset link is missing its token. Request a new one and try again.',
  'Request a new link': 'Request a new link',
  'Password updated': 'Password updated',
  'Sign in with your new password.': 'Sign in with your new password.',

  // --- Password field -------------------------------------------------------
  'Show password': 'Show password',
  'Hide password': 'Hide password',

  // --- Password strength ----------------------------------------------------
  // The four checks mirror `passwordSchema` in @saarthi/shared exactly. If a
  // rule changes there, these have to change with it.
  Weak: 'Weak',
  Fair: 'Fair',
  Good: 'Good',
  Strong: 'Strong',
  'At least 10 characters': 'At least 10 characters',
  'One lower case letter': 'One lower case letter',
  'One upper case letter': 'One upper case letter',
  'One number': 'One number',

  // --- Wizard chrome, counted rather than spelled out -----------------------
  // The driver branch swaps a step rather than adding one, but writing the
  // number in words is how the old copy came to say "four" about five steps.
  '{count} short steps. Nothing is saved until the last one.':
    '{count} short steps. Nothing is saved until the last one.',

  // --- Splash ---------------------------------------------------------------
  'Getting your fleet ready': 'Getting your fleet ready',
  'Checking your session': 'Checking your session',
  // --- Navigation labels reached through a variable -------------------------
  // These come from `app/navigation.ts` via `t(item.label)`. A test walks the
  // real navigation tree and fails if any label is absent here, because a
  // dynamic key cannot be caught by reading this file.
  'Vehicle registration': 'Vehicle registration',
  'Loans & EMI': 'Loans & EMI',
  'Toll & FASTag': 'Toll & FASTag',
  'SOS incidents': 'SOS incidents',
  'Nearby services': 'Nearby services',
  Pickups: 'Pickups',
  'My orders': 'My orders',
  'Track deliveries': 'Track deliveries',
  'My travel': 'My travel',
  'Emergency desk': 'Emergency desk',
  // Requirements: the customer's cross-category front door, and the board the
  // businesses that serve it bid on.
  'My requirements': 'My requirements',
  'Bid on work': 'Bid on work',
  // Two labels that shipped before this file was checked against the real
  // navigation tables, and rendered in English on otherwise translated menus.
  'Terminal arrivals': 'Terminal arrivals',
  'Scan a vehicle': 'Scan a vehicle',
  'Trip history': 'Trip history',
  'My QR badge': 'My QR badge',
  'Verification queue': 'Verification queue',
  Business: 'Business',
  Buying: 'Buying',
  'Emergency network': 'Emergency network',
  // --- Dashboard ------------------------------------------------------------
  'Live operational picture': 'Live operational picture',
  'Fleet command centre': 'Fleet command centre',
  'New requirement': 'New requirement',
  'No organization selected': 'No organization selected',
  'Your account is not linked to an organization yet.':
    'Your account is not linked to an organization yet.',
  Utilisation: 'Utilisation',
  'Active trips': 'Active trips',
  'Revenue this month': 'Revenue this month',
  'Distance this month': 'Distance this month',
  'Open orders': 'Open orders',
  'Safety events': 'Safety events',
  'Trips in progress': 'Trips in progress',
  'Loading trips…': 'Loading trips…',
  'No trips in progress': 'No trips in progress',
  'Accepted orders will appear here once a trip is created.':
    'Accepted orders will appear here once a trip is created.',
  'Orders needing action': 'Orders needing action',
  'Loading orders…': 'Loading orders…',
  'Open live map': 'Open live map',
  'Ask the Fleet Copilot': 'Ask the Fleet Copilot',
  Open: 'Open',

  // --- Smart commerce: sellers, products and categories ------------------
  Products: 'Products',
  'Find sellers': 'Find sellers',
  'Product categories': 'Product categories',
  Seller: 'Seller',
  'I sell goods of any kind and dispatch them from my own premises.':
    'I sell goods of any kind and dispatch them from my own premises.',

  // --- Live ride: the public "Share my ride" link family open ---------------
  'Live ride': 'Live ride',
  '{name} is sharing a live ride': '{name} is sharing a live ride',
  '{name} has stopped sharing this ride.': '{name} has stopped sharing this ride.',
  "Waiting for {name}'s first location…": "Waiting for {name}'s first location…",
  "This live link doesn't exist or has been removed.":
    "This live link doesn't exist or has been removed.",
  'Ask the person who sent it to share a new link.':
    'Ask the person who sent it to share a new link.',
  'Opening the live ride…': 'Opening the live ride…',
  'Updated just now': 'Updated just now',
  'Updated {count} s ago': 'Updated {count} s ago',
  'Updated {count} min ago': 'Updated {count} min ago',
  'Updated {count} h ago': 'Updated {count} h ago',
  'Vehicle number': 'Vehicle number',
  Speed: 'Speed',
  'Time shared': 'Time shared',
  'Distance covered': 'Distance covered',
  'Average speed': 'Average speed',
  'Top speed': 'Top speed',
  'Could not reach Vahak': 'Could not reach Vahak',
  'Check your connection and try again.': 'Check your connection and try again.',
  'Wait a moment and try again.': 'Wait a moment and try again.',
  'Connection lost. Retrying…': 'Connection lost. Retrying…',
  'Re-centre map': 'Re-centre map',
  'Full screen': 'Full screen',
  'Exit full screen': 'Exit full screen',
  "Map of {name}'s live location": "Map of {name}'s live location",
  'The map could not load on this device.': 'The map could not load on this device.',
  Ended: 'Ended',
  // Rides shared with a signed-in account: "Shared with me" and the Home card.
  'Live rides': 'Live rides',
  'No location yet': 'No location yet',
  'This page shows where {name} is only while they are sharing.':
    'This page shows where {name} is only while they are sharing.',

  // --- Appearance and the festive layer ------------------------------------
  Appearance: 'Appearance',
  Theme: 'Theme',
  Light: 'Light',
  Dark: 'Dark',
  System: 'System',
  'Festive looks': 'Festive looks',
  'Garland, greeting and colours on festival days.':
    'Garland, greeting and colours on festival days.',
  'until {date}': 'until {date}',
  'Festive looks could not be saved to your account. Try again.':
    'Festive looks could not be saved to your account. Try again.',
  'Festive looks are on.': 'Festive looks are on.',
  'Turn off': 'Turn off',
  'Hide the greeting': 'Hide the greeting',
  'Latest headlines': 'Latest headlines',
  'For drivers': 'For drivers',
  'For fleet owners': 'For fleet owners',
  'For tour and taxi operators': 'For tour and taxi operators',
  'For shippers': 'For shippers',
  'For suppliers': 'For suppliers',
  'For truck associations': 'For truck associations',
  'For vehicle owners': 'For vehicle owners',
  'From the publishers. Opens on their site.': 'From the publishers. Opens on their site.',
  'Headlines language': 'Headlines language',
  'Headlines could not be loaded.': 'Headlines could not be loaded.',
  'No headlines right now. They refresh every half hour.':
    'No headlines right now. They refresh every half hour.',
  'opens in a new tab': 'opens in a new tab',

  // The dashboard, sign in and sign up.
  Show: 'Show',
  Hide: 'Hide',
  Menu: 'Menu',
  'Your password': 'Your password',
  'Back to the website': 'Back to the website',
  'Every vehicle you run, in one place': 'Every vehicle you run, in one place',
  'Needs you now': 'Needs you now',
  'Papers coming due': 'Papers coming due',
  Expired: 'Expired',
  'Last day today': 'Last day today',
  '1 day left': '1 day left',
  'days left': 'days left',
  'Nothing needs attention': 'Nothing needs attention',
  'Where the fleet is now': 'Where the fleet is now',
  'Where your vehicles are now': 'Where your vehicles are now',
  reporting: 'reporting',
  'Counted this morning': 'Counted this morning',
  'On time': 'On time',
  'Running late': 'Running late',
  Arrives: 'Arrives',
  'View all': 'View all',
  Unassigned: 'Unassigned',
  'No driver': 'No driver',
  Status: 'Status',
  'vs last month': 'vs last month',
  'Bookings to confirm': 'Bookings to confirm',
} as const;

/** Every translatable string. Other locales supply a subset of these. */
export type TranslationKey = keyof typeof en;

/** A locale catalogue. Partial: anything missing falls back to English. */
export type Catalogue = Partial<Record<TranslationKey, string>>;
