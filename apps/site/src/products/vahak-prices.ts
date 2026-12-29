import {
  PLAN_CATALOGUE,
  PlanTier,
  TrackerProduct,
  VEHICLE_TOPUP,
  trackerProduct,
} from '@saarthi/shared';

/**
 * What Vahak costs, read from the lists the app itself charges by. Used only
 * while the page is being built: none of this reaches the visitor's browser.
 */

const rupees = (amount: number): string => `₹${amount.toLocaleString('en-IN')}`;

function monthly(tier: PlanTier): string {
  const plan = PLAN_CATALOGUE.find((candidate) => candidate.tier === tier);
  if (!plan || plan.priceMonthly === null) throw new Error(`The ${tier} plan has no price to show`);
  return rupees(plan.priceMonthly);
}

export const VAHAK_PRICES = {
  free: monthly(PlanTier.FREE),
  personal: monthly(PlanTier.PERSONAL),
  business: monthly(PlanTier.BUSINESS),
  seller: monthly(PlanTier.SUPPLIER),
  extraVehicle: rupees(VEHICLE_TOPUP.priceMonthly),
  obdPlug: rupees(trackerProduct(TrackerProduct.OBD_BLUETOOTH).price),
  tracker4g: rupees(trackerProduct(TrackerProduct.CONNECTED_4G).price),
} as const;
