// Single source of truth for how plans are displayed everywhere on the site.
// Keeps price / visits / plants / description rendering consistent across the
// home page, plans page, booking flow, dashboard, and subscriptions.

// The admin's `description` free-text often hard-codes a "N visits/month" / "up to
// N plants" that drifts from the structured fields. Strip those phrases so the
// description is just the blurb; the real counts come from visits_per_month /
// max_plants (the source of truth) and are shown separately via planCoverageText.
export const cleanPlanDescription = (desc?: string): string =>
  (desc || '')
    .replace(/[—-]?\s*\d+\s*visits?\s*\/?\s*month/gi, '')
    .replace(/\.?\s*(up to|upto)\s*\d+\s*plants?\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,—-])/g, '$1')
    .replace(/[—-]\s*$/, '')
    .trim();

// The single "Monthly Plant Care" card (fixed monthly/annual plans were retired
// 15 Dec 2026): a subscription with no fixed visit count, priced "from" the
// lowest matrix price and built in the 3-step planner at /book/monthly.
export const isBuildYourOwnPlan = (plan: any): boolean =>
  plan?.plan_type === 'subscription' && !Number(plan?.visits_per_month);

// Where a plan card's button goes.
export const planHref = (plan: any, oneTimeSlug: string): string =>
  plan?.plan_type === 'subscription' ? '/book/monthly' : `/book/${oneTimeSlug}`;

// Admin-set button label ('Select' is the column default, not a real label).
export const planButtonText = (plan: any): string =>
  plan?.button_text && plan.button_text !== 'Select'
    ? String(plan.button_text)
    : plan?.plan_type === 'subscription' ? 'Build my plan' : 'Book Now';

// "3 visits/month · up to 40 plants" built from the real structured fields.
// Empty for the build-your-own card: its features already list the ranges.
export const planCoverageText = (plan: any): string => {
  if (isBuildYourOwnPlan(plan)) return '';
  const parts: string[] = [];
  if (plan?.visits_per_month) parts.push(`${plan.visits_per_month} visit${plan.visits_per_month > 1 ? 's' : ''}/month`);
  if (plan?.max_plants) parts.push(`up to ${plan.max_plants} plants`);
  return parts.join(' · ');
};

// On-demand plans use the zone's base_price when a location is selected;
// subscriptions always use the plan price. Formatted as a clean whole-rupee,
// comma-separated string (no stray ".00") so it never overflows price displays.
export const getPlanPrice = (plan: any, zone?: any): string => {
  const raw = plan?.plan_type !== 'subscription' && zone?.base_price != null ? zone.base_price : plan?.price;
  const num = Math.round(Number(raw) || 0);
  return num.toLocaleString('en-IN');
};

// "From" before the build-your-own card's price (it is the lowest matrix price).
export const pricePrefix = (plan: any): string => (isBuildYourOwnPlan(plan) ? 'From ' : '');

// The build-your-own card shows its price_subtitle ("per month, onwards");
// otherwise '/mo' for subscriptions and '/visit' for on-demand.
export const priceSuffix = (plan: any): string =>
  isBuildYourOwnPlan(plan) && plan?.price_subtitle
    ? String(plan.price_subtitle)
    : plan?.plan_type === 'subscription' ? '/mo' : '/visit';
