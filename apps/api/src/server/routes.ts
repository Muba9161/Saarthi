import type { FastifyInstance } from 'fastify';
import { ok } from '../lib/http';
import { config } from '../config/env';
import { authRoutes } from '../auth/auth.routes';
import { organizationRoutes } from '../modules/organizations/organization.routes';
import { truckRoutes } from '../modules/trucks/truck.routes';
import { driverRoutes } from '../modules/drivers/driver.routes';
import { documentRoutes } from '../modules/documents/document.routes';
import { mediaRoutes } from '../modules/media/media.routes';
import { resaleRoutes } from '../modules/resale/listing.routes';
import { profileRoutes } from '../modules/profiles/profile.routes';
import { qrRoutes } from '../modules/qr/qr.routes';
import {
  orderReturnCandidateRoutes,
  returnLoadRoutes,
} from '../modules/return-loads/return-load.routes';
import { verificationRoutes } from '../modules/verification/verification.routes';
import { identityVerificationRoutes } from '../modules/identity-verification/identity-verification.routes';
import { verificationCenterRoutes } from '../modules/verification-center/verification-center.routes';
import { notificationRoutes } from '../modules/notifications/notification.routes';
import { marketplaceRoutes } from '../modules/marketplace/marketplace.routes';
import { orderRoutes } from '../modules/orders/order.routes';
import {
  bookingFinanceRoutes,
  financeRoutes,
  orderFinanceRoutes,
} from '../modules/marketplace-finance/marketplace-finance.routes';
import { requirementRoutes } from '../modules/requirements/requirement.routes';
import { commerceRoutes } from '../modules/commerce/commerce.routes';
import { commerceAdminRoutes } from '../modules/commerce/commerce-admin.routes';
import { tripRoutes } from '../modules/trips/trip.routes';
import { handoverRoutes } from '../modules/trips/handover.routes';
import { trackingRoutes } from '../modules/tracking/tracking.routes';
import { nearbyRoutes } from '../modules/nearby/nearby.routes';
import { petrolStationRoutes } from '../modules/petrol-stations/petrol-station.routes';
import { fuelRateRoutes } from '../modules/fuel-rates/fuel-rate.routes';
import { festiveRoutes } from '../modules/festive/festive.routes';
import { licenceLookupRoutes } from '../modules/licence-lookup/licence-lookup.routes';
import { vehicleLookupRoutes } from '../modules/vehicle-lookup/vehicle-lookup.routes';
import { sosRoutes } from '../modules/sos/sos.routes';
import { simulationRoutes } from '../modules/simulation/simulation.routes';
import {
  analyticsRoutes,
  fuelRoutes,
  maintenanceRoutes,
} from '../modules/analytics/analytics.routes';
import { expenseRoutes } from '../modules/expenses/expense.routes';
import { adminRoutes } from '../modules/admin/admin.routes';
import { vehicleRoutes } from '../modules/vehicles/vehicle.routes';
import {
  ownershipReviewAdminRoutes,
  ownershipReviewRoutes,
} from '../modules/vehicles/ownership-review.routes';
import { vehiclePapersRoutes } from '../modules/vehicles/vehicle-papers.routes';
import { secureAccessRoutes } from '../modules/secure-access/secure-access.routes';
import { vehicleSharingRoutes } from '../modules/vehicle-sharing/vehicle-sharing.routes';
import {
  publicLiveRideRoutes,
  rideShareReportRoutes,
  rideShareRoutes,
  rideShareViewerRoutes,
} from '../modules/ride-shares/ride-share.routes';
import { associationRoutes } from '../modules/associations/association.routes';
import { travelRoutes } from '../modules/travel/travel.routes';
import { deviceRoutes } from '../modules/devices/device.routes';
import { vehiclePairingRoutes } from '../modules/devices/pairing.routes';
import { deviceClientRoutes } from '../modules/devices/device-client.routes';
import { videoGatewayRoutes } from '../modules/devices/video-gateway.routes';
import { telemetryRoutes } from '../modules/telemetry/telemetry.routes';
import { newsRoutes } from '../modules/news/news.routes';
import { terminalRoutes, vehicleTerminalRoutes } from '../modules/terminal/terminal.routes';
import { terminalClientRoutes } from '../modules/terminal/terminal-client.routes';
import { terminalPapersRoutes } from '../modules/terminal/terminal-papers.routes';
import { terminalScoreRoutes } from '../modules/terminal/terminal-score.routes';
import { terminalTripQueueRoutes } from '../modules/terminal/terminal-trip-queue.routes';
import { terminalSlipRoutes } from '../modules/terminal/terminal-slips.routes';
import { terminalReleaseRoutes } from '../modules/terminal/release.routes';
import { DRIVER_APP, OWNER_APP, publicAppRoutes } from '../modules/terminal/app-download.routes';
import { deviceGatewayRoutes } from '../modules/telemetry/gateway.routes';
import { safetyClipGatewayRoutes } from '../modules/telemetry/safety-clip.routes';
import { aiRoutes } from '../modules/ai/ai.routes';
import { loanRoutes, vehicleLoanRoutes } from '../modules/loans/loan.routes';
import { subscriptionRoutes } from '../modules/subscriptions/subscription.routes';
import { cashfreeWebhookRoutes, paymentRoutes } from '../modules/payments/payment.routes';
import { publicReferralRoutes, salesRoutes } from '../modules/sales/sales.routes';
import { salesmanSignupRoutes } from '../modules/sales/salesman-signup.routes';
import { referralProgramRoutes } from '../modules/referral-program/referral-program.routes';
import { walletRoutes } from '../modules/wallet/wallet.routes';
import { viewPreferenceRoutes } from '../modules/preferences/view-preference.routes';
import {
  cameraRoutes,
  cameraStreamRoutes,
  vehicleCameraRoutes,
} from '../modules/devices/camera.routes';
import { tollRoutes, tripTollRoutes, vehicleTollRoutes } from '../modules/toll/toll.routes';
import {
  serviceHistoryRoutes,
  vehicleServiceRoutes,
} from '../modules/maintenance/service-history.routes';

/**
 * Versioned API surface. Every feature module registers its own route file
 * here; nothing is mounted implicitly, so the routing table is always
 * auditable from a single place.
 */
export async function registerApiRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (_request, reply) =>
    ok(reply, {
      name: 'Saarthi API',
      version: 'v1',
      environment: config.env,
      demoMode: config.demo.enabled,
      documentation: '/docs/API.md',
    }),
  );

  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(organizationRoutes, { prefix: '/organizations' });
  await app.register(truckRoutes, { prefix: '/trucks' });
  await app.register(driverRoutes, { prefix: '/drivers' });
  await app.register(documentRoutes, { prefix: '/documents' });
  // Images. Mounted apart from /documents because a photograph is not a
  // compliance artefact: different lifecycle, different access rules, and a
  // public-visibility asset must be servable without a session.
  await app.register(mediaRoutes, { prefix: '/media' });
  await app.register(resaleRoutes, { prefix: '/resale' });
  await app.register(profileRoutes, { prefix: '/profile' });
  // QR identity. Its /resolve/:token route is intentionally reachable without a
  // session for codes that opt into public resolution.
  await app.register(qrRoutes, { prefix: '/qr' });
  await app.register(returnLoadRoutes, { prefix: '/return-loads' });
  // Return-load candidates for a specific order, mounted next to the order it
  // asks about rather than under /return-loads.
  await app.register(orderReturnCandidateRoutes, { prefix: '/orders' });
  await app.register(verificationRoutes, { prefix: '/verification' });
  // Instant identity checks — Aadhaar, PAN, Voter ID, GSTIN. Mounted apart
  // from /verification because they answer a different question: that one is
  // a case a reviewer works, this one is a number a government source either
  // confirms or does not.
  await app.register(identityVerificationRoutes, { prefix: '/identity' });
  // Pay & Verify: the customer pays Saarthi's verification fee, then the
  // check above runs. Also the per-account verification wizard's steps.
  await app.register(verificationCenterRoutes, { prefix: '/verification-center' });
  await app.register(marketplaceRoutes, { prefix: '/marketplace' });
  await app.register(orderRoutes, { prefix: '/orders' });
  // An order's marketplace money: 30% on confirmation, the supplier leg, the
  // balance after delivery.
  await app.register(orderFinanceRoutes, { prefix: '/orders' });
  // The customer's cross-category front door. Mounted apart from /orders
  // because a requirement is not an order yet — it may become one, or a
  // travel booking, or nothing at all if nobody bids.
  await app.register(requirementRoutes, { prefix: '/requirements' });
  // The shared commerce taxonomy, the one-line interpreter behind seller and
  // customer entry, and seller matching for fleet owners.
  await app.register(commerceRoutes, { prefix: '/commerce' });
  await app.register(tripRoutes, { prefix: '/trips' });
  // The customer's delivery / pickup code, and the owner's written override.
  await app.register(handoverRoutes, { prefix: '/handover' });
  await app.register(trackingRoutes, { prefix: '/tracking' });
  await app.register(nearbyRoutes, { prefix: '/nearby' });
  await app.register(petrolStationRoutes, { prefix: '/petrol-stations' });
  await app.register(fuelRateRoutes, { prefix: '/fuel-rates' });
  await app.register(vehicleLookupRoutes, { prefix: '/vehicles' });
  // The secure PIN and passkeys that unlock sensitive details, like the full RC.
  await app.register(secureAccessRoutes, { prefix: '/security' });
  await app.register(licenceLookupRoutes, { prefix: '/drivers' });
  await app.register(sosRoutes, { prefix: '/sos' });
  await app.register(maintenanceRoutes, { prefix: '/maintenance' });
  // What a vehicle has already had done to it, as distinct from what is
  // scheduled — different lifecycle, different provenance rules.
  await app.register(serviceHistoryRoutes, { prefix: '/service-history' });
  await app.register(fuelRoutes, { prefix: '/fuel' });
  // Road expense slips other than fuel — tolls paid in cash, parking, repairs.
  await app.register(expenseRoutes, { prefix: '/fleet/expenses' });
  // FASTag and toll. Mounted under /fleet alongside fuel: both are running
  // costs a dispatcher works with, not owner-only financial data.
  await app.register(tollRoutes, { prefix: '/fleet/toll' });
  await app.register(analyticsRoutes, { prefix: '/analytics' });
  await app.register(notificationRoutes, { prefix: '/notifications' });
  await app.register(subscriptionRoutes, { prefix: '/subscriptions' });
  // Confirming a payment after a hosted checkout, and the gateway's webhook.
  // The webhook is public — Cashfree is the caller — and trusted only through
  // its signature.
  await app.register(paymentRoutes, { prefix: '/payments' });
  await app.register(cashfreeWebhookRoutes, { prefix: '/webhooks/cashfree' });
  // Selling Saarthi: leads, referrals, commission and tracker handover. One
  // module inside this application — there is no separate sales portal, no
  // Saarthi Rahi site and no Saarthi Rahi app.
  await app.register(salesRoutes, { prefix: '/sales' });
  // The referral landing target. Registered without the session guard, exactly
  // like `/qr/resolve/:token` above and for the same reason: a referral link is
  // opened by somebody who does not have a Saarthi account yet. It reveals only
  // a display name and whether the code is real.
  await app.register(publicReferralRoutes, { prefix: '/referrals/public' });
  // A Saarthi Rahi signing themselves up with their GODID. Public, like the
  // referral landing target: they have no Saarthi account yet.
  await app.register(salesmanSignupRoutes, { prefix: '/salesman-signup' });
  // Refer & Earn — one Saarthi user referring another. A separate program from
  // the Saarthi Rahi/GODID channel above, with its own codes and records.
  await app.register(referralProgramRoutes, { prefix: '/referral-program' });
  // The wallet those referrals pay into, and cash-out to a verified bank account.
  await app.register(walletRoutes, { prefix: '/wallet' });
  // A person's own settings about their own screens — authentication is the
  // only guard, because the queries are scoped to their user id.
  await app.register(viewPreferenceRoutes, { prefix: '/me/view-preferences' });
  await app.register(simulationRoutes, { prefix: '/simulation' });
  await app.register(aiRoutes, { prefix: '/ai' });
  // The generalized vehicle surface sits under /fleet/vehicles because
  // /vehicles is the RC-lookup surface for arbitrary registration numbers.
  // Different resource, different trust level, so different path.
  await app.register(vehicleRoutes, { prefix: '/fleet/vehicles' });
  // Asking the Saarthi team to confirm a vehicle is the account's, when the RC
  // owner's name cannot be matched automatically; reviewers decide under /admin.
  await app.register(ownershipReviewRoutes, { prefix: '/fleet/ownership-reviews' });
  await app.register(ownershipReviewAdminRoutes, { prefix: '/admin/ownership-reviews' });
  // Another account's vehicle, seen and used through an accepted share.
  await app.register(vehicleSharingRoutes, { prefix: '/fleet/sharing' });
  // Riding along: a Personal plan account holder shares the ride with family
  // they choose, and with anyone holding the live link.
  await app.register(rideShareRoutes, { prefix: '/ride-shares' });
  await app.register(rideShareReportRoutes, { prefix: '/ride-shares' });
  await app.register(rideShareViewerRoutes, { prefix: '/ride-shares' });
  await app.register(publicLiveRideRoutes, { prefix: '/public/live' });
  // The festival calendar for the Android apps. Public: nothing about the caller.
  await app.register(festiveRoutes, { prefix: '/festive' });
  // Vehicle finance. Mounted under /fleet because it is fleet-owner data, and
  // the per-vehicle panel sits alongside the vehicle it belongs to.
  await app.register(loanRoutes, { prefix: '/fleet/loans' });
  await app.register(vehicleLoanRoutes, { prefix: '/fleet/vehicles' });
  await app.register(vehicleServiceRoutes, { prefix: '/fleet/vehicles' });
  await app.register(vehicleCameraRoutes, { prefix: '/fleet/vehicles' });
  // A vehicle's papers, filed into folders with its virtual RC, for the owner app.
  await app.register(vehiclePapersRoutes, { prefix: '/fleet/vehicles' });
  // Vehicle → Hardware → Add Device. Issuing the QR belongs beside the vehicle
  // it connects something to, not under /devices.
  await app.register(vehiclePairingRoutes, { prefix: '/fleet/vehicles' });
  // Connecting a Saarthi Terminal, beside the device pairing it sits next to on
  // the same Hardware screen.
  await app.register(vehicleTerminalRoutes, { prefix: '/fleet/vehicles' });
  await app.register(vehicleTollRoutes, { prefix: '/fleet/vehicles' });
  // Trip cost and toll variance, mounted where the question is asked.
  await app.register(tripTollRoutes, { prefix: '/trips' });
  await app.register(associationRoutes, { prefix: '/associations' });
  await app.register(travelRoutes, { prefix: '/travel' });
  await app.register(bookingFinanceRoutes, { prefix: '/travel/bookings' });
  // A business's payout bank account and the commissions taken on its profit.
  await app.register(financeRoutes, { prefix: '/finance' });
  await app.register(deviceRoutes, { prefix: '/devices' });
  // Saarthi Terminal, people-facing half: the driver asking to be assigned to a
  // vehicle, and the owner or provider deciding. The terminal's own half is
  // mounted under /device-gateway below, because its caller is a device.
  await app.register(terminalRoutes, { prefix: '/terminal' });
  // Shipping new Terminal builds. Platform administration, not a fleet's — see
  // `release.routes.ts`.
  await app.register(terminalReleaseRoutes, { prefix: '/terminal-releases' });
  // The driver and owner apps' APKs for anybody, offered from the marketing
  // site. Public, like the referral landing target: the visitor has no Saarthi
  // account yet, and each app itself still asks them to sign in.
  await app.register(publicAppRoutes(DRIVER_APP), { prefix: '/driver-app/public' });
  await app.register(publicAppRoutes(OWNER_APP), { prefix: '/owner-app/public' });
  await app.register(telemetryRoutes, { prefix: '/telemetry' });
  await app.register(newsRoutes, { prefix: '/news' });
  // Multi-camera devices (YC06). Registration hangs off the device; watching a
  // camera is its own surface, because that is how a person thinks about it.
  await app.register(cameraRoutes, { prefix: '/devices' });
  await app.register(cameraStreamRoutes, { prefix: '/cameras' });
  // Device-authenticated ingestion. Mounted apart from the user-facing API
  // because it does not use the session guard at all.
  //
  // Two plugins share the prefix: the original firmware-facing gateway, and the
  // client surface an app-based device needs on top of it (enrolment, pairing,
  // heartbeat, its own identity). They are separate files because their callers
  // differ — a Freematics never enrols and a phone never speaks Freematics —
  // but they are one endpoint from the device's point of view, and splitting
  // the base URL would mean configuring two.
  await app.register(deviceClientRoutes, { prefix: '/device-gateway' });
  await app.register(deviceGatewayRoutes, { prefix: '/device-gateway' });
  // A camera's answer to a CAPTURE_EVENT_CLIP command.
  await app.register(safetyClipGatewayRoutes, { prefix: '/device-gateway' });
  // The Saarthi Terminal client surface. A third plugin on the same prefix, so
  // a tablet in a truck configures one base URL and no more. It re-declares
  // nothing: heartbeat, telemetry, location, SOS, commands and camera are the
  // endpoints above, used unchanged.
  await app.register(terminalClientRoutes, { prefix: '/device-gateway/terminal' });
  // The driver's papers wallet and road expense slips, on the same base URL.
  await app.register(terminalPapersRoutes, { prefix: '/device-gateway/terminal' });
  await app.register(terminalScoreRoutes, { prefix: '/device-gateway/terminal' });
  await app.register(terminalTripQueueRoutes, { prefix: '/device-gateway/terminal' });
  await app.register(terminalSlipRoutes, { prefix: '/device-gateway/terminal' });
  // The video gateway's authorisation callback. Its caller is an SFU, not a
  // person and not a device — the signed ticket it presents is the whole
  // credential, and it is verified inside the route.
  await app.register(videoGatewayRoutes, { prefix: '/video-gateway' });
  await app.register(adminRoutes, { prefix: '/admin' });
  await app.register(commerceAdminRoutes, { prefix: '/admin/commerce' });
}
