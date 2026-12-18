// GKM API — All endpoints verified against swagger.json v2.1.0
// Prod: https://gkm.gobt.in/api

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://gkm.gobt.in/api';

export const getToken = () =>
  typeof window !== 'undefined' ? localStorage.getItem('gkm_token') : null;

/**
 * Download the official tax-invoice PDF from the backend.
 *
 * The backend is the SINGLE source of truth for invoices — admin, website and
 * the mobile app all download this same document, so they can never drift.
 * (Previously the website built its own print-HTML; that has been removed.)
 */
export async function downloadInvoice(
  kind: 'bookings' | 'subscriptions' | 'shop/orders',
  id: number | string,
  fallbackName = 'invoice.pdf',
): Promise<void> {
  return downloadInvoiceAt(`/${kind}/${id}/invoice`, fallbackName);
}

/** Same download as above for an API-supplied path, e.g. a renewal's invoice_path ("/renewals/12/invoice"). */
export async function downloadInvoiceAt(path: string, fallbackName = 'invoice.pdf'): Promise<void> {
  const headers: Record<string, string> = {};
  const t = getToken();
  if (t) headers['Authorization'] = `Bearer ${t}`;
  const res = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, { headers });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j?.message || `Could not download invoice (${res.status})`);
  }
  const cd = res.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename="?([^"]+)"?/i);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = m ? m[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export class ApiError extends Error {
  constructor(public message: string, public status: number, public data?: any) {
    super(message);
  }
}

async function req<T = any>(path: string, opts: RequestInit & { auth?: boolean; timeout?: number; envelope?: boolean } = {}): Promise<T> {
  // envelope: return the whole { success, message, data } body instead of just data.
  const { auth = true, timeout = 30000, envelope = false, ...rest } = opts; // 30 second default timeout
  const headers: Record<string, string> = { ...(rest.headers as any) };
  if (auth) { const t = getToken(); if (t) headers['Authorization'] = `Bearer ${t}`; }
  if (!(rest.body instanceof FormData)) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...rest, headers, signal: controller.signal });
    clearTimeout(timeoutId);
    const json = await res.json().catch(() => ({}));
    if (res.status === 401 && auth && getToken()) {
      // The stored login token was rejected (expired / server secret rotated).
      // Drop it so the UI flips to the logged-out state and asks for a fresh
      // login, instead of retrying a dead token forever ("Invalid or expired token").
      try {
        localStorage.removeItem('gkm_token');
        localStorage.removeItem('gkm_user');
        window.dispatchEvent(new Event('gkm:session-expired'));
      } catch { /* SSR / storage unavailable */ }
      throw new ApiError('Your session has expired. Please log in again.', 401, json);
    }
    if (!res.ok) throw new ApiError(json?.message || `Error ${res.status}`, res.status, json);
    return (envelope ? json : (json?.data ?? json)) as T;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new ApiError('Request timed out. Please try again.', 408);
    }
    throw error;
  }
}

export const qs = (p?: Record<string, any>) => {
  if (!p) return '';
  const s = Object.entries(p).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return s ? `?${s}` : '';
};

// ─── AUTH ─────────────────────────────────────────────────────────────────────
export const sendOtp = (phone: string) =>
  req('/auth/send-otp', { method: 'POST', auth: false, body: JSON.stringify({ phone }) });

export const verifyOtp = (phone: string, otp: string, name?: string, lat?: number, lng?: number) =>
  req('/auth/verify-otp', { method: 'POST', auth: false, body: JSON.stringify({ phone, otp, ...(name ? { name } : {}), ...(lat != null && lng != null ? { lat, lng } : {}) }) });

export const adminLogin = (phone: string, password: string) =>
  req('/auth/admin-login', { method: 'POST', auth: false, body: JSON.stringify({ phone, password }) });

// Gardener login is OTP-based, NOT password-based
export const gardenerOtpLogin = (phone: string, otp: string) =>
  req('/auth/gardener-login', { method: 'POST', auth: false, body: JSON.stringify({ phone, otp }) });

export const gardenerRegister = (form: FormData) =>
  req('/auth/gardener-register', { method: 'POST', auth: false, body: form });

export const getProfile = () => req('/auth/profile');

// Profile update is multipart/form-data
export const updateProfile = (form: FormData) =>
  req('/auth/profile', { method: 'PUT', body: form });

// ─── ZONES ────────────────────────────────────────────────────────────────────
export const getZones = () => req('/zones', { auth: false });
// Serviceable geofences (incl. polygon_coords) — used for the "choose your area" picker.
export const getGeofences = () => req('/geofences', { auth: false });

// Serviceability check: GET not POST, under /payments/ path
export const checkServiceability = (lat: number, lng: number) =>
  req(`/payments/check-serviceability?latitude=${lat}&longitude=${lng}`, { auth: false });

// ─── PLANS & ADDONS ───────────────────────────────────────────────────────────
export const getPlans = () => req('/plans', { auth: false });
export const getAddons = () => req('/addons', { auth: false });

// ─── ONE-TIME PRICING (server is the only pricing authority) ─────────────────
// The website never computes a one-time price. It shows the zone's slab table
// from GET /pricing/one-time and the lines / GST / total from the quote
// endpoint, and sends that total back as expected_total when booking.
export type PriceSlab = { min: number; max: number; price: number };
export type StandaloneService = {
  service_type: string; name: string; addon_id: number;
  price: number; addon_price: number; description: string | null; terms: string | null;
};
export type OneTimePricing = {
  zone: { id: number; name: string; city?: string; source?: string | null };
  pricing_model: 'slab';
  slabs: PriceSlab[];
  min_plants: number;
  default_plants: number;
  max_plants: number;          // above this → custom quote
  vermicompost: { kg: number; price: number }[];
  vermicompost_gst_rate: number;
  surcharges: { id: number; name: string; reason?: string | null; type: string; value: number; starts_on?: string | null; ends_on?: string | null }[];
  coupon_pre_tax: boolean;
  standalone_services: StandaloneService[];
};
export type QuoteLine = {
  kind: 'service' | 'vermicompost' | 'addon' | 'surcharge' | 'product' | string;
  ref: any; description: string; hsn?: string; unit?: string;
  qty: number; unit_price: number; gross: number;
  discount: number; taxable: number; gst_rate: number; gst: number; total: number;
};
export type OneTimeQuote = {
  custom_quote: false;
  plants: number;
  service_type: string | null;
  pricing_mode: 'plant_slab' | 'catalogue';
  service: { amount: number; plants: number; slab: PriceSlab | null; description: string };
  vermicompost: { kg: number; amount: number; gst_rate: number } | null;
  addons: { addon_id: number; name: string; unit_price: number; quantity: number; line_total: number; gst_rate: number }[];
  products: { product_id: number; name: string; unit_price: number; quantity: number; line_total: number; gst_rate: number }[];
  surcharges: { key: string; name: string; reason?: string | null; amount: number; basis?: string }[];
  subtotal: number;
  coupon_base: number;
  discount_amount: number;
  coupon_code: string | null;
  coupon_error?: string;
  taxable_total: number;
  gst_breakup: { rate: number; taxable: number; amount: number }[];
  gst_amount: number;
  total: number;
  lines: QuoteLine[];
  zone: { id: number; name: string; city?: string; source?: string | null };
};
export type CustomQuoteAnswer = { custom_quote: true; max_plants: number; plants: number; message?: string };

// Where the visit is: the server resolves the zone from the pincode first,
// then the map pin, then the zone the client picked.
export type ZoneHint = {
  geofence_id?: number | null; pincode?: string; locality?: string; lat?: number; lng?: number;
};

export const getOneTimePricing = (where: ZoneHint): Promise<OneTimePricing> =>
  req(`/pricing/one-time${qs(where)}`, { auth: false });

export type QuoteRequest = ZoneHint & {
  plant_count: number;
  vermicompost_kg?: number | null;
  scheduled_date?: string;
  addons?: { addon_id: number; quantity: number }[];
  products?: { product_id: number; quantity: number }[];
  service_type?: string;
  coupon_code?: string;
};
export const quoteOneTime = (b: QuoteRequest): Promise<OneTimeQuote | CustomQuoteAnswer> =>
  req('/pricing/one-time/quote', { method: 'POST', auth: false, body: JSON.stringify(b) });

// More than max_plants: recorded as a sales lead. Logged-in customers may omit name/phone.
export const requestCustomQuote = (b: {
  plant_count: number; name?: string; phone?: string; address?: string; pincode?: string;
  geofence_id?: number | null; notes?: string; city?: string;
}) => req('/pricing/one-time/custom-quote', { method: 'POST', body: JSON.stringify({ ...b, source: 'website' }), envelope: true });

export type PincodeCheck = {
  pincode: string; serviceable: boolean; mapped: boolean; ambiguous: boolean;
  zone: { id: number; name: string; city?: string } | null;
  candidates: { id: number; name: string; city?: string; localities: string[] }[];
  message: string | null;
};
export const checkPincode = (pincode: string, locality?: string): Promise<PincodeCheck> =>
  req(`/serviceability/pincode/${encodeURIComponent(pincode)}${qs({ locality })}`, { auth: false });

export const getFaqs = () => req('/faqs', { auth: false });

export const getPreviousGardeners = () => req('/bookings/previous-gardeners');
export const checkGardenerAvailability = (date: string, opts: { gardenerId?: number; zoneId?: number; lat?: number; lng?: number } = {}) =>
  req(`/bookings/check-availability${qs({ date, gardener_id: opts.gardenerId, geofence_id: opts.zoneId, lat: opts.lat, lng: opts.lng })}`, { auth: false });

// 409 SLOT_UNAVAILABLE from POST /bookings, /payments/razorpay/order and
// /payments/reschedule carries these.
export type SlotAlternatives = { times: string[]; dates: string[] };

// ─── BOOKINGS (customer) ──────────────────────────────────────────────────────
// Errors (ApiError.data.code): CUSTOM_QUOTE, ZONE_NOT_SERVICEABLE, ZONE_AMBIGUOUS,
// ADDON_UNAVAILABLE, SERVICE_UNAVAILABLE, OUT_OF_STOCK, PRODUCT_UNAVAILABLE,
// PRODUCT_NOT_IN_ZONE, COUPON_INVALID, PRICE_CHANGED (data = fresh quote),
// SLOT_UNAVAILABLE (data.alternatives).
export const createBooking = (b: {
  geofence_id: number; scheduled_date: string; scheduled_time?: string;
  service_address: string; service_latitude: number; service_longitude: number;
  flat_no?: string; building?: string; area?: string; landmark?: string;
  city?: string; state?: string; pincode?: string; locality?: string;
  plant_count?: number; preferred_gardener_id?: number | null; customer_notes?: string;
  addons?: { addon_id: number; quantity: number }[];
  products?: { product_id: number; quantity: number }[];
  service_type?: string;
  coupon_code?: string;
  vermicompost_kg?: number;   // optional one-time add-on pack size
  expected_total?: number;    // total shown to the customer; server answers 409 PRICE_CHANGED if it differs
}) => req('/bookings', { method: 'POST', body: JSON.stringify(b) });

export const getMyBookings = (p?: { status?: string; page?: number; limit?: number }) =>
  req(`/bookings/my${qs(p)}`);

export const getBooking = (id: number) => req(`/bookings/${id}`);

// Cancel = POST /bookings/cancel with body, NOT DELETE
export const cancelBooking = (booking_id: number, reason?: string) =>
  req('/bookings/cancel', { method: 'POST', body: JSON.stringify({ booking_id, ...(reason ? { reason } : {}) }) });

// Rate = POST /bookings/rate with body. Optional reason tags (visit report spec §12).
export const RATING_TAGS: { key: string; label: string }[] = [
  { key: 'quality', label: 'Quality of work' },
  { key: 'punctuality', label: 'Punctuality' },
  { key: 'behaviour', label: 'Behaviour' },
  { key: 'cleanliness', label: 'Cleanliness' },
  { key: 'work_not_completed', label: 'Work not completed' },
  { key: 'other', label: 'Other' },
];
export const rateBooking = (booking_id: number, rating: number, review?: string, tags?: string[]) =>
  req('/bookings/rate', { method: 'POST', body: JSON.stringify({ booking_id, rating, ...(review ? { review } : {}), ...(tags?.length ? { tags } : {}) }) });

export const trackBooking = (booking_id: number) =>
  req(`/bookings/track/${booking_id}`);

// Reschedule = POST /payments/reschedule. Only pending/assigned visits, not to a
// past date. Success data says whether the assigned gardener kept the job;
// 409 SLOT_UNAVAILABLE carries data.alternatives.
export type RescheduleResult = {
  scheduled_date: string; scheduled_time: string;
  gardener_kept: boolean; released_gardener_id: number | null; redispatched: boolean;
};
export const rescheduleBooking = (booking_id: number, new_date: string, new_time?: string): Promise<RescheduleResult> =>
  req('/payments/reschedule', { method: 'POST', body: JSON.stringify({ booking_id, new_date, ...(new_time ? { new_time } : {}) }) });

// ─── PRICE REVISION (admin changed a surcharge on an unpaid booking) ─────────
export type PriceRevision = {
  status: 'pending' | 'accepted' | 'declined' | 'none' | string;
  before_total?: number;
  after_total?: number;
  surcharges_before?: { name: string; amount: number; reason?: string | null }[];
  surcharges_after?: { name: string; amount: number; reason?: string | null }[];
  lines?: QuoteLine[] | null;
  proposed_at?: string;
};
export const getPriceRevision = (bookingId: number): Promise<PriceRevision> =>
  req(`/bookings/${bookingId}/price-revision`);
// 409 PRICE_CHANGED (data.after_total) if the revision moved since it was shown.
export const acceptPriceRevision = (bookingId: number, expected_total: number) =>
  req(`/bookings/${bookingId}/price-revision/accept`, { method: 'POST', body: JSON.stringify({ expected_total }), envelope: true });
export const declinePriceRevision = (bookingId: number) =>
  req(`/bookings/${bookingId}/price-revision/decline`, { method: 'POST', envelope: true });

// ─── VISIT REPORT, CONFIRMATION, HISTORY ─────────────────────────────────────
export const getVisitReport = (bookingId: number) => req(`/visits/${bookingId}/report`);
export const confirmVisit = (bookingId: number, action: 'confirm' | 'dispute', note?: string) =>
  req(`/visits/${bookingId}/confirmation`, { method: 'POST', body: JSON.stringify({ action, ...(note ? { note } : {}) }), envelope: true });
export const getVisitHistory = () => req('/visits/history');

// ─── CUSTOMER REQUESTS (flowers, pots, repotting … raised on or off a visit) ─
export const REQUEST_CATEGORIES: { key: string; label: string }[] = [
  { key: 'flowers', label: 'Flowers' },
  { key: 'pots_planters', label: 'Pots & planters' },
  { key: 'plant_stands', label: 'Plant stands' },
  { key: 'new_plants', label: 'New plants' },
  { key: 'soil_compost', label: 'Soil & compost' },
  { key: 'repotting', label: 'Repotting' },
  { key: 'pest_control', label: 'Pest control treatment' },
  { key: 'garden_lawn_work', label: 'Garden / lawn work' },
  { key: 'balcony_terrace_setup', label: 'Balcony / terrace setup' },
  { key: 'other', label: 'Other' },
];
export const getCustomerRequests = () => req('/customer-requests');
export const createCustomerRequest = (b: { category: string; details?: string; booking_id?: number }) =>
  req('/customer-requests', { method: 'POST', body: JSON.stringify(b), envelope: true });
export const respondToRequestQuote = (id: number, action: 'approve' | 'reject') =>
  req(`/customer-requests/${id}/respond`, { method: 'POST', body: JSON.stringify({ action }), envelope: true });

// ─── ONLINE TIPS (Razorpay checkout; paid to the gardener on the monthly statement)
export type TipConfig = { suggested: number[]; min: number; max: number; pending_expiry_minutes?: number };
export const getTipConfig = (): Promise<TipConfig> => req('/tips/config', { auth: false });
// 409 TIP_ALREADY_PAID | TIP_UNDER_REVIEW | TIP_ATTEMPT_CLOSED | IDEMPOTENCY_KEY_REUSED
export const createTip = (b: { booking_id: number; amount: number; idempotency_key?: string }) =>
  req('/tips', { method: 'POST', body: JSON.stringify(b) });
// 409 TIP_UNDER_REVIEW | TIP_NOT_CREDITED, 400 TIP_PAYMENT_FAILED
export const verifyTip = (b: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
  req('/tips/verify', { method: 'POST', body: JSON.stringify(b) });
export const cancelTip = (razorpay_order_id: string) =>
  req('/tips/cancel', { method: 'POST', body: JSON.stringify({ razorpay_order_id }) });
export const failTip = (b: { razorpay_order_id: string; razorpay_payment_id?: string; error?: any }) =>
  req('/tips/fail', { method: 'POST', body: JSON.stringify(b) });
export const getTip = (tipId: number) => req(`/tips/${tipId}`);

// Time-extension addon (on-demand only). Reads zone-configured block size + price.
export const getTimeAddons = (booking_id: number) =>
  req(`/bookings/${booking_id}/time-addons`);

export const requestTimeAddon = (booking_id: number, blocks: number = 1) =>
  req(`/bookings/${booking_id}/time-addon`, {
    method: 'POST',
    body: JSON.stringify({ blocks }),
  });

// ─── SUBSCRIPTIONS ────────────────────────────────────────────────────────────
export const createSubscription = (b: {
  plan_id: number;
  geofence_id: number;
  service_address: string;
  service_latitude: number;
  service_longitude: number;
  plant_count?: number;
  preferred_gardener_id?: number;
  auto_renew?: boolean;
  addons?: { addon_id: number; quantity: number }[];
  addon_ids?: { addon_id: number; quantity: number }[];
  total_amount?: number;
  payment_method?: string;
  coupon_code?: string;
}) => req('/subscriptions', { method: 'POST', body: JSON.stringify(b) });

export const getMySubscriptions = () => req('/subscriptions/my');

export const cancelSubscription = (id: number) =>
  req(`/subscriptions/${id}/cancel`, { method: 'PUT' }); // PUT not POST

export const pauseSubscription = (id: number) =>
  req(`/subscriptions/${id}/pause`, { method: 'PATCH' }); // PATCH not POST

export const resumeSubscription = (id: number) =>
  req(`/subscriptions/${id}/resume`, { method: 'PATCH' }); // PATCH not POST

export const selectSubscriptionDates = (id: number, dates: string[]) =>
  req(`/subscriptions/${id}/select-dates`, { method: 'POST', body: JSON.stringify({ dates }) });

// ─── MONTHLY PLANS (plants × visits matrix — 3-step flow) ────────────────────
// The server is the single pricing authority: the website only displays what
// /options and /quote return and never computes monthly prices locally.
export type MonthlyTier = {
  plants: number;
  compost_kg: number;
  prices: Record<string, number>; // visits/month -> monthly price (pre-GST)
  visit_options: number[];        // the only frequencies offered for this quantity
};
export type MonthlyOptions = {
  matrix_version: number;
  weekend_surcharge: number; // ₹ per weekend (Sat/Sun) visit
  gst_rate: number;          // e.g. 0.18
  tiers: MonthlyTier[];
};
export type MonthlyQuote = {
  matrix_version: number;
  plants: number;
  compost_kg: number;
  visits: number;
  weekdays: string[];
  start_date: string;
  visit_dates: string[];
  weekend_visits: number;
  weekend_surcharge_per_visit: number;
  weekend_surcharge: number;
  base_price: number;
  discount: number;
  coupon: { id: number; code: string } | null;
  gst_rate: number;
  gst: number;
  total: number;
  period_end?: string;
  // Present when the quote was given a location. checked=false → no location sent.
  availability?: MonthlyAvailability;
};

// Gardener availability for every planned date (only when a location is sent).
export type MonthlyAvailabilityDate = {
  date: string;              // 'YYYY-MM-DD' (after any date_overrides)
  available: boolean;
  reason: string | null;     // why it's unavailable
  alternatives?: string[];   // up to 3 open days within ±3 days (unavailable dates only)
};
export type MonthlyAvailability = {
  checked: boolean;
  all_available?: boolean;
  dates?: MonthlyAvailabilityDate[];
  other_weekdays?: string[]; // single-weekday plans: weekdays where every date is open
};

// { "<planned date>": "<replacement date>" } — swaps individual generated dates.
export type DateOverrides = Record<string, string>;

type MonthlyLocation = {
  geofence_id?: number | null;
  service_latitude?: number;
  service_longitude?: number;
};

export const getMonthlyOptions = (): Promise<MonthlyOptions> =>
  req('/monthly-plans/options', { auth: false });

export const quoteMonthlyPlan = (b: {
  plants: number;
  visits: number;
  weekdays: string[];   // lowercase 3-letter names; one for 2/3/4 visits, two distinct for 8
  start_date?: string;  // 'YYYY-MM-DD'
  coupon_code?: string;
  date_overrides?: DateOverrides;
} & MonthlyLocation): Promise<MonthlyQuote> =>
  req('/monthly-plans/quote', { method: 'POST', auth: false, body: JSON.stringify(b) });

// 409 { code: 'DATES_UNAVAILABLE', data: { availability, quote } } when a planned
// date lost its gardener capacity between quote and checkout.
export const subscribeMonthlyPlan = (b: {
  plants: number;
  visits: number;
  weekdays: string[];
  start_date?: string;
  coupon_code?: string;
  date_overrides?: DateOverrides;
  geofence_id: number | null;
  service_address: string;
  service_latitude: number;
  service_longitude: number;
  flat_no?: string; building?: string; area?: string; landmark?: string;
  city?: string; state?: string; pincode?: string;
  payment_method: 'razorpay' | 'wallet';
  auto_renew?: boolean;
}): Promise<{ subscription: any; quote: MonthlyQuote }> =>
  req('/monthly-plans/subscribe', { method: 'POST', body: JSON.stringify(b) });

// ─── MONTHLY PLAN RENEWAL (wallet first, autopay as backup) ──────────────────
export type AutopayView = {
  id: number;
  method: 'upi' | 'card' | string;
  status: string;
  details: { vpa?: string; last4?: string; network?: string } | null;
  max_amount: number;
  created_at?: string;
};
export type RenewalStatus = {
  auto_renew: boolean;
  renews_on: string;   // first day of the next period
  charge_on: string;   // day the renewal is charged
  amount: number;
  renewal: {
    id: number;
    status: 'scheduled' | 'charging' | 'failed';
    period_start: string;
    period_end: string;
    visit_dates: string[] | null;
    amount: number;
    method: string | null;
    last_error: string | null;
    attempts: number;
  } | null;
  wallet_balance: number;
  shortfall: number;
  autopay: AutopayView | null;
  history?: RenewalHistoryItem[]; // paid renewals, newest first (older backends omit it)
};
export type RenewalHistoryItem = {
  id: number;
  period_start: string;
  period_end: string;
  amount: number;
  method: 'wallet' | 'autopay' | string;
  paid_at: string | null;
  invoice_number: string | null;
  invoice_path: string | null; // "/renewals/<id>/invoice"
};

// Only for matrix plans (plan_snapshot set); others answer 400.
export const getSubscriptionRenewal = (id: number): Promise<RenewalStatus> =>
  req(`/subscriptions/${id}/renewal`);
export const setSubscriptionAutoRenew = (id: number, auto_renew: boolean): Promise<{ success: boolean; message: string; data: { auto_renew: boolean } }> =>
  req(`/subscriptions/${id}/auto-renew`, { method: 'PATCH', body: JSON.stringify({ auto_renew }), envelope: true });
export const renewSubscriptionNow = (id: number): Promise<{ success: boolean; message: string; data: { status: string; method?: string } }> =>
  req(`/subscriptions/${id}/renew-now`, { method: 'POST', envelope: true });

// ─── AUTOPAY (Razorpay recurring token: UPI Autopay / card) ──────────────────
export type AutopayInfo = { autopay: AutopayView | null; methods: string[]; available: boolean; max_amount: number };
export type AutopaySetup = {
  key_id: string; order_id: string; customer_id: string; amount: number; currency: string;
  recurring: '1'; method: 'upi' | 'card'; name: string; description: string;
  prefill: { name?: string; email?: string; contact?: string };
};
export const getAutopay = (): Promise<AutopayInfo> => req('/customer/autopay');
export const setupAutopay = (method: 'upi' | 'card'): Promise<AutopaySetup> =>
  req('/customer/autopay/setup', { method: 'POST', body: JSON.stringify({ method }) });
export const verifyAutopay = (b: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<{ success: boolean; message: string; data: AutopayView }> =>
  req('/customer/autopay/verify', { method: 'POST', body: JSON.stringify(b), envelope: true });
export const cancelAutopay = (): Promise<{ success: boolean; message: string }> =>
  req('/customer/autopay', { method: 'DELETE', envelope: true });

// ─── ADDRESSES ─────────────────────────────────────────────────────────────────
export const getMyAddresses = () => req('/addresses');
export const addAddress = (b: any) => req('/addresses', { method: 'POST', body: JSON.stringify(b) });
export const deleteAddress = (id: number) => req(`/addresses/${id}`, { method: 'DELETE' });
export const setDefaultAddress = (id: number) => req(`/addresses/${id}/default`, { method: 'PATCH' });

// ─── PAYMENTS ─────────────────────────────────────────────────────────────────
export const getPayments = (page?: number, limit?: number) =>
  req(`/payments/my${qs({ page, limit })}`);

export const walletTopup = (amount: number, geofence_id?: number) =>
  req('/payments/wallet-topup', { method: 'POST', body: JSON.stringify({ amount, geofence_id }) });

// ─── WALLET (cashback + top-ups ledger) ───────────────────────────────────────
// Balance, expiring credits, transaction history + the live cashback offer.
export const getWallet = () => req('/wallet');
// Public cashback tiers (for banners on booking/shop pages).
export const getWalletOffers = () => req('/wallet/offers');

// ─── RAZORPAY ─────────────────────────────────────────────────────────────────
// Create a Razorpay order on the backend (returns key_id, order_id, amount, …).
export const createRazorpayOrder = (b: { type?: string; amount?: number; booking_id?: number; subscription_id?: number; order_id?: number; geofence_id?: number; fulfill?: { type: string; id: number }[]; use_wallet?: boolean }) =>
  req('/payments/razorpay/order', { method: 'POST', body: JSON.stringify(b) });
// Verify the signature Razorpay Checkout returns; the backend then fulfills.
export const verifyRazorpayPayment = (b: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
  req('/payments/razorpay/verify', { method: 'POST', body: JSON.stringify(b) });
// Cancel a dismissed/unpaid payment so its order/booking/subscription is voided
// (stock + coupon restored) instead of lingering in "pending".
export const cancelRazorpayPayment = (b: { razorpay_order_id: string }) =>
  req('/payments/razorpay/cancel', { method: 'POST', body: JSON.stringify(b) });

// ─── PLANTOPEDIA ──────────────────────────────────────────────────────────────
export const identifyPlant = (form: FormData) =>
  req('/plants/identify', { method: 'POST', body: form });

export const getPlantHistory = (type?: 'identify' | 'diagnose') => req(`/plants/history${type ? `?type=${type}` : ''}`);

// Leaf disease scanner — on-server ML model (see backend ml/README.md)
export type DiagnoseCrop = { key: string; name: string; local: string };
export type DiagnosisResult = {
  id?: number;
  image_url?: string;
  status: 'diagnosed' | 'symptom' | 'uncertain' | 'not_a_leaf';
  is_healthy?: boolean;
  crop?: DiagnoseCrop | null;
  disease?: string | null;
  group?: string;
  title?: string;
  type?: string;
  description?: string;
  symptoms?: string;
  note?: string | null;
  message?: string;
  treatment?: { organic: string[]; chemical: string[] };
  prevention?: string[];
  confidence: number;
  top?: { label: string; crop: string; disease: string; confidence: number }[];
};
export const getDiagnoseCrops = (): Promise<DiagnoseCrop[]> => req('/plants/crops', { auth: false });
export const diagnosePlant = (form: FormData): Promise<DiagnosisResult> =>
  req('/plants/diagnose', { method: 'POST', body: form, timeout: 60000 });

// ─── BLOGS ────────────────────────────────────────────────────────────────────
export const getBlogs = (p?: any) => req(`/blogs${qs(p)}`, { auth: false });
export const getBlog = (slug: string) => req(`/blogs/${slug}`, { auth: false });
export const getBlogCategories = () => req('/blogs/categories', { auth: false });

// ─── CITIES ───────────────────────────────────────────────────────────────────
export const getCities = () => req('/cities', { auth: false });
export const getCity = (slug: string) => req(`/cities/${slug}`, { auth: false });

// ─── SERVICE DETAILS & FAQS ───────────────────────────────────────────────────
// Standard "what's included / not included / how it's done / FAQs" content for
// every service. Served by the backend (single source of truth shared with the
// customer app). No slug -> all 15 services; with slug -> one service (404 if unknown).
export type ServiceDetail = {
  slug: string;
  name: string;
  overview: string;
  includes: string[];
  excludes: string[];
  steps: string[];
  faqs: { q: string; a: string }[];
};
export const getServiceDetails = (slug?: string) =>
  req(`/service-details${slug ? `?slug=${slug}` : ''}`, { auth: false });

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────
export const getNotifications = () => req('/notifications');
export const markRead = (id: number) => req(`/notifications/${id}/read`, { method: 'PUT' });
export const markAllRead = () => req('/notifications/read-all', { method: 'PUT' });

// ─── COMPLAINTS ───────────────────────────────────────────────────────────────
// type is required (not optional), no "subject" field in swagger
export const createComplaint = (b: {
  type: 'service_quality' | 'late_arrival' | 'no_show' | 'rude_behavior' | 'billing' | 'damage' | 'other';
  description: string;
  subject?: string;
  department_id?: number;
  booking_id?: number;
  geofence_id?: number;
  priority?: 'low' | 'medium' | 'high';
  attachments?: File[];
}) => {
  const fd = new FormData();
  Object.entries(b).forEach(([k, v]) => {
    if (k === 'attachments') return;
    if (v != null) fd.append(k, String(v));
  });
  (b.attachments || []).forEach(f => fd.append('attachments', f));
  return req('/complaints', { method: 'POST', body: fd });
};

export const getMyComplaints = () => req('/complaints/my');
export const getComplaintDetail = (id: number) => req(`/complaints/${id}`);
export const addComplaintComment = (id: number, comment: string, attachments: File[] = []) => {
  const fd = new FormData();
  if (comment) fd.append('comment', comment);
  attachments.forEach(f => fd.append('attachments', f));
  return req(`/complaints/${id}/comments`, { method: 'POST', body: fd });
};
export const getComplaintDepartments = () => req('/complaints/departments');

// ─── GARDENER ─────────────────────────────────────────────────────────────────
export const getGardenerProfile = () => req('/gardener/profile');
export const updateGardenerProfile = (b: any) =>
  req('/gardener/profile', { method: 'PUT', body: JSON.stringify(b) });

// PATCH not PUT
export const setAvailability = (is_available: boolean) =>
  req('/gardener/availability', { method: 'PATCH', body: JSON.stringify({ is_available }) });

export const getGardenerJobs = (p?: any) =>
  req(`/bookings/gardener/jobs${qs(p)}`);

export const getGardenerEarnings = (period?: 'daily' | 'weekly' | 'monthly') =>
  req(`/bookings/gardener/earnings${qs({ period })}`);

// Gardener verifies customer OTP to start visit
export const verifyVisitOtp = (booking_id: number, otp: string) =>
  req('/bookings/verify-otp', { method: 'POST', body: JSON.stringify({ booking_id, otp }) });

// Status update is multipart/form-data PUT to /bookings/status
export const updateBookingStatus = (form: FormData) =>
  req('/bookings/status', { method: 'PUT', body: form });

// POST /bookings/location
export const updateLocation = (latitude: number, longitude: number, booking_id?: number) =>
  req('/bookings/location', {
    method: 'POST',
    body: JSON.stringify({ latitude, longitude, ...(booking_id ? { booking_id } : {}) }),
  });

export const getGardenerRewards = (p?: any) =>
  req(`/gardener/rewards${qs(p)}`);

// ─── ADMIN ────────────────────────────────────────────────────────────────────
export const AdminAPI = {
  dashboard: () => req('/admin/dashboard'),
  analytics: (p?: any) => req(`/admin/analytics${qs(p)}`),
  utilization: (p?: any) => req(`/admin/utilization${qs(p)}`),

  gardeners: (p?: any) => req(`/admin/gardeners${qs(p)}`),
  gardenerDetail: (id: number) => req(`/admin/gardeners/${id}`),
  approveGardener: (id: number, approved: boolean) =>
    req(approved ? '/admin/gardeners/approve' : '/admin/gardeners/reject', { method: 'POST', body: JSON.stringify({ user_id: id }) }),

  customers: (p?: any) => req(`/admin/customers${qs(p)}`),
  customerDetail: (id: number) => req(`/admin/customers/${id}`),

  bookings: (p?: any) => req(`/admin/bookings${qs(p)}`),
  bookingDetail: (id: number) => req(`/admin/bookings/${id}`),
  reassignBooking: (id: number, gardener_id: number, reason?: string) =>
    req(`/admin/bookings/${id}/reassign`, {
      method: 'PATCH',
      body: JSON.stringify({ gardener_id, ...(reason ? { reason } : {}) }),
    }),

  subscriptions: (p?: any) => req(`/admin/subscriptions${qs(p)}`),

  zones: () => req('/admin/zones'),
  createZone: (b: any) => req('/admin/zones', { method: 'POST', body: JSON.stringify(b) }),
  updateZone: (id: number, b: any) => req(`/admin/zones/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deleteZone: (id: number) => req(`/admin/zones/${id}`, { method: 'DELETE' }),

  plans: () => req('/admin/plans'),
  createPlan: (b: any) => req('/admin/plans', { method: 'POST', body: JSON.stringify(b) }),
  updatePlan: (id: number, b: any) => req(`/admin/plans/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deletePlan: (id: number) => req(`/admin/plans/${id}`, { method: 'DELETE' }),

  addons: () => req('/admin/addons'),
  createAddon: (b: any) => req('/admin/addons', { method: 'POST', body: JSON.stringify(b) }),
  updateAddon: (id: number, b: any) => req(`/admin/addons/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deleteAddon: (id: number) => req(`/admin/addons/${id}`, { method: 'DELETE' }),

  supervisors: () => req('/admin/supervisors'),
  createSupervisor: (b: any) => req('/admin/supervisors', { method: 'POST', body: JSON.stringify(b) }),
  updateSupervisor: (id: number, b: any) => req(`/admin/supervisors/${id}`, { method: 'PUT', body: JSON.stringify(b) }),

  rewards: (p?: any) => req(`/admin/rewards${qs(p)}`),
  createReward: (b: any) => req('/admin/rewards', { method: 'POST', body: JSON.stringify(b) }),

  slaConfig: () => req('/admin/sla/config'),
  updateSlaConfig: (b: any) => req('/admin/sla/config', { method: 'PUT', body: JSON.stringify(b) }),
  slaBreaches: (p?: any) => req(`/admin/sla/breaches${qs(p)}`),
  resolveBreach: (id: number) => req(`/admin/sla/breaches/${id}/resolve`, { method: 'PUT' }),

  blogs: (p?: any) => req(`/admin/blogs${qs(p)}`),
  createBlog: (form: FormData) => req('/admin/blogs', { method: 'POST', body: form }),
  updateBlog: (id: number, form: FormData) => req(`/admin/blogs/${id}`, { method: 'PUT', body: form }),
  deleteBlog: (id: number) => req(`/admin/blogs/${id}`, { method: 'DELETE' }),

  categories: () => req('/admin/shop/categories'),
  createCategory: (form: FormData) => req('/admin/shop/categories', { method: 'POST', body: form }),
  updateCategory: (id: number, form: FormData) => req(`/admin/shop/categories/${id}`, { method: 'PUT', body: form }),
  deleteCategory: (id: number) => req(`/admin/shop/categories/${id}`, { method: 'DELETE' }),

  products: () => req('/admin/shop/products'),
  createProduct: (form: FormData) => req('/admin/shop/products', { method: 'POST', body: form }),
  updateProduct: (id: number, form: FormData) => req(`/admin/shop/products/${id}`, { method: 'PUT', body: form }),
  deleteProduct: (id: number) => req(`/admin/shop/products/${id}`, { method: 'DELETE' }),

  taglines: () => req('/admin/taglines'),
  createTagline: (form: FormData) => req('/admin/taglines', { method: 'POST', body: form }),
  updateTagline: (id: number, form: FormData) => req(`/admin/taglines/${id}`, { method: 'PUT', body: form }),
  deleteTagline: (id: number) => req(`/admin/taglines/${id}`, { method: 'DELETE' }),

  // Complaints admin: GET /complaints (not /admin/complaints)
  complaints: (p?: any) => req(`/complaints${qs(p)}`),
  updateComplaint: (id: number, b: any) => req(`/complaints/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  complaintStats: () => req('/complaints/stats'),

  supervisorDashboard: () => req('/supervisor/dashboard'),
  supervisorGardeners: () => req('/supervisor/gardeners'),
  gardenerPerformance: (id: number, period?: string) =>
    req(`/supervisor/gardeners/${id}/performance${qs({ period })}`),

  priceHikeSchedules: () => req('/admin/price-hike/schedules'),
  faqs: () => req('/admin/faqs'),
  createFaq: (b: any) => req('/admin/faqs', { method: 'POST', body: JSON.stringify(b) }),
  updateFaq: (id: number, b: any) => req(`/admin/faqs/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deleteFaq: (id: number) => req(`/admin/faqs/${id}`, { method: 'DELETE' }),
};

// ─── SHOP ─────────────────────────────────────────────────────────────────────
export const getShopCategories = () => req('/shop/categories');
export const getShopProduct = (idOrSlug: string | number) => req(`/shop/products/${idOrSlug}`);
export const getShopProducts = (p?: { category?: string; search?: string; limit?: number; page?: number }) => req(`/shop/products${qs(p)}`);
// Paginated variant — returns items + pagination meta (reads the full envelope,
// which req() would otherwise strip down to just `data`).
export type PagedProducts = { items: any[]; total: number; page: number; pages: number; limit: number };
export const getShopProductsPaged = async (p?: { category?: string; search?: string; sort?: string; page?: number; limit?: number }): Promise<PagedProducts> => {
  const headers: Record<string, string> = {};
  const t = getToken(); if (t) headers['Authorization'] = `Bearer ${t}`;
  const res = await fetch(`${API_BASE}/shop/products${qs(p)}`, { headers });
  const json = await res.json().catch(() => ({} as any));
  const items = Array.isArray(json?.data) ? json.data : [];
  return {
    items,
    total: Number(json?.total ?? items.length),
    page: Number(json?.page ?? 1),
    pages: Number(json?.pages ?? 1),
    limit: Number(json?.limit ?? (p?.limit ?? 24)),
  };
};
export const createOrder = (b: {
  items: { product_id: number; quantity: number }[];
  shipping_address: string;
  shipping_city?: string;
  shipping_pincode?: string;
  notes?: string;
  book_mali?: boolean;
  service_bookings?: any[];
  service_address_for_mali?: string;
  geofence_id?: number;
  service_latitude?: number;
  service_longitude?: number;
  apply_gst?: boolean;
  shipping_state?: string;
  billing_gstin?: string;
  billing_business_name?: string;
  coupon_code?: string;
  payment_method?: string;
}) => req('/shop/orders', { method: 'POST', body: JSON.stringify(b) });
export const getMyOrders = () => req('/shop/orders/my');

// What a coupon can be applied to. 'products' = shop cart, 'subscription' =
// monthly plan, 'booking' = one-time gardener visit.
export type CouponScope = 'products' | 'subscription' | 'booking';

// Validate a discount coupon against the (pre-GST) subtotal for a given scope.
// On success req() unwraps to { code, discount_amount, ... }; on a validation
// failure it returns the { success:false, message } envelope.
export const validateCoupon = (code: string, subtotal: number, scope: CouponScope = 'products') =>
  req('/coupons/validate', { method: 'POST', body: JSON.stringify({ code, subtotal, scope }) });

// Coupons the logged-in customer can currently apply (for the "available
// coupons" list at checkout). Optionally filtered to one scope. When a (pre-GST)
// subtotal is supplied the server marks each coupon `eligible`/`reason` and
// fills `discount_amount` with the exact saving, sorted eligible-first.
// Returns an array.
export const getAvailableCoupons = (scope?: CouponScope, subtotal?: number) =>
  req(`/coupons${qs({
    ...(scope ? { scope } : {}),
    ...(typeof subtotal === 'number' && Number.isFinite(subtotal) ? { subtotal } : {}),
  })}`);
export const getTaglines = () => req('/taglines', { auth: false });

// ─── BANNERS (homepage hero backgrounds, managed in the admin panel) ──────────
export const getBanners = () => req('/banners?platform=website', { auth: false });

// ─── REVIEWS (public) ─────────────────────────────────────────────────────────
export const getPublicReviews = (p?: any) => req(`/reviews${qs(p)}`, { auth: false });
export const submitReview = (bookingId: number, rating: number, comment?: string, geofence_id?: number) =>
  req(`/bookings/${bookingId}/review`, { method: 'POST', body: JSON.stringify({ rating, comment, geofence_id }) });

// ─── SOCIAL PROOF ─────────────────────────────────────────────────────────────
export const getSocialProof = (countVisit = false) => req(`/social-proof${countVisit ? '?count=1' : ''}`, { auth: false, cache: 'no-store' });

// ─── CONTACT FORM ─────────────────────────────────────────────────────────────
export const submitContact = (b: { name: string; email?: string; phone?: string; message: string; geofence_id?: number }) =>
  req('/contact', { method: 'POST', auth: false, body: JSON.stringify(b) });

// ─── SYSTEM SETTINGS ──────────────────────────────────────────────────────────
export const getSetting = (key: string) => req(`/settings/${key}`, { auth: false });

// ─── OPERATIONS STATUS (kill-switch) ──────────────────────────────────────────
// { paused: boolean, message: string } — while paused the backend 503s all new
// bookings, subscriptions and shop orders.
export const getOperationsStatus = () => req('/operations-status', { auth: false });
