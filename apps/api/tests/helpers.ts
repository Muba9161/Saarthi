import type { FastifyInstance } from 'fastify';
import {
  MembershipStatus,
  OrganizationType,
  PlanTier,
  VEHICLE_TOPUP,
  DEFAULT_TRACKER_PRODUCT,
  trackerProduct,
  type RoleName,
  SubscriptionStatus,
  VerificationStatus,
  emailSchema,
  type SessionPayload,
} from '@saarthi/shared';
import bcrypt from 'bcryptjs';
import { buildApp } from '../src/server/app';
import { prisma } from '../src/database/prisma';
import { storeRegistrationEmailCode } from '../src/auth/email-verification.service';

/**
 * Shared test utilities: a booted app instance, tenant/user factories and a
 * fast truncate between test files. Everything here talks to the real
 * PostgreSQL test database — nothing is stubbed, so the tests exercise the
 * same code paths production will.
 */

let app: FastifyInstance | null = null;

export async function getApp(): Promise<FastifyInstance> {
  if (!app) {
    app = await buildApp();
    await app.ready();
  }
  return app;
}

/**
 * Shut the Fastify instance down, and leave the database alone.
 *
 * This used to `$disconnect()` the *shared* Prisma client, which is fine for a
 * suite running by itself and wrong for a suite running in company: every file
 * in this project imports the same client, so one file finishing tore the
 * connection out from under whichever ran next. The symptom was forty-odd
 * failures reading "Engine is not yet connected" in a file that had not changed
 * — and it only appeared once suites existed that call services directly rather
 * than booting their own app.
 *
 * Nothing needs disconnecting here. Vitest ends the process when the run
 * finishes, which closes the pool; and a client left connected between files is
 * exactly what the next file wants.
 */
export async function closeApp(): Promise<void> {
  if (app) {
    await app.close();
    app = null;
  }
}

/** Truncate every operational table, keeping reference data intact. */
/**
 * Refuse to touch a database that is not a test database.
 *
 * `resetDatabase` truncates every table. The only thing that made that safe was
 * `setup.ts` rewriting DATABASE_URL to `saarthi_test` — a single string
 * substitution, with nothing verifying it had worked.
 *
 * It stopped working once two PostgreSQL servers were listening on the same
 * port: connections landed on whichever answered first, and a developer's
 * database was truncated by a test run. Recovering that is not possible, so the
 * cost of being wrong here is unbounded and the check has to be a hard
 * precondition rather than a convention.
 *
 * Asserted against the *live connection* rather than the environment variable,
 * because the whole class of failure is the two disagreeing.
 */
let verifiedTestDatabase = false;

async function assertTestDatabase(): Promise<void> {
  if (verifiedTestDatabase) return;

  const [row] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  const name = row?.db ?? '(unknown)';

  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests: connected to database "${name}", which is not a test database.\n` +
        `\n` +
        `resetDatabase() truncates every table, so this would destroy real data.\n` +
        `\n` +
        `Most likely cause: something else is listening on the database port — for\n` +
        `example a Docker postgres container alongside a native server — so the\n` +
        `connection did not reach the server the URL names. Check with:\n` +
        `  docker ps --filter name=postgres\n`,
    );
  }

  verifiedTestDatabase = true;
}

export async function resetDatabase(): Promise<void> {
  await assertTestDatabase();

  const tables = [
    'sos_events',
    'sos_responders',
    'sos_incidents',
    'ai_messages',
    'ai_conversations',
    'ai_insights',
    'ai_usage',
    'simulations',
    'requirement_events',
    'requirement_bids',
    'requirements',
    'order_ratings',
    'order_events',
    'order_quotes',
    'orders',
    'trip_stops',
    'trip_events',
    'trips',
    'truck_locations',
    'truck_events',
    'toll_transactions',
    'fastag_accounts',
    'fuel_records',
    'loan_reminders',
    'loan_events',
    'loan_payments',
    'loan_installments',
    'vehicle_loans',
    'maintenance_records',
    'truck_assignments',
    'vehicle_ownership_reviews',
    'trucks',
    'driver_achievements',
    'driver_score_disputes',
    'driver_score_events',
    'driver_scores',
    'drivers',
    'verification_events',
    'verification_documents',
    'verification_cases',
    // Identity checks reference a driver, an organization and a document, so
    // they truncate before all three. Leaving them out let a verified Aadhaar
    // from one test file survive into the next.
    'identity_verifications',
    'document_versions',
    'documents',
    'materials',
    'suppliers',
    'customers',
    'nearby_places',
    'petrol_stations',
    'vehicle_lookups',
    'licence_lookups',
    // Mobility expansion. CASCADE would reach most of these through their
    // organization FK, but listing them keeps the reset explicit and means a
    // table that later loses its FK does not silently start leaking between
    // test files.
    'telemetry_diagnostic_codes',
    'safety_event_clips',
    'news_headlines',
    'telemetry_alerts',
    'telemetry_readings',
    'telemetry_alert_rules',
    'geofences',
    'mock_device_runs',
    'video_stream_sessions',
    'device_cameras',
    'device_events',
    'device_commands',
    'device_pairing_tokens',
    'device_enrolments',
    'device_assignments',
    'hardware_devices',
    'travel_reviews',
    'verification_charges',
    'payment_webhook_events',
    'payments',
    'travel_booking_events',
    'travel_bookings',
    'travel_itinerary_days',
    'travel_packages',
    'provider_service_areas',
    'service_provider_profiles',
    'association_responders',
    'association_alert_events',
    'association_alerts',
    'association_coverage_areas',
    'association_profiles',
    // Batch-2 expansion. Listed for the same reason as the mobility tables:
    // most would be reached by CASCADE, but an explicit list means a table that
    // later loses its FK cannot silently start leaking between test files.
    'trip_hazard_alerts',
    'route_hazard_reports',
    'route_hazards',
    'relay_events',
    'relay_offers',
    'relay_deliveries',
    'last_mile_partners',
    'transfer_hubs',
    'city_access_restrictions',
    'return_load_matches',
    'return_load_requests',
    'qr_scans',
    'qr_codes',
    'qr_privacy_policies',
    'organization_profiles',
    'user_profiles',
    'vehicle_transfers',
    'vehicle_listing_watches',
    'vehicle_listing_events',
    'vehicle_inspection_requests',
    'vehicle_listing_offers',
    'vehicle_listings',
    'material_price_tiers',
    'stock_reservations',
    'stock_movements',
    'stock_items',
    'inventory_locations',
    'media_assets',
    'notification_deliveries',
    'notification_preferences',
    'notifications',
    'audit_logs',
    'password_reset_tokens',
    'sessions',
    /*
     * Sales, referrals and their wallet rewards.
     *
     * Listed explicitly and in dependency order, like the expansion tables
     * above. It matters more here than elsewhere: the attribution table carries
     * a partial unique index on live rows per organization, so a single
     * attribution surviving from one test file would make the *next* file's
     * registration silently uncredited — a failure that reads as an attribution
     * bug rather than as leaked state.
     */
    'tracker_handovers',
    'wallet_entries',
    'wallet_cashouts',
    'wallet_bank_accounts',
    'user_referrals',
    'referral_program_codes',
    'sales_lead_events',
    'sales_leads',
    'referral_attributions',
    'salesman_profiles',
    'vehicle_trackers',
    'vehicle_subscription_topups',
    'subscriptions',
    'memberships',
    'user_view_preferences',
    'user_roles',
    'users',
    'organizations',
  ];
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${tables.map((table) => `"${table}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
}

/**
 * The error half of an API envelope, as a test reads it.
 *
 * `details` is part of the contract rather than an extra — it is where a
 * refusal says *which* limit, feature or check was in the way, and a test that
 * cannot see it can only assert that something went wrong.
 */
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export const TEST_PASSWORD = 'TestPass123!';

let uniqueCounter = 0;
export function unique(prefix: string): string {
  uniqueCounter += 1;
  return `${prefix}${Date.now().toString(36)}${uniqueCounter}`;
}

export function uniquePhone(): string {
  uniqueCounter += 1;
  const suffix = String(1000000 + (uniqueCounter % 8999999)).padStart(7, '0');
  return `+919${String(Date.now() % 100).padStart(2, '0')}${suffix}`;
}

export interface TestOrganization {
  id: string;
  name: string;
  inviteCode: string;
}

/**
 * How much vehicle capacity a test tenant starts with, on top of the one
 * vehicle its plan covers.
 *
 * Both plans cover exactly one vehicle; fleet size is bought per vehicle. A
 * Business tenant in a test therefore needs the top-ups a real business
 * customer would have bought, or a test about trip dispatch fails on a
 * capacity error while trying to create its second truck.
 *
 * Personal gets none, deliberately. That is the plan the capacity tests are
 * written against, and quietly handing it room would make
 * `PLAN_LIMIT_REACHED` unreachable — a gate that cannot be tripped is a gate
 * nobody will notice breaking.
 */
const DEFAULT_TOPUPS: Record<PlanTier, number> = {
  // Free covers no vehicles at all, so there is nothing to top up. A test that
  // wanted vehicle capacity would not be creating a Free tenant.
  [PlanTier.FREE]: 0,
  [PlanTier.PERSONAL]: 0,
  [PlanTier.BUSINESS]: 60,
  // Supplier runs no vehicles, exactly like Free.
  [PlanTier.SUPPLIER]: 0,
};

/**
 * A tenant to test against.
 *
 * `trackers` is what a test asks for when it needs connected hardware. The
 * telemetry capabilities are not on any plan — they are granted by owning a
 * tracker, and the device allowance is the tracker count — so a device test has
 * to buy them the way a customer would. Passing a number here is the test
 * equivalent of that purchase.
 *
 * `vehicleTopUps` overrides `DEFAULT_TOPUPS` for a test that wants to pin the
 * capacity exactly, which the subscription suite does.
 */
export async function createOrganization(
  type: OrganizationType = OrganizationType.FLEET_OWNER,
  tier: PlanTier = PlanTier.BUSINESS,
  options: { trackers?: number; vehicleTopUps?: number } = {},
): Promise<TestOrganization> {
  const organization = await prisma.organization.create({
    data: {
      name: unique('Test Org '),
      type,
      inviteCode: unique('SR-T').toUpperCase().slice(0, 12),
      verificationStatus: VerificationStatus.VERIFIED,
      city: 'New Delhi',
      state: 'Delhi',
      latitude: 28.6139,
      longitude: 77.209,
    },
  });

  const plan = await prisma.subscriptionPlan.findUnique({ where: { tier } });
  if (plan) {
    await prisma.subscription.create({
      data: {
        organizationId: organization.id,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(Date.now() - 86_400_000),
        endsAt: new Date(Date.now() + 365 * 86_400_000),
      },
    });
  }

  if (type === OrganizationType.SUPPLIER) {
    await prisma.supplier.create({
      data: { organizationId: organization.id, verificationStatus: VerificationStatus.VERIFIED },
    });
  }
  if (type === OrganizationType.CUSTOMER) {
    await prisma.customer.create({
      data: { organizationId: organization.id, verificationStatus: VerificationStatus.VERIFIED },
    });
  }

  const topUps = options.vehicleTopUps ?? DEFAULT_TOPUPS[tier] ?? 0;
  if (topUps > 0) {
    await prisma.vehicleSubscriptionTopUp.createMany({
      data: Array.from({ length: topUps }, () => ({
        organizationId: organization.id,
        status: 'ACTIVE' as const,
        priceMonthly: VEHICLE_TOPUP.priceMonthly,
        // No expiry: a test must not start failing because its fixture lapsed
        // partway through a long suite.
        expiresAt: null,
      })),
    });
  }

  if (options.trackers && options.trackers > 0) {
    await prisma.vehicleTracker.createMany({
      data: Array.from({ length: options.trackers }, () => ({
        organizationId: organization.id,
        status: 'ACTIVE' as const,
        product: DEFAULT_TRACKER_PRODUCT,
        pricePaid: trackerProduct(DEFAULT_TRACKER_PRODUCT).priceOneTime,
      })),
    });
  }

  return { id: organization.id, name: organization.name, inviteCode: organization.inviteCode };
}

export interface TestUser {
  id: string;
  email: string;
  organizationId: string | null;
  accessToken: string;
  driverId?: string;
}

/** Create a user with a role, membership and a signed-in session. */
export async function createUser(options: {
  role: RoleName;
  organizationId?: string | null;
  driver?: boolean;
}): Promise<TestUser> {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: options.role } });
  const email = `${unique('user')}@test.local`;

  const user = await prisma.user.create({
    data: {
      email,
      phone: uniquePhone(),
      passwordHash: await bcrypt.hash(TEST_PASSWORD, 4),
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
      roles: { create: { roleId: role.id } },
    },
  });

  if (options.organizationId) {
    await prisma.membership.create({
      data: {
        userId: user.id,
        organizationId: options.organizationId,
        role: options.role,
        status: MembershipStatus.ACTIVE,
        isPrimary: true,
      },
    });
  }

  let driverId: string | undefined;
  if (options.driver && options.organizationId) {
    const driver = await prisma.driver.create({
      data: {
        userId: user.id,
        organizationId: options.organizationId,
        licenseNumber: unique('DL-'),
        licenseExpiryDate: new Date(Date.now() + 365 * 86_400_000),
        verificationStatus: VerificationStatus.VERIFIED,
      },
    });
    driverId = driver.id;
  }

  const instance = await getApp();
  const response = await instance.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password: TEST_PASSWORD },
  });

  const body = response.json() as { data: { accessToken: string } };

  return {
    id: user.id,
    email,
    organizationId: options.organizationId ?? null,
    accessToken: body.data.accessToken,
    ...(driverId ? { driverId } : {}),
  };
}

export function authHeaders(user: TestUser): Record<string, string> {
  return { authorization: `Bearer ${user.accessToken}` };
}

const REGISTER_URL = '/api/v1/auth/register';

/**
 * A registration payload with a genuine email code attached.
 *
 * Every registration must carry the code emailed to its address. The suite has
 * no mailbox, so a code is minted straight into the table instead — the API
 * still checks it exactly as it would a real one. A payload that names
 * `emailCode` itself is left alone, which is how the verification tests send
 * wrong, reused or missing codes.
 */
async function withRegistrationEmailCode(payload: unknown): Promise<unknown> {
  if (typeof payload !== 'object' || payload === null || 'emailCode' in payload) return payload;
  const email = emailSchema.safeParse((payload as { email?: unknown }).email);
  if (!email.success) return payload;
  const { code } = await storeRegistrationEmailCode(email.data);
  return { ...payload, emailCode: code };
}

/** Convenience: perform an authenticated request and return the parsed body. */
export async function request<T = unknown>(options: {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  url: string;
  user?: TestUser;
  payload?: unknown;
  headers?: Record<string, string>;
}): Promise<{
  status: number;
  body: { success: boolean; data: T; error?: ApiErrorBody };
}> {
  const instance = await getApp();
  const payload =
    options.method === 'POST' && options.url === REGISTER_URL
      ? await withRegistrationEmailCode(options.payload)
      : options.payload;
  const response = await instance.inject({
    method: options.method,
    url: options.url,
    ...(payload !== undefined ? { payload: payload as object } : {}),
    headers: {
      ...(options.user ? authHeaders(options.user) : {}),
      ...options.headers,
    },
  });

  return {
    status: response.statusCode,
    body: response.json() as {
      success: boolean;
      data: T;
      error?: ApiErrorBody;
    },
  };
}

/**
 * A request whose body is not JSON.
 *
 * `request` above parses every response, which is right for an API and wrong
 * for the handful of endpoints that stream bytes — a QR image, a document, a
 * driver's arrival photo. Those need the status and the headers, and parsing
 * their body throws before a test can assert anything about either.
 */
export async function requestRaw(options: {
  method: 'GET' | 'POST';
  url: string;
  user?: TestUser;
  headers?: Record<string, string>;
}): Promise<{ status: number; headers: Record<string, unknown>; body: Buffer }> {
  const instance = await getApp();
  const response = await instance.inject({
    method: options.method,
    url: options.url,
    headers: {
      ...(options.user ? authHeaders(options.user) : {}),
      ...options.headers,
    },
  });

  return {
    status: response.statusCode,
    headers: response.headers as Record<string, unknown>,
    body: response.rawPayload,
  };
}

export interface MultipartFile {
  fieldName: string;
  fileName: string;
  contentType: string;
  content: Buffer;
}

/**
 * Build a multipart/form-data body by hand so upload routes can be exercised
 * end-to-end through `app.inject` without an extra dependency.
 *
 * Takes a *list* of files. It used to take exactly one, which is why a bug
 * where the server aborted the second file part went unnoticed until a driver
 * tried to upload an arrival photo: the browser sends the photo and its
 * thumbnail, and no test could express that shape.
 */
export function multipart(
  fields: Record<string, string>,
  file?: MultipartFile | MultipartFile[],
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = `----saarthitest${Date.now().toString(16)}`;
  const chunks: Buffer[] = [];

  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }

  const files = file === undefined ? [] : Array.isArray(file) ? file : [file];
  for (const part of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${part.fieldName}"; filename="${part.fileName}"\r\n` +
          `Content-Type: ${part.contentType}\r\n\r\n`,
      ),
      part.content,
      Buffer.from('\r\n'),
    );
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));

  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

/**
 * The smallest bytes that sniff as a JPEG.
 *
 * Uploads are typed by content, never by the declared header, so a test image
 * has to start with a real SOI marker. Nothing beyond it needs to decode: the
 * media library stores the bytes and does not render them.
 */
export function sampleJpeg(sizeBytes = 512): Buffer {
  const body = Buffer.alloc(Math.max(0, sizeBytes - 4), 0x20);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), body]);
}

/**
 * Upload an image through `POST /media` as the apps do, and return its id.
 *
 * For tests about where a photo shows up afterwards, not about the upload's
 * own validation, which the media tests cover.
 */
export async function uploadImage(
  user: TestUser,
  target: { ownerType: string; ownerId: string; purpose: string },
): Promise<string> {
  const body = multipart(target, {
    fieldName: 'file',
    fileName: 'photo.jpg',
    contentType: 'image/jpeg',
    content: sampleJpeg(2_048),
  });
  const response = await request<{ id: string }>({
    method: 'POST',
    url: '/api/v1/media',
    user,
    payload: body.payload,
    headers: body.headers,
  });
  if (response.status !== 201) {
    throw new Error(
      `Could not upload an image: ${response.status} ${response.body.error?.message}`,
    );
  }
  return response.body.data.id;
}

/** A small but structurally valid PDF, for document upload tests. */
export function samplePdf(title = 'Test Document'): Buffer {
  const content = `BT /F1 14 Tf 60 760 Td (${title}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${offset.toString().padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

export type { SessionPayload };

/**
 * Give a user a secure PIN and enter it on their session, as the unlock screen
 * would — for tests that need the full RC or a PIN-guarded setting. The PIN is
 * written straight to the row (setting one through the API also takes the
 * account password, which the secure-access suite covers itself).
 */
export async function unlockSecureAccess(user: TestUser, pin = '2468'): Promise<void> {
  await prisma.user.update({
    where: { id: user.id },
    data: { securePinHash: await bcrypt.hash(pin, 4), securePinSetAt: new Date() },
  });
  const instance = await getApp();
  const response = await instance.inject({
    method: 'POST',
    url: '/api/v1/security/unlock/pin',
    headers: authHeaders(user),
    payload: { pin },
  });
  if (response.statusCode !== 200) {
    throw new Error(`Could not unlock secure access: ${response.statusCode} ${response.body}`);
  }
}
