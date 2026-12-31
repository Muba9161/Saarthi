# Changelog

All notable changes to Saarthi are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/). Entries are compiled at release time from the
Conventional Commit titles merged into `develop`; see
[CONTRIBUTING.md](CONTRIBUTING.md#releases-lead).

## [Unreleased]

### Added

- **One Vahak phone app**: the owner app and Humsafar are now one app. Everybody signs in on the
  same screen and the account decides whether the owner's or the driver's screens open. It keeps
  Humsafar's identity, so a phone with Humsafar gets it as an update.
- **Night design** for the whole phone app, in dark and light, with the website's opening splash.
- **Languages**: the driving score is translated into every language, and Marathi is complete.
- **Vahak updates itself**: on Wi-Fi a new version is fetched and put in while the app is not in
  use. On mobile data it asks first.
- The first screen shows one kind of vehicle after another, from a scooter to a truck.

### Changed

- Creating a driver account in the app takes five steps: name and mobile number are asked together.
- App lock, language and appearance are one set of choices for owners and drivers.
- The app opens faster and scrolls smoothly on small phones.

### Fixed

- The account page no longer freezes the app.
- Opening the app no longer signs a person out at random.

### Removed

- `apps/owner-android`: its screens moved into the `:owner` module of `apps/terminal-android`.

## [1.1.0] - 2026-12-29

VorldX Saarthi becomes a family of products. The app that was called Saarthi is now **VorldX
Vahak**, on an address of its own, and `vorldxsaarthi.com` becomes the home of the whole family.
Accounts and data stay as they are. People sign in once more on the new address.

### Added

- **Public websites**: a landing page for the VorldX Saarthi family and a public page for Vahak,
  built as light static pages.
- **Vahak design**: new colours, type, app frame, maps, emails and opening splash, in light and
  dark. The dashboard opens with what needs attention.
- **Sign-up**: each answer is checked as it is given, including an email or mobile number that
  already has an account. The plan is asked for before the account type.
- **Live rides**: share a ride with family by link, with the road travelled and a journey summary.
- **Live cameras**: watch a vehicle's cameras from the web and the owner app, through the driver's
  phone or an ESP32-CAM unit, and get a clip of each harsh event.
- **In the cab**: spoken warnings, rewards for safe driving, and headlines.
- **Trips**: handover codes at delivery and pickup, and payment receipts.
- **Owner app**: public download, drive mode, push notifications, languages, running costs,
  marketplace, live map and Saarthi AI screens.
- **Plans**: subscription coupons and paid full RC details.
- **Festive looks** for the web and the Android apps.
- **Platform admins** can work inside any organization.
- **Deployment**: the server serves Saarthi and Vahak on separate addresses, and runs the live
  video gateway and the video bridge.

### Changed

- The driver app goes by its own name, Humsafar, everywhere.
- Sign-in, sign-up and password reset are pages again instead of a window over the landing page.
- Personal account screens speak about vehicles, not only trucks.
- The insurance folder shows the owner's real documents.
- ESP32-CAM live video is smoother.

### Fixed

- Readings and alerts combine all the devices fitted to a vehicle.
- A phone camera stays on while a viewer reopens it, and the owner app reconnects a dropped view.
- ESP32-CAM: blocky pictures, memory limits, and engine and fault-code readings.
- Humsafar stays signed in, and shared rides stay private.
- The live map no longer crashes while the basemap switches.
- A missing business name at sign-up is reported at once, not on the last step.

## [1.0.0] - 2026-10-14

The first tagged release of VorldX Saarthi, live at [vorldxsaarthi.com](https://vorldxsaarthi.com).
Work before this release was not versioned, so this entry summarises the platform as released.

### Apps

- **Web app and API**: React web app on a Fastify, Prisma and PostgreSQL API.
- **VorldX Saarthi**: the owner app for Android.
- **Humsafar**: the driver app for Android.
- **Saarthi Terminal**: the driver cockpit for a vehicle-mounted Android tablet.
- **Saarthi Device**: the test harness for phone GPS, camera, sensors and simulated telemetry.

### Added

- **Accounts**: sign-in, sessions, password reset, and roles with multi-tenant isolation enforced
  on the server.
- **Plans and billing**: subscription plans and limits, `+1 vehicle` top-ups, trackers, payments
  and wallet.
- **Verification**: driver, vehicle and business verification, identity checks, RC and driving
  licence lookup, and documents with expiry tracking.
- **Fleet**: vehicles, drivers and assignments, vehicle sharing, maintenance, fuel, expenses,
  service history, and loans with EMI reminders.
- **Trips and tracking**: trip lifecycle, live tracking over WebSockets, 3D maps, truck navigation,
  OBD and camera devices, FASTag and toll, and a GPS simulator.
- **Marketplace**: one front door for material, freight, cab and tour requirements, bidding,
  orders, the seller catalogue, return loads, resale and travel.
- **Safety**: SOS network, explainable driver scoring, and nearby services and fuel stations with
  published prices.
- **Intelligence**: AI copilot with an authorised tool registry, daily fleet brief, analytics and
  the digital truck passport.
- **Growth**: Saarthi Rahi sales and the referral programme.
- **Privacy**: QR identity with per-field masking, audit logging and account retention.
- **Contribution workflow**: branch and commit rules, and automatic checks on every pull request;
  see [CONTRIBUTING.md](CONTRIBUTING.md).

[Unreleased]: https://github.com/Muba9161/Saarthi/compare/v1.1.0...develop
[1.1.0]: https://github.com/Muba9161/Saarthi/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Muba9161/Saarthi/releases/tag/v1.0.0
