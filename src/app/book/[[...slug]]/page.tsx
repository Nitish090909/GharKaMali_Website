'use client';
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { slugify } from '@/lib/slug';
import dynamic from 'next/dynamic';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';
import Navbar from '@/components/Navbar';
import StateSelect from '@/components/StateSelect';
import { useAuth } from '@/store/auth';
import { useCart } from '@/store/cart';
import {
  getPlans, getAddons, getOneTimePricing, quoteOneTime, requestCustomQuote, checkPincode,
  createBooking, checkGardenerAvailability, getAvailableCoupons, getServiceDetails, getShopProducts,
  ServiceDetail, OneTimeQuote, CustomQuoteAnswer, OneTimePricing, SlotAlternatives,
} from '@/lib/api';
import CouponList, { AvailableCoupon } from '@/components/CouponList';
import ServiceDetailContent from '@/components/ServiceDetailContent';
import { cleanPlanDescription } from '@/lib/planHelpers';
import { payWithRazorpay } from '@/lib/razorpay';
import WalletPayToggle from '@/components/WalletPayToggle';
import { v, firstError, sanitize } from '@/lib/validators';
import { SHOP_ENABLED } from '@/lib/features';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from '@/store/location';
import Spinner from '@/components/Spinner';
const AddressPicker = dynamic(() => import('@/components/AddressPicker'), { ssr: false });

// One-time booking (One-Time Booking FINAL + founder decisions D1–D4):
//   address → service → plants → add-ons & store items → slot → review & pay.
// Every amount on this page comes from the server: the zone's slab table from
// GET /pricing/one-time and the lines / GST / total from POST
// /pricing/one-time/quote. That total is sent back as expected_total; if the
// price moved meanwhile the server answers 409 PRICE_CHANGED with a fresh quote.
// Monthly care lives in the 3-step planner at /book/monthly.

const TIMES = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00'];
const STEP = { ADDRESS: 0, SERVICE: 1, PLANTS: 2, ADDONS: 3, SCHEDULE: 4, REVIEW: 5 } as const;

const inr = (n: number | null | undefined) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const ymdLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtDate = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

function useDebounced<T>(value: T, ms = 350): T {
  const [v2, setV2] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV2(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v2;
}

const IcCheck = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12" /></svg>;
const IcX = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>;
const IcPin = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>;
const IcMapAlt = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>;
const IcChevronLeft = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>;
const IcChevronRight = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>;

function StepHeader({ num, title, active, done, onClick, locked }: { num: number; title: string; active: boolean; done: boolean; onClick: () => void; locked: boolean }) {
  return (
    <div onClick={!locked ? onClick : undefined}
      style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '24px 0', cursor: locked ? 'default' : 'pointer', borderBottom: active ? 'none' : '1px solid var(--border-gold)', opacity: locked ? 0.3 : 1, transition: 'all 0.4s var(--ease)' }}>
      <div style={{ width: 30, height: 30, borderRadius: '50%', background: done ? 'var(--forest)' : active ? 'var(--forest-mid)' : 'var(--bg-elevated)', color: done || active ? '#fff' : 'var(--forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: '0.8rem', boxShadow: active ? '0 0 20px rgba(3,65,26,0.25)' : 'none', transition: 'all 0.3s', flexShrink: 0 }}>
        {done ? <IcCheck /> : num}
      </div>
      <h3 style={{ fontSize: 'clamp(0.95rem, 3.5vw, 1.2rem)', fontWeight: 600, color: 'var(--forest)', margin: 0, letterSpacing: '-0.01em', overflowWrap: 'break-word', wordBreak: 'normal' }}>{title}</h3>
      {done && !active && <span style={{ marginLeft: 'auto', fontSize: '0.75rem', fontWeight: 500, color: 'var(--sage)', textTransform: 'uppercase' }}>Change</span>}
    </div>
  );
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const btn = (disabled: boolean): React.CSSProperties => ({ width: 30, height: 30, borderRadius: '50%', border: '1.5px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontWeight: 800, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.35 : 1 });
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={e => e.stopPropagation()}>
      <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} style={btn(value <= min)}>−</button>
      <span style={{ minWidth: 22, textAlign: 'center', fontWeight: 800, color: 'var(--forest)' }}>{value}</span>
      <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} style={btn(value >= max)}>+</button>
    </div>
  );
}

const rowStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 };
const labelStyle: React.CSSProperties = { color: 'var(--sage)', fontWeight: 700, fontSize: '0.9rem' };
const valueStyle: React.CSSProperties = { fontWeight: 800, color: 'var(--forest)', whiteSpace: 'nowrap' };
const noticeStyle = (tone: 'warn' | 'err' | 'ok'): React.CSSProperties => ({
  padding: '12px 14px', borderRadius: 12, fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.5,
  ...(tone === 'warn' ? { background: '#fff8e1', border: '1.5px solid #f5c842', color: '#7a5c00' }
    : tone === 'err' ? { background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', color: '#7f1d1d' }
    : { background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.3)', color: '#14532d' }),
});

type ProductPick = { product_id: number; quantity: number; name: string };

function BookFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const routeParams = useParams();
  const { isAuthenticated, isLoading, user } = useAuth();
  const planSlugParam = Array.isArray(routeParams?.slug) ? routeParams.slug[0] : undefined;
  const legacyPlanId = params.get('plan') ? parseInt(params.get('plan')!) : 0;
  // /book?service=plant-pest-control preselects a standalone catalogue service.
  const serviceParam = params.get('service') || '';

  const { zone: globalZone, lat: globalLat, lng: globalLng, setCoords, setZone: setGlobalZone } = useLocation();
  const [activeStep, setActiveStep] = useState<number>(STEP.ADDRESS);
  const [submitting, setSubmitting] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const [zone, setZone] = useState<any>(globalZone);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addressMode, setAddressMode] = useState<'current' | 'other'>('current');
  const [form, setForm] = useState({
    address: '', lat: 0, lng: 0,
    plan_id: legacyPlanId,
    service_type: '' as string,  // '' = one-time plant care (slab); else a catalogue service slug
    plant_count: 0,               // set to the zone default once pricing loads
    scheduled_date: '', scheduled_time: '09:00',
    vermicompost_kg: 0,
    addons: [] as { addon_id: number; quantity: number }[],
    products: [] as ProductPick[],
    notes: '',
  });
  const [addrFields, setAddrFields] = useState({ roomNo: '', building: '', area: '', city: '', state: 'Uttar Pradesh', pincode: '' });
  const [locality, setLocality] = useState('');   // picked when a pincode maps to several zones
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState<AvailableCoupon[]>([]);
  const [slotAlts, setSlotAlts] = useState<SlotAlternatives | null>(null);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadDone, setLeadDone] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [openTerms, setOpenTerms] = useState<number | null>(null);

  const { addService } = useCart();
  const { data: plansRaw } = useQuery({ queryKey: ['plans'], queryFn: getPlans });
  const { data: addonsRaw } = useQuery({ queryKey: ['addons'], queryFn: getAddons });
  const plans: any[] = (plansRaw as any[]) ?? [];
  const oneTimePlans = plans.filter(p => p.plan_type !== 'subscription');
  const addonsAll: any[] = (addonsRaw as any[]) ?? [];

  // Monthly plans (route slug or legacy ?plan=) → the monthly planner.
  useEffect(() => {
    if (plans.length === 0) return;
    const match = planSlugParam ? plans.find(p => (p.slug || slugify(p.name)) === planSlugParam) : plans.find(p => p.id === legacyPlanId);
    if (match?.plan_type === 'subscription') { router.replace('/book/monthly'); return; }
    if (match && form.plan_id !== match.id) setForm(f => ({ ...f, plan_id: match.id, service_type: '' }));
  }, [planSlugParam, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (globalZone && !zone) setZone(globalZone); }, [globalZone, zone]);
  useEffect(() => {
    if (globalLat && globalLng && form.lat === 0 && form.lng === 0) setForm(f => ({ ...f, lat: globalLat, lng: globalLng }));
  }, [globalLat, globalLng]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateAddr = (patch: Partial<typeof addrFields>) => {
    const next = { ...addrFields, ...patch };
    setAddrFields(next);
    const parts = [next.roomNo, next.building, next.area, next.city, next.state, next.pincode].filter(Boolean);
    setForm(f => ({ ...f, address: parts.join(', ') }));
    if (patch.pincode !== undefined) setLocality('');
  };

  // ── Pincode serviceability (pincode → zone map) ──────────────────────────
  const pin = /^[1-9][0-9]{5}$/.test(addrFields.pincode) ? addrFields.pincode : '';
  const { data: pinCheck, isFetching: pinChecking } = useQuery({
    queryKey: ['pincode', pin, locality],
    queryFn: () => checkPincode(pin, locality || undefined),
    enabled: !!pin,
    staleTime: 5 * 60_000,
    retry: false,
  });

  // ── Zone pricing (slab table, vermicompost packs, standalone services) ────
  const zoneHint = {
    geofence_id: zone?.id ?? null,
    pincode: pin || undefined,
    locality: locality || addrFields.area || undefined,
    lat: form.lat || undefined,
    lng: form.lng || undefined,
  };
  const { data: pricing, error: pricingErr, isFetching: pricingLoading } = useQuery<OneTimePricing>({
    queryKey: ['one-time-pricing', zoneHint.geofence_id, zoneHint.pincode, locality, zoneHint.lat, zoneHint.lng],
    queryFn: () => getOneTimePricing(zoneHint),
    enabled: activeStep >= STEP.SERVICE && (!!zone?.id || !!pin),
    staleTime: 60_000,
    retry: false,
  });
  const pricingZoneId = pricing?.zone?.id ?? null;
  const minPlants = pricing?.min_plants ?? 1;
  const maxAutoPlants = pricing?.max_plants ?? 0;
  const standalone = (pricing?.standalone_services ?? []).find(s => s.service_type === form.service_type) || null;
  const isCatalogue = !!standalone;
  const standaloneAddonIds = new Set((pricing?.standalone_services ?? []).map(s => s.addon_id));
  // The paid pest treatment add-on is hidden when the standalone treatment itself is booked.
  const addons = addonsAll.filter(a => !(isCatalogue && standaloneAddonIds.has(a.id)));

  // Default plant count once the zone table is known.
  useEffect(() => {
    if (pricing && form.plant_count === 0) setForm(f => ({ ...f, plant_count: pricing.default_plants || pricing.min_plants || 1 }));
  }, [pricing]); // eslint-disable-line react-hooks/exhaustive-deps
  // ?service= preselect once the zone's services are known.
  useEffect(() => {
    if (serviceParam && pricing?.standalone_services?.some(s => s.service_type === serviceParam) && !form.service_type) {
      setForm(f => ({ ...f, service_type: serviceParam, plan_id: 0 }));
    }
  }, [pricing, serviceParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const customQuote = !isCatalogue && !!pricing && form.plant_count > maxAutoPlants;
  const serviceChosen = isCatalogue || form.plan_id > 0 || (oneTimePlans.length === 0 && form.service_type === '' && form.plan_id === -1);

  // ── Live quote (server-priced lines, coupon before GST, per-rate GST) ─────
  const quoteInput = {
    ...zoneHint,
    geofence_id: pricingZoneId ?? zoneHint.geofence_id,
    plant_count: form.plant_count,
    vermicompost_kg: form.vermicompost_kg || undefined,
    scheduled_date: form.scheduled_date || undefined,
    addons: form.addons,
    products: form.products.map(p => ({ product_id: p.product_id, quantity: p.quantity })),
    service_type: form.service_type || undefined,
    coupon_code: couponCode || undefined,
  };
  const debouncedQuoteInput = useDebounced(quoteInput);
  const { data: quoteRaw, error: quoteErr, isFetching: quoting, refetch: refetchQuote } = useQuery<OneTimeQuote | CustomQuoteAnswer>({
    queryKey: ['one-time-quote', JSON.stringify(debouncedQuoteInput)],
    queryFn: () => quoteOneTime(debouncedQuoteInput),
    enabled: !!pricing && activeStep >= STEP.PLANTS && serviceChosen && debouncedQuoteInput.plant_count >= minPlants && !customQuote,
    placeholderData: prev => prev,
    retry: false,
  });
  const quote: OneTimeQuote | null = quoteRaw && !quoteRaw.custom_quote ? (quoteRaw as OneTimeQuote) : null;
  const quoteStale = quoting || JSON.stringify(quoteInput) !== JSON.stringify(debouncedQuoteInput);
  const quoteError: any = quoteErr;

  // Fix what the server refused so the quote can go through.
  useEffect(() => {
    if (!quoteError) return;
    const d = quoteError?.data || {};
    if (d.code === 'ADDON_UNAVAILABLE' && Array.isArray(d.addon_ids)) {
      setForm(f => ({ ...f, addons: f.addons.filter(a => !d.addon_ids.includes(a.addon_id)) }));
      toast(quoteError.message, { icon: 'ℹ️' });
    } else if (['OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'PRODUCT_NOT_IN_ZONE'].includes(d.code) && d.product_id) {
      const left = Number(d.available) || 0;
      setForm(f => ({
        ...f,
        products: d.code === 'OUT_OF_STOCK' && left > 0
          ? f.products.map(p => p.product_id === d.product_id ? { ...p, quantity: Math.min(p.quantity, left) } : p)
          : f.products.filter(p => p.product_id !== d.product_id),
      }));
      toast(quoteError.message, { icon: 'ℹ️' });
    }
  }, [quoteError]);

  // A coupon the server would not apply is dropped with its reason.
  useEffect(() => {
    if (quote?.coupon_error && couponCode) {
      setCouponMsg(quote.coupon_error);
      setCouponCode(null);
    } else if (quote?.coupon_code && couponCode && !quoteStale) {
      setCouponMsg('');
    }
  }, [quote?.coupon_error, quote?.coupon_code]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coupons list for the review step, with eligibility against the coupon base.
  const couponBaseKey = Math.round(quote?.coupon_base ?? 0);
  useEffect(() => {
    if (activeStep !== STEP.REVIEW || !isAuthenticated || !couponBaseKey) return;
    let cancelled = false;
    const t = setTimeout(() => {
      getAvailableCoupons('booking', couponBaseKey)
        .then((res: any) => { if (!cancelled) setAvailableCoupons(Array.isArray(res) ? res : []); })
        .catch(() => { if (!cancelled) setAvailableCoupons([]); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [activeStep, isAuthenticated, couponBaseKey]);

  // ── Slots ─────────────────────────────────────────────────────────────────
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsLoaded, setSlotsLoaded] = useState(false);
  const [noGardenersInZone, setNoGardenersInZone] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const slotZoneId = pricingZoneId ?? zone?.id;
  useEffect(() => {
    if (!form.scheduled_date || !slotZoneId) { setSlotsLoaded(false); setNoGardenersInZone(false); setBlockedMsg(null); return; }
    setLoadingSlots(true); setSlotsLoaded(false); setNoGardenersInZone(false); setBlockedMsg(null);
    checkGardenerAvailability(form.scheduled_date, { zoneId: slotZoneId, lat: form.lat || undefined, lng: form.lng || undefined })
      .then((res: any) => {
        const slots: string[] = Array.isArray(res) ? res : (res?.slots ?? res?.available_slots ?? []);
        const blocked = !Array.isArray(res) && res?.blocked === true;
        setAvailableSlots(slots);
        setBlockedMsg(blocked ? (res?.message || 'Bookings are closed on this date. Please pick another day.') : null);
        setNoGardenersInZone(!blocked && (res?.no_gardeners_in_zone === true || slots.length === 0));
      })
      .catch(() => { setAvailableSlots([]); setNoGardenersInZone(false); setBlockedMsg(null); })
      .finally(() => { setLoadingSlots(false); setSlotsLoaded(true); });
  }, [form.scheduled_date, slotZoneId, form.lat, form.lng]);

  // ── Service details modal ─────────────────────────────────────────────────
  const [svcInfoOpen, setSvcInfoOpen] = useState(false);
  const svcInfoSlug = form.service_type || 'one-time-plant-care';
  const { data: svcInfo, isLoading: svcInfoLoading } = useQuery<ServiceDetail>({
    queryKey: ['service-detail', svcInfoSlug],
    queryFn: () => getServiceDetails(svcInfoSlug),
    enabled: svcInfoOpen,
    staleTime: 60 * 60 * 1000,
  });

  // ── Actions ───────────────────────────────────────────────────────────────
  const setPlants = (n: number) => {
    const lo = minPlants;
    const val = Math.max(lo, Math.floor(Number.isFinite(n) ? n : lo));
    const cap = isCatalogue ? 1000 : maxAutoPlants + 1;
    setForm(f => ({ ...f, plant_count: Math.min(val, cap) }));
  };

  const setAddonQty = (id: number, qty: number) => setForm(f => ({
    ...f,
    addons: qty <= 0 ? f.addons.filter(a => a.addon_id !== id)
      : f.addons.some(a => a.addon_id === id) ? f.addons.map(a => a.addon_id === id ? { ...a, quantity: qty } : a)
      : [...f.addons, { addon_id: id, quantity: qty }],
  }));
  const setProductQty = (p: { id: number; name: string }, qty: number) => setForm(f => ({
    ...f,
    products: qty <= 0 ? f.products.filter(x => x.product_id !== p.id)
      : f.products.some(x => x.product_id === p.id) ? f.products.map(x => x.product_id === p.id ? { ...x, quantity: qty } : x)
      : [...f.products, { product_id: p.id, quantity: qty, name: p.name }],
  }));

  const { data: productsRaw, isFetching: productsLoading } = useQuery({
    queryKey: ['book-products', productSearch],
    queryFn: () => getShopProducts({ search: productSearch || undefined, limit: 8 }),
    enabled: SHOP_ENABLED && activeStep === STEP.ADDONS,
    staleTime: 60_000,
  });
  const productList: any[] = Array.isArray(productsRaw) ? productsRaw : [];

  const applyCoupon = (codeArg?: string) => {
    const code = (codeArg ?? couponInput).trim().toUpperCase();
    if (!code) { setCouponMsg('Enter a coupon code'); return; }
    setCouponInput(code);
    setCouponMsg('');
    setCouponCode(code);   // the next quote validates it and returns the discount or coupon_error
  };
  const removeCoupon = () => { setCouponCode(null); setCouponInput(''); setCouponMsg(''); };

  const submitCustomQuote = async () => {
    const phone = leadPhone || (user?.phone ?? '');
    const name = leadName.trim() || (user?.name ?? '');
    if (!name || !/^[6-9]\d{9}$/.test(phone.replace(/^(\+?91)/, ''))) { toast.error('Enter your name and a valid 10-digit mobile number'); return; }
    setLeadSubmitting(true);
    try {
      const res: any = await requestCustomQuote({
        plant_count: form.plant_count, name, phone,
        address: form.address || undefined, pincode: pin || undefined,
        geofence_id: pricingZoneId ?? zone?.id ?? null, city: addrFields.city || undefined,
        notes: leadNotes.trim() || undefined,
      });
      toast.success(res?.message || 'Thanks! Our team will call you with a quote shortly.');
      setLeadDone(true);
    } catch (e: any) {
      toast.error(e?.message || 'Could not submit. Please reach us on WhatsApp.');
    } finally { setLeadSubmitting(false); }
  };

  const bookingPayload = () => ({
    geofence_id: (pricingZoneId ?? zone?.id) as number,
    service_address: form.address,
    service_latitude: form.lat,
    service_longitude: form.lng,
    flat_no: addrFields.roomNo, building: addrFields.building, area: addrFields.area,
    city: addrFields.city, state: addrFields.state, pincode: addrFields.pincode,
    ...(locality ? { locality } : {}),
    plant_count: form.plant_count,
    addons: form.addons,
    products: form.products.map(p => ({ product_id: p.product_id, quantity: p.quantity })),
    ...(form.service_type ? { service_type: form.service_type } : {}),
    vermicompost_kg: form.vermicompost_kg || undefined,
    ...(quote?.coupon_code ? { coupon_code: quote.coupon_code } : {}),
    customer_notes: form.notes.trim() || undefined,
    scheduled_date: form.scheduled_date,
    scheduled_time: form.scheduled_time,
  });

  // Map a refused booking to the step the customer must fix.
  const handleBookingError = async (e: any) => {
    const d = e?.data || {};
    switch (d.code) {
      case 'PRICE_CHANGED':
        await refetchQuote();
        toast(e.message || 'The price was updated. Please review the new total.', { icon: 'ℹ️', duration: 6000 });
        return;
      case 'SLOT_UNAVAILABLE':
        setSlotAlts(d.data?.alternatives || { times: [], dates: [] });
        setActiveStep(STEP.SCHEDULE);
        toast.error(e.message || 'No gardener is free at this time. Please choose another slot.');
        return;
      case 'CUSTOM_QUOTE':
        setActiveStep(STEP.PLANTS);
        toast(e.message, { icon: 'ℹ️' });
        return;
      case 'ZONE_NOT_SERVICEABLE':
      case 'ZONE_AMBIGUOUS':
        setActiveStep(STEP.ADDRESS);
        toast.error(e.message);
        return;
      case 'ADDON_UNAVAILABLE':
        if (Array.isArray(d.addon_ids)) setForm(f => ({ ...f, addons: f.addons.filter(a => !d.addon_ids.includes(a.addon_id)) }));
        setActiveStep(STEP.ADDONS);
        toast.error(e.message);
        return;
      case 'OUT_OF_STOCK':
      case 'PRODUCT_UNAVAILABLE':
      case 'PRODUCT_NOT_IN_ZONE':
        if (d.product_id) {
          const left = Number(d.available) || 0;
          setForm(f => ({ ...f, products: d.code === 'OUT_OF_STOCK' && left > 0
            ? f.products.map(p => p.product_id === d.product_id ? { ...p, quantity: Math.min(p.quantity, left) } : p)
            : f.products.filter(p => p.product_id !== d.product_id) }));
        }
        setActiveStep(STEP.ADDONS);
        toast.error(e.message);
        return;
      case 'SERVICE_UNAVAILABLE':
        setForm(f => ({ ...f, service_type: '' }));
        setActiveStep(STEP.SERVICE);
        toast.error(e.message);
        return;
      case 'COUPON_INVALID':
        setCouponCode(null);
        setCouponMsg(e.message);
        toast.error(e.message);
        return;
      default:
        toast.error(e?.message || 'Booking attempt failed. Please try again or contact support.');
    }
  };

  const handleFinish = async () => {
    if (!quote || quoteStale) { toast('Updating your total, one moment…', { icon: '⏳' }); return; }
    if (!form.scheduled_date) { toast.error('Please select a visit date'); setActiveStep(STEP.SCHEDULE); return; }
    setSubmitting(true);
    let res: any;
    try {
      res = await createBooking({ ...bookingPayload(), expected_total: quote.total });
    } catch (e: any) {
      await handleBookingError(e);
      setSubmitting(false);
      return;
    }
    const pay = await payWithRazorpay({ type: 'booking', booking_id: res.id, use_wallet: useWallet });
    if (pay.ok) {
      toast.success('Booking confirmed & paid!');
      router.push(`/bookings/${res.id}`);
      return;
    }
    if (pay.code === 'SLOT_UNAVAILABLE') {
      // The booking exists but its slot filled up before payment: move it, then pay.
      toast.error(pay.message || 'That slot is no longer available. Please pick another time for this booking.', { duration: 7000 });
      router.push(`/bookings/${res.id}?reschedule=1`);
      return;
    }
    toast(pay.cancelled ? 'Payment cancelled — booking not placed.' : (pay.message || 'Payment failed'), { icon: '⚠️' });
    setSubmitting(false);
  };

  const handleAddToCart = () => {
    if (!quote) return;
    const label = standalone?.name || oneTimePlans.find(p => p.id === form.plan_id)?.name || 'One-time plant care';
    addService({
      id: form.plan_id > 0 ? form.plan_id : (standalone?.addon_id ?? 0),
      name: `Gardener Visit: ${label}`,
      price: quote.total,
      mrp: quote.total,
      category: 'Gardening',
      icon: '',
      bookingDetails: {
        ...bookingPayload(),
        plan_id: form.plan_id > 0 ? form.plan_id : undefined,
        plan_type: 'ondemand',
        price: quote.total,
        notes: form.notes.trim() || undefined,
      },
    });
  };

  const continueFromAddress = () => {
    if (form.lat === 0 || form.lng === 0) { toast.error('Please pin your service location first'); setPickerOpen(true); return; }
    const err = firstError([
      v.addressLine(addrFields.roomNo, { field: 'flat/room number', min: 1, max: 10 }),
      v.addressLine(addrFields.building, { field: 'building', min: 2, max: 60 }),
      v.addressLine(addrFields.area, { field: 'area/landmark', min: 2, max: 80 }),
      v.city(addrFields.city),
      v.pincode(addrFields.pincode),
    ]);
    if (err) { toast.error(err); return; }
    if (pinCheck?.ambiguous && !locality) { toast.error('This pincode covers more than one area. Please pick your locality.'); return; }
    if (pinCheck?.mapped && !pinCheck.serviceable && !pinCheck.ambiguous) { toast.error(pinCheck.message || "We don't serve this pincode yet."); return; }
    if (!zone && !pinCheck?.serviceable) { toast.error("We don't serve this address yet. Please choose a supported service area."); return; }
    setActiveStep(STEP.SERVICE);
  };

  const pickSlotAlternative = (patch: { date?: string; time?: string }) => {
    setForm(f => ({ ...f, scheduled_date: patch.date ?? f.scheduled_date, scheduled_time: patch.time ?? f.scheduled_time }));
    setSlotAlts(null);
  };

  const bookFaqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'How do I book a gardening visit with GharKaMali?', acceptedAnswer: { '@type': 'Answer', text: 'Enter your address, choose the service and the number of plants, add any optional add-ons or store items, pick an available date and time, and pay. You see the full price breakdown, including GST, before you pay.' } },
      { '@type': 'Question', name: 'How is a one-time visit priced?', acceptedAnswer: { '@type': 'Answer', text: 'The price depends on the number of plants: each plant-count range has a fixed price, shown on this page for your area. For more than 200 plants we prepare a custom quote.' } },
      { '@type': 'Question', name: 'Is pest control included in the visit?', acceptedAnswer: { '@type': 'Answer', text: 'Every visit includes a pest inspection at no extra charge. Pest treatment is a paid service: add it to your visit as an add-on, or book the Plant Pest Control Treatment on its own.' } },
      { '@type': 'Question', name: 'Can I reschedule or cancel my booking?', acceptedAnswer: { '@type': 'Answer', text: 'Yes, from My Bookings, until the gardener sets off. If no gardener is free at your new time, we show you the nearest available times and dates. Refunds follow our Cancellation & Refund Policy.' } },
      { '@type': 'Question', name: 'Does GharKaMali serve my area?', acceptedAnswer: { '@type': 'Answer', text: 'Enter your pincode and pin your location on the booking page. We check straight away whether your address is in one of our live service areas.' } },
    ],
  };

  if (!isLoading && !isAuthenticated) {
    return (
      <>
        <Navbar />
        <div style={{ minHeight: '100vh', background: 'linear-gradient(165deg, #eef6ee 0%, #f5f9f4 55%, #ecf2e9 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ maxWidth: 440, width: '100%', background: '#fff', borderRadius: 28, padding: '48px 36px', boxShadow: 'var(--sh-lg)', border: '1.5px solid var(--border-gold)', textAlign: 'center' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(3,65,26,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', color: 'var(--forest)' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--forest)', marginBottom: 10 }}>Please Log In to Book</h2>
            <p style={{ color: 'var(--text-2)', fontSize: '0.92rem', lineHeight: 1.7, marginBottom: 28, fontWeight: 500 }}>
              You need an account to book a visit. It only takes a minute to sign up — then you can track visits, manage bookings, and more.
            </p>
            <a href={`/login?next=/book${typeof window !== 'undefined' ? encodeURIComponent(window.location.search) : ''}`}
              style={{ display: 'block', width: '100%', padding: '15px', background: 'var(--forest)', color: '#fff', borderRadius: 14, fontWeight: 800, fontSize: '1rem', textDecoration: 'none', textAlign: 'center', boxShadow: '0 8px 24px rgba(3,65,26,0.2)', marginBottom: 12 }}>
              Log In to Continue
            </a>
            <a href="/login?mode=signup" style={{ display: 'block', width: '100%', padding: '14px', background: 'transparent', color: 'var(--forest)', borderRadius: 14, fontWeight: 700, fontSize: '0.9rem', textDecoration: 'none', textAlign: 'center', border: '1.5px solid var(--border-mid)' }}>
              Create Free Account
            </a>
          </div>
        </div>
      </>
    );
  }

  const stepBox = (n: number): React.CSSProperties => ({
    background: '#fff', borderRadius: 32, padding: activeStep === n ? '40px' : '0 40px',
    border: activeStep === n ? '2px solid var(--forest)' : '1px solid var(--border)',
    boxShadow: activeStep === n ? '0 8px 40px rgba(3,65,26,0.12)' : 'none', overflow: 'hidden',
    filter: activeStep < n ? 'blur(4px)' : 'none', pointerEvents: activeStep < n ? 'none' : 'auto',
  });
  const stepBody: React.CSSProperties = { paddingBottom: 40, borderTop: '1px solid var(--border-gold)', paddingTop: 32 };
  const primaryBtn: React.CSSProperties = { width: '100%', justifyContent: 'center', padding: '12px 20px', borderRadius: 10, fontWeight: 500, fontSize: '0.85rem' };
  const inputStyle: React.CSSProperties = { width: '100%', padding: 14, borderRadius: 14, border: '1.5px solid var(--border)', fontWeight: 600 };
  const fieldLabel: React.CSSProperties = { fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', marginBottom: 6, display: 'block' };
  const pricingError: any = pricingErr;
  const matchedSlab = pricing?.slabs?.find(s => form.plant_count >= s.min && form.plant_count <= s.max) || null;
  const serviceLabel = standalone?.name || oneTimePlans.find(p => p.id === form.plan_id)?.name || 'One-time plant care';

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(bookFaqSchema) }} />
      <div style={{ minHeight: '100vh', background: 'linear-gradient(165deg, #eef6ee 0%, #f5f9f4 55%, #ecf2e9 100%)', display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <Navbar />
        <main style={{ flex: 1, padding: 'calc(var(--nav-h) + 24px) 16px 100px', zIndex: 10 }}>
          <div className="container" style={{ maxWidth: 800, margin: '0 auto', padding: 0 }}>
            <div style={{ textAlign: 'center', marginBottom: 40, padding: '0 10px' }}>
              <h1 style={{ fontSize: 'clamp(1.8rem, 5vw, 2.5rem)', fontWeight: 700, color: 'var(--forest)', marginBottom: 8, letterSpacing: '-0.02em' }}>Book Your Visit</h1>
              <p style={{ color: 'var(--sage)', fontWeight: 400, fontSize: '0.95rem', lineHeight: 1.5 }}>
                One-time plant care at your doorstep. Want regular visits? <a href="/book/monthly" style={{ color: 'var(--forest)', fontWeight: 700 }}>Build a monthly plan</a>.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* STEP 1: ADDRESS */}
              <div style={stepBox(STEP.ADDRESS)}>
                <StepHeader num={1} title="Service Address" active={activeStep === STEP.ADDRESS} done={activeStep > STEP.ADDRESS} onClick={() => setActiveStep(STEP.ADDRESS)} locked={false} />
                <AnimatePresence>
                  {activeStep === STEP.ADDRESS && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                        <div className="book-addr-toggle" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          {(['current', 'other'] as const).map(mode => (
                            <button key={mode} type="button"
                              onClick={() => {
                                setAddressMode(mode);
                                if (mode === 'current' && globalLat && globalLng) {
                                  setForm(f => ({ ...f, lat: globalLat, lng: globalLng }));
                                  if (globalZone) setZone(globalZone);
                                } else setPickerOpen(true);
                              }}
                              style={{ padding: '14px', borderRadius: 16, border: `2px solid ${addressMode === mode ? 'var(--forest)' : 'var(--border)'}`, background: addressMode === mode ? 'rgba(3,65,26,0.04)' : '#fff', cursor: 'pointer', textAlign: 'left' }}>
                              <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--forest)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                                {mode === 'current' ? <><IcPin /> Current Location</> : <><IcMapAlt /> Different Location</>}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--sage)', fontWeight: 600 }}>{mode === 'current' ? 'Service at where I am now' : "Pick on map (e.g. parent's home)"}</div>
                            </button>
                          ))}
                        </div>

                        {form.lat !== 0 && form.lng !== 0 && (
                          <div style={{ padding: '14px 16px', background: 'var(--bg-elevated)', border: '1px dashed var(--forest-mid)', borderRadius: 14, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Service Pin</div>
                              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--forest)', lineHeight: 1.45 }}>{form.address || `${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}`}</div>
                              {zone?.name && <div style={{ fontSize: '0.72rem', color: 'var(--forest-mid)', fontWeight: 700, marginTop: 4 }}>✓ {zone.name}</div>}
                            </div>
                            <button type="button" onClick={() => setPickerOpen(true)} style={{ padding: '6px 12px', borderRadius: 10, border: '1.5px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', flexShrink: 0 }}>Change</button>
                          </div>
                        )}

                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 4 }}>Additional details (so the gardener finds you easily)</div>
                        <div className="book-addr-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                          <div><label style={fieldLabel}>ROOM / FLAT NO.</label><input placeholder="e.g. B-204" value={addrFields.roomNo} maxLength={10} onChange={e => updateAddr({ roomNo: sanitize.addressLine(e.target.value, 10) })} style={inputStyle} /></div>
                          <div><label style={fieldLabel}>BUILDING / SOCIETY</label><input placeholder="e.g. ATS Pristine" value={addrFields.building} maxLength={60} onChange={e => updateAddr({ building: sanitize.addressLine(e.target.value, 60) })} style={inputStyle} /></div>
                        </div>
                        <div><label style={fieldLabel}>AREA / LANDMARK</label><input placeholder="Sector 150" value={addrFields.area} maxLength={80} onChange={e => updateAddr({ area: sanitize.addressLine(e.target.value, 80) })} style={inputStyle} /></div>
                        <div className="book-addr-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                          <div><label style={fieldLabel}>CITY</label><input placeholder="e.g. Noida" value={addrFields.city} maxLength={40} onChange={e => updateAddr({ city: sanitize.city(e.target.value) })} style={inputStyle} /></div>
                          <div>
                            <label style={fieldLabel}>STATE</label>
                            <StateSelect value={addrFields.state} onChange={s => updateAddr({ state: s })} inputStyle={{ padding: 14, borderRadius: 14 }} />
                          </div>
                        </div>
                        <div>
                          <label style={fieldLabel}>PINCODE</label>
                          <input placeholder="201301" inputMode="numeric" maxLength={6} value={addrFields.pincode} onChange={e => updateAddr({ pincode: sanitize.pincode(e.target.value) })} style={inputStyle} />
                          {pin && pinChecking && <div style={{ marginTop: 8, fontSize: '0.78rem', color: 'var(--sage)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}><Spinner size={12} color="var(--sage)" /> Checking this pincode…</div>}
                          {pin && !pinChecking && pinCheck && (
                            <div style={{ marginTop: 8 }}>
                              {pinCheck.serviceable && pinCheck.zone && <div style={noticeStyle('ok')}>✓ We serve this pincode ({pinCheck.zone.name}).</div>}
                              {pinCheck.ambiguous && (
                                <div style={noticeStyle('warn')}>
                                  {pinCheck.message || 'This pincode is served by more than one area — pick your locality.'}
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                                    {pinCheck.candidates.flatMap(c => (c.localities.length ? c.localities : [c.name]).map(l => (
                                      <button key={`${c.id}-${l}`} type="button" onClick={() => setLocality(l)}
                                        style={{ padding: '6px 12px', borderRadius: 99, border: `1.5px solid ${locality === l ? 'var(--forest)' : 'var(--border)'}`, background: locality === l ? 'var(--forest)' : '#fff', color: locality === l ? '#fff' : 'var(--forest)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}>
                                        {l}
                                      </button>
                                    )))}
                                  </div>
                                </div>
                              )}
                              {!pinCheck.serviceable && !pinCheck.ambiguous && pinCheck.mapped && <div style={noticeStyle('err')}>{pinCheck.message || "We don't serve this pincode yet."}</div>}
                              {!pinCheck.mapped && !zone && <div style={noticeStyle('warn')}>We couldn&apos;t confirm this pincode. Pin your location on the map so we can check your area.</div>}
                            </div>
                          )}
                        </div>
                        <button onClick={continueFromAddress} className="btn btn-primary" style={{ ...primaryBtn, marginTop: 12 }}>Continue</button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* STEP 2: SERVICE */}
              <div style={stepBox(STEP.SERVICE)}>
                <StepHeader num={2} title="Choose Your Service" active={activeStep === STEP.SERVICE} done={activeStep > STEP.SERVICE} onClick={() => setActiveStep(STEP.SERVICE)} locked={activeStep < STEP.SERVICE} />
                <AnimatePresence>
                  {activeStep === STEP.SERVICE && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      {pricingLoading && !pricing && <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--sage)', fontWeight: 600, marginBottom: 16 }}><Spinner size={15} color="var(--sage)" /> Loading prices for your area…</div>}
                      {pricingError && !pricing && (
                        <div style={{ ...noticeStyle('err'), marginBottom: 16 }}>
                          {pricingError.message || "We don't serve this address yet. Please choose a supported service area or contact support."}
                        </div>
                      )}
                      {pricing && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 24 }}>
                          {(oneTimePlans.length ? oneTimePlans : [{ id: -1, name: 'One-Time Plant Care', description: 'A trained gardener visits once to care for your plants.' }]).map((p: any) => {
                            const sel = !form.service_type && form.plan_id === p.id;
                            return (
                              <div key={p.id} onClick={() => setForm(f => ({ ...f, plan_id: p.id, service_type: '' }))}
                                style={{ padding: 24, borderRadius: 24, border: `2.5px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, cursor: 'pointer', background: sel ? 'rgba(3,65,26,0.03)' : '#fff' }}>
                                <h3 style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--forest)', marginBottom: 6 }}>{p.name}</h3>
                                {pricing.slabs?.[0] && (
                                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--forest)', marginBottom: 10 }}>
                                    <span style={{ fontSize: '0.8rem', opacity: 0.7, marginRight: 4 }}>from</span>{inr(pricing.slabs[0].price)}<span style={{ fontSize: '0.8rem', opacity: 0.6 }}>/visit</span>
                                  </div>
                                )}
                                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', lineHeight: 1.4 }}>{cleanPlanDescription(p.description) || 'Plant care priced by the number of plants.'}</div>
                                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--forest-mid)', marginTop: 10 }}>Includes a pest inspection at no extra charge</div>
                              </div>
                            );
                          })}
                          {pricing.standalone_services.map(s => {
                            const sel = form.service_type === s.service_type;
                            return (
                              <div key={s.service_type} onClick={() => setForm(f => ({ ...f, service_type: s.service_type, plan_id: 0 }))}
                                style={{ padding: 24, borderRadius: 24, border: `2.5px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, cursor: 'pointer', background: sel ? 'rgba(3,65,26,0.03)' : '#fff' }}>
                                <h3 style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--forest)', marginBottom: 6 }}>{s.name}</h3>
                                <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--forest)', marginBottom: 10 }}>{inr(s.price)}<span style={{ fontSize: '0.8rem', opacity: 0.6 }}>/visit</span></div>
                                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', lineHeight: 1.4 }}>{s.description || 'Paid pest treatment, booked on its own.'}</div>
                                {s.terms && sel && <div style={{ marginTop: 10, fontSize: '0.72rem', color: 'var(--text-2)', lineHeight: 1.5, whiteSpace: 'pre-line' }}><strong>Terms:</strong> {s.terms}</div>}
                              </div>
                            );
                          })}
                          <div onClick={() => router.push('/book/monthly')} style={{ padding: 24, borderRadius: 24, border: '2.5px dashed var(--border)', cursor: 'pointer', background: '#fff' }}>
                            <h3 style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--forest)', marginBottom: 6 }}>Monthly Plant Care</h3>
                            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', lineHeight: 1.4 }}>Regular visits every month, compost included.</div>
                            <div style={{ marginTop: 10, fontSize: '0.72rem', fontWeight: 800, color: 'var(--forest)' }}>Build my plan →</div>
                          </div>
                        </div>
                      )}
                      <button type="button" onClick={() => setSvcInfoOpen(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 auto 20px', padding: '8px 14px', background: 'none', border: 'none', color: 'var(--forest-mid)', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3, fontFamily: 'inherit' }}>
                        ℹ️ What&apos;s included &amp; FAQs
                      </button>
                      <button onClick={() => setActiveStep(STEP.PLANTS)} disabled={!pricing || !serviceChosen} className="btn btn-primary" style={primaryBtn}>Next: Plants</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* STEP 3: PLANTS */}
              <div style={stepBox(STEP.PLANTS)}>
                <StepHeader num={3} title={isCatalogue ? 'How Many Plants Need Treatment?' : 'How Many Plants?'} active={activeStep === STEP.PLANTS} done={activeStep > STEP.PLANTS} onClick={() => setActiveStep(STEP.PLANTS)} locked={activeStep < STEP.PLANTS} />
                <AnimatePresence>
                  {activeStep === STEP.PLANTS && pricing && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      <p style={{ color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem', marginBottom: 18, lineHeight: 1.6 }}>
                        {isCatalogue
                          ? 'Tell us roughly how many plants need treatment so the gardener comes prepared. The service has a fixed price.'
                          : `Pick your plant-count range or enter the exact number. Each range has a fixed price. For more than ${maxAutoPlants} plants we prepare a custom quote.`}
                      </p>

                      {!isCatalogue && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8, marginBottom: 20 }}>
                          {pricing.slabs.map(s => {
                            const sel = !customQuote && matchedSlab?.min === s.min;
                            return (
                              <button key={`${s.min}-${s.max}`} type="button"
                                onClick={() => setPlants(form.plant_count >= s.min && form.plant_count <= s.max ? form.plant_count : s.max)}
                                style={{ padding: '10px 8px', borderRadius: 14, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'var(--forest)' : '#fff', color: sel ? '#fff' : 'var(--forest)', cursor: 'pointer', textAlign: 'center' }}>
                                <div style={{ fontWeight: 800, fontSize: '0.8rem' }}>{s.min === s.max ? s.min : `${s.min}–${s.max}`} plants</div>
                                <div style={{ fontWeight: 900, fontSize: '0.9rem', color: sel ? 'var(--gold-light)' : 'var(--gold)' }}>{inr(s.price)}</div>
                              </button>
                            );
                          })}
                          <button type="button" onClick={() => setPlants(maxAutoPlants + 1)}
                            style={{ padding: '10px 8px', borderRadius: 14, border: `2px solid ${customQuote ? 'var(--gold)' : 'var(--border)'}`, background: customQuote ? 'var(--gold)' : '#fff', color: 'var(--forest)', cursor: 'pointer', fontWeight: 800, fontSize: '0.8rem' }}>
                            {maxAutoPlants}+ plants<br />Custom quote
                          </button>
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 20 }}>
                        <button type="button" aria-label="Fewer plants" onClick={() => setPlants(form.plant_count - 1)} disabled={form.plant_count <= minPlants}
                          style={{ width: 48, height: 48, borderRadius: '50%', border: '2px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontSize: '1.5rem', fontWeight: 700, cursor: 'pointer', opacity: form.plant_count <= minPlants ? 0.35 : 1 }}>−</button>
                        <div style={{ textAlign: 'center' }}>
                          <input type="number" inputMode="numeric" aria-label="Number of plants" value={form.plant_count} min={minPlants}
                            onChange={e => setForm(f => ({ ...f, plant_count: parseInt(e.target.value, 10) || 0 }))}
                            onBlur={e => setPlants(parseInt(e.target.value, 10))}
                            style={{ width: 110, textAlign: 'center', fontSize: '2rem', fontWeight: 900, color: 'var(--forest)', border: '2px solid var(--border)', borderRadius: 16, padding: '6px 8px', outline: 'none' }} />
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sage)', marginTop: 4 }}>plants</div>
                        </div>
                        <button type="button" aria-label="More plants" onClick={() => setPlants(form.plant_count + 1)}
                          style={{ width: 48, height: 48, borderRadius: '50%', border: '2px solid var(--forest)', background: 'var(--forest)', color: '#fff', fontSize: '1.5rem', fontWeight: 700, cursor: 'pointer' }}>+</button>
                      </div>

                      {!customQuote ? (
                        <>
                          <div style={{ background: 'var(--bg-elevated)', borderRadius: 16, padding: '14px 18px', marginBottom: 24 }}>
                            <div style={rowStyle}>
                              <span style={labelStyle}>{isCatalogue ? standalone?.name : `Visit for ${form.plant_count} plant${form.plant_count === 1 ? '' : 's'}`}</span>
                              <span style={{ ...valueStyle, fontSize: '1.2rem' }}>
                                {quote && !quoteStale ? inr(quote.service.amount) : isCatalogue ? inr(standalone?.price) : matchedSlab ? inr(matchedSlab.price) : '—'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--sage)', fontWeight: 600, marginTop: 6 }}>
                              {!isCatalogue && matchedSlab ? `Price for ${matchedSlab.min}–${matchedSlab.max} plants · ` : ''}excl. GST
                            </div>
                          </div>
                          <button onClick={() => setActiveStep(STEP.ADDONS)} disabled={form.plant_count < minPlants} className="btn btn-primary" style={primaryBtn}>Next: Add-ons</button>
                        </>
                      ) : leadDone ? (
                        <div style={noticeStyle('ok')}>Thanks! Your request for {form.plant_count} plants is with our team. We&apos;ll call you with a custom quote.</div>
                      ) : (
                        <div style={{ background: 'rgba(3,65,26,0.04)', border: '1.5px solid var(--border-gold)', borderRadius: 18, padding: 24 }}>
                          <p style={{ color: 'var(--forest)', fontWeight: 700, marginBottom: 16, lineHeight: 1.6, fontSize: '0.95rem' }}>
                            For more than {maxAutoPlants} plants we prepare a custom quote. Share a few details and our team will call you.
                          </p>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <input value={leadName} onChange={e => setLeadName(e.target.value)} placeholder={user?.name ? `Name (${user.name})` : 'Your name'}
                              style={{ padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontSize: '0.9rem', fontWeight: 500, outline: 'none' }} />
                            <input value={leadPhone} onChange={e => setLeadPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" maxLength={10} placeholder={user?.phone ? `Mobile (${user.phone})` : 'Mobile number'}
                              style={{ padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontSize: '0.9rem', fontWeight: 500, outline: 'none' }} />
                            <textarea value={leadNotes} onChange={e => setLeadNotes(e.target.value.slice(0, 1000))} rows={3} placeholder="Anything we should know? (garden type, terrace, society…)"
                              style={{ padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontSize: '0.9rem', fontWeight: 500, outline: 'none', resize: 'vertical', fontFamily: 'inherit' }} />
                            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                              <button onClick={submitCustomQuote} disabled={leadSubmitting} className="btn btn-primary" style={{ flex: '1 1 170px', justifyContent: 'center', padding: '12px', fontWeight: 700, fontSize: '0.85rem' }}>
                                {leadSubmitting ? 'Submitting…' : 'Request Custom Quote'}
                              </button>
                              <a href={`https://wa.me/919643701701?text=${encodeURIComponent(`Hi GharKaMali! I need a custom quote for ${form.plant_count} plants.`)}`} target="_blank" rel="noopener noreferrer"
                                className="btn btn-forest" style={{ flex: '0 0 auto', justifyContent: 'center', padding: '12px 18px', display: 'inline-flex', alignItems: 'center' }}>
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* STEP 4: ADD-ONS & STORE ITEMS */}
              <div style={stepBox(STEP.ADDONS)}>
                <StepHeader num={4} title="Add-ons & Store Items" active={activeStep === STEP.ADDONS} done={activeStep > STEP.ADDONS} onClick={() => setActiveStep(STEP.ADDONS)} locked={activeStep < STEP.ADDONS} />
                <AnimatePresence>
                  {activeStep === STEP.ADDONS && pricing && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      <p style={{ color: 'var(--sage)', fontWeight: 600, fontSize: '0.85rem', marginBottom: 20, lineHeight: 1.6 }}>
                        All optional. Each item is a separate line on your bill.
                      </p>

                      {pricing.vermicompost.length > 0 && (
                        <div style={{ marginBottom: 28 }}>
                          <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.95rem', marginBottom: 4 }}>Vermicompost</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--sage)', fontWeight: 600, marginBottom: 12 }}>Organic compost delivered with the visit, charged separately from the service.</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12 }}>
                            {[{ kg: 0, price: 0 }, ...pricing.vermicompost].map(pk => {
                              const sel = form.vermicompost_kg === pk.kg;
                              return (
                                <button key={pk.kg} type="button" onClick={() => setForm(f => ({ ...f, vermicompost_kg: pk.kg }))}
                                  style={{ padding: '14px 12px', borderRadius: 16, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'rgba(3,65,26,0.05)' : '#fff', cursor: 'pointer', textAlign: 'center' }}>
                                  <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.95rem' }}>{pk.kg ? `${pk.kg} kg` : 'No compost'}</div>
                                  <div style={{ fontWeight: 900, color: pk.kg ? 'var(--gold)' : 'var(--sage)', fontSize: '0.9rem' }}>{pk.kg ? `+${inr(pk.price)}` : '₹0'}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {addons.length > 0 && (
                        <div style={{ marginBottom: 28 }}>
                          <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.95rem', marginBottom: 12 }}>Add-on services</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {addons.map(a => {
                              const qty = form.addons.find(x => x.addon_id === a.id)?.quantity || 0;
                              const max = Number(a.max_quantity) > 0 ? Number(a.max_quantity) : 10;
                              const isPest = standaloneAddonIds.has(a.id) || a.service_key === 'pest_control';
                              return (
                                <div key={a.id} style={{ padding: 16, borderRadius: 18, border: `2px solid ${qty ? 'var(--forest)' : 'var(--border)'}`, background: qty ? 'rgba(3,65,26,0.03)' : '#fff' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.92rem' }}>{a.name}</div>
                                      <div style={{ fontWeight: 900, color: 'var(--gold)', fontSize: '0.88rem' }}>{inr(a.price)}{a.unit ? ` / ${a.unit}` : ''}</div>
                                    </div>
                                    {qty ? (
                                      <Stepper value={qty} min={0} max={max} label={a.name} onChange={n => setAddonQty(a.id, n)} />
                                    ) : (
                                      <button type="button" onClick={() => setAddonQty(a.id, 1)} className="btn btn-outline btn-sm">Add</button>
                                    )}
                                  </div>
                                  {isPest && <div style={{ fontSize: '0.74rem', color: 'var(--forest-mid)', fontWeight: 600, marginTop: 8 }}>Your visit already includes a pest inspection at no charge. This add-on is the paid treatment.</div>}
                                  {a.description && <div style={{ fontSize: '0.76rem', color: 'var(--text-2)', marginTop: 6, lineHeight: 1.5 }}>{a.description}</div>}
                                  {a.terms && (
                                    <div style={{ marginTop: 6 }}>
                                      <button type="button" onClick={() => setOpenTerms(openTerms === a.id ? null : a.id)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--forest-mid)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer', textDecoration: 'underline' }}>
                                        {openTerms === a.id ? 'Hide terms' : 'View terms'}
                                      </button>
                                      {openTerms === a.id && <div style={{ fontSize: '0.74rem', color: 'var(--text-2)', marginTop: 6, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{a.terms}</div>}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {SHOP_ENABLED && (
                        <div style={{ marginBottom: 28 }}>
                          <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.95rem', marginBottom: 4 }}>From the GharKaMali Store</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--sage)', fontWeight: 600, marginBottom: 12 }}>Plants, pots and stands delivered with your visit. Final price for your area is shown on the bill.</div>
                          {form.products.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                              {form.products.map(p => {
                                const ql = quote?.products.find(x => x.product_id === p.product_id);
                                return (
                                  <div key={p.product_id} style={{ ...rowStyle, alignItems: 'center', padding: '10px 14px', borderRadius: 14, background: 'rgba(3,65,26,0.04)', border: '1px solid var(--border)' }}>
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 700, color: 'var(--forest)', fontSize: '0.85rem' }}>{p.name}</div>
                                      {ql && <div style={{ fontSize: '0.75rem', color: 'var(--sage)', fontWeight: 600 }}>{inr(ql.unit_price)} each · {inr(ql.line_total)}</div>}
                                    </div>
                                    <Stepper value={p.quantity} min={0} max={100} label={p.name} onChange={n => setProductQty({ id: p.product_id, name: p.name }, n)} />
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <input value={productSearch} onChange={e => setProductSearch(e.target.value.slice(0, 60))} placeholder="Search plants, pots, stands…"
                            style={{ ...inputStyle, padding: '10px 14px', marginBottom: 10 }} />
                          {productsLoading && <div style={{ fontSize: '0.78rem', color: 'var(--sage)', display: 'flex', gap: 6, alignItems: 'center' }}><Spinner size={12} color="var(--sage)" /> Loading…</div>}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
                            {productList.filter(p => !form.products.some(x => x.product_id === p.id)).map(p => (
                              <div key={p.id} style={{ padding: 12, borderRadius: 14, border: '1px solid var(--border)', background: '#fff', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {(p.images?.[0] || p.thumbnail) && <img src={p.images?.[0] || p.thumbnail} alt={p.name} style={{ width: '100%', height: 90, objectFit: 'cover', borderRadius: 10 }} />}
                                <div style={{ fontWeight: 700, color: 'var(--forest)', fontSize: '0.8rem', lineHeight: 1.3 }}>{p.name}</div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontWeight: 800, color: 'var(--gold)', fontSize: '0.82rem' }}>{inr(p.price)}</span>
                                  <button type="button" disabled={Number(p.stock_quantity) <= 0} onClick={() => setProductQty({ id: p.id, name: p.name }, 1)} className="btn btn-outline btn-sm" style={{ padding: '4px 10px' }}>
                                    {Number(p.stock_quantity) <= 0 ? 'Out of stock' : 'Add'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {quoteError && !['ADDON_UNAVAILABLE', 'OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'PRODUCT_NOT_IN_ZONE'].includes(quoteError?.data?.code) && (
                        <div style={{ ...noticeStyle('err'), marginBottom: 16 }}>{quoteError.message}</div>
                      )}
                      <button onClick={() => setActiveStep(STEP.SCHEDULE)} className="btn btn-primary" style={primaryBtn}>
                        {form.addons.length || form.vermicompost_kg || form.products.length ? 'Next: Schedule' : 'Skip — Next: Schedule'}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* STEP 5: SCHEDULE */}
              <div style={stepBox(STEP.SCHEDULE)}>
                <StepHeader num={5} title="Pick an Available Slot" active={activeStep === STEP.SCHEDULE} done={activeStep > STEP.SCHEDULE} onClick={() => setActiveStep(STEP.SCHEDULE)} locked={activeStep < STEP.SCHEDULE} />
                <AnimatePresence>
                  {activeStep === STEP.SCHEDULE && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      {slotAlts && (
                        <div style={{ ...noticeStyle('warn'), marginBottom: 20 }}>
                          No gardener is free at {form.scheduled_time} on {form.scheduled_date ? fmtDate(form.scheduled_date) : 'that day'} any more.
                          {(slotAlts.times.length > 0 || slotAlts.dates.length > 0) ? ' These are open:' : ' Please choose another date or time.'}
                          {slotAlts.times.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                              {slotAlts.times.map(t => <button key={t} type="button" onClick={() => pickSlotAlternative({ time: t })} className="btn btn-outline btn-sm">{t} same day</button>)}
                            </div>
                          )}
                          {slotAlts.dates.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                              {slotAlts.dates.map(d => <button key={d} type="button" onClick={() => pickSlotAlternative({ date: d })} className="btn btn-outline btn-sm">{fmtDate(d)}</button>)}
                            </div>
                          )}
                        </div>
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                        <div>
                          <label style={{ display: 'block', fontWeight: 800, marginBottom: 12, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--sage)' }}>1. Select Date</label>
                          <div style={{ position: 'relative' }}>
                            <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 10, paddingLeft: 12, paddingRight: 12, scrollBehavior: 'smooth' }} className="no-scrollbar" id="date-scroller">
                              {Array.from({ length: 30 }).map((_, i) => {
                                const d = new Date(); d.setDate(d.getDate() + i + 1);
                                const ds = ymdLocal(d);
                                const sel = form.scheduled_date === ds;
                                return (
                                  <div key={ds} onClick={() => { setForm(f => ({ ...f, scheduled_date: ds })); setSlotAlts(null); }}
                                    style={{ flexShrink: 0, width: 85, height: 95, borderRadius: 24, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'var(--forest)' : '#fff', color: sel ? '#fff' : 'var(--forest)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: sel ? '0 8px 20px rgba(3,65,26,0.15)' : 'none' }}>
                                    <span style={{ fontSize: '0.65rem', fontWeight: 800, textTransform: 'uppercase', opacity: 0.6, marginBottom: 4 }}>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                                    <span style={{ fontSize: '1.4rem', fontWeight: 900, lineHeight: 1 }}>{d.getDate()}</span>
                                    <span style={{ fontSize: '0.65rem', fontWeight: 700, opacity: 0.5, marginTop: 4 }}>{d.toLocaleDateString('en-US', { month: 'short' })}</span>
                                  </div>
                                );
                              })}
                            </div>
                            <div style={{ position: 'absolute', top: 0, bottom: 0, left: -16, right: -16, pointerEvents: 'none', zIndex: 100 }}>
                              <button onClick={() => document.getElementById('date-scroller')?.scrollBy({ left: -240, behavior: 'smooth' })} className="floating-nav-btn" style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 36, height: 36, background: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IcChevronLeft /></button>
                              <button onClick={() => document.getElementById('date-scroller')?.scrollBy({ left: 240, behavior: 'smooth' })} className="floating-nav-btn" style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 36, height: 36, background: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IcChevronRight /></button>
                            </div>
                          </div>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontWeight: 800, marginBottom: 12, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--sage)' }}>2. Choose Time Slot</label>
                          {loadingSlots && <div style={{ padding: '16px 0', color: 'var(--sage)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}><Spinner size={15} color="var(--sage)" /> Checking availability...</div>}
                          {!loadingSlots && slotsLoaded && blockedMsg && <div style={{ ...noticeStyle('warn'), marginBottom: 12 }}>{blockedMsg}</div>}
                          {!loadingSlots && slotsLoaded && noGardenersInZone && !blockedMsg && (
                            <div style={{ ...noticeStyle('warn'), marginBottom: 12 }}>No gardener is free on this date. Please try another day, or WhatsApp us and we&apos;ll help you find a slot.</div>
                          )}
                          {!noGardenersInZone && !blockedMsg && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                              {TIMES.map(t => {
                                const sel = form.scheduled_time === t;
                                const available = !slotsLoaded || availableSlots.includes(t);
                                return (
                                  <button key={t} disabled={!available} onClick={() => { setForm(f => ({ ...f, scheduled_time: t })); setSlotAlts(null); }}
                                    style={{ padding: '12px 0', borderRadius: 14, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'var(--forest)' : available ? '#fff' : 'var(--bg-muted)', color: sel ? '#fff' : available ? 'var(--sage)' : 'var(--text-faint)', fontWeight: 800, cursor: available ? 'pointer' : 'not-allowed' }}>{t}</button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                      <button onClick={() => setActiveStep(STEP.REVIEW)} disabled={!form.scheduled_date || loadingSlots || noGardenersInZone || !availableSlots.includes(form.scheduled_time)} className="btn btn-primary" style={{ ...primaryBtn, marginTop: 32 }}>Review &amp; Confirm</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* STEP 6: REVIEW & PAY */}
              <div style={stepBox(STEP.REVIEW)}>
                <StepHeader num={6} title="Review & Pay" active={activeStep === STEP.REVIEW} done={false} onClick={() => setActiveStep(STEP.REVIEW)} locked={activeStep < STEP.REVIEW} />
                <AnimatePresence>
                  {activeStep === STEP.REVIEW && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={stepBody}>
                      <div style={{ background: 'var(--bg-elevated)', borderRadius: 24, padding: '24px', display: 'flex', flexDirection: 'column', marginBottom: 24 }}>
                        <div style={{ display: 'grid', gap: 12, marginBottom: 20 }}>
                          <div style={rowStyle}><span style={labelStyle}>Service</span><span style={valueStyle}>{serviceLabel}</span></div>
                          <div style={rowStyle}><span style={labelStyle}>Address</span><span style={{ ...valueStyle, whiteSpace: 'normal', textAlign: 'right', fontSize: '0.85rem' }}>{form.address}</span></div>
                          <div style={rowStyle}><span style={labelStyle}>Slot</span><span style={valueStyle}>{form.scheduled_date ? fmtDate(form.scheduled_date) : '—'} @ {form.scheduled_time}</span></div>
                        </div>

                        {!quote && quoting && <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--sage)', fontWeight: 600 }}><Spinner size={15} color="var(--sage)" /> Getting your price…</div>}
                        {quoteError && <div style={{ ...noticeStyle('err'), marginBottom: 12 }}>{quoteError.message}</div>}

                        {quote && (
                          <div style={{ opacity: quoteStale ? 0.55 : 1, transition: 'opacity 0.2s' }}>
                            <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {quote.lines.map((l, i) => (
                                <div key={`${l.kind}-${l.ref}-${i}`} style={rowStyle}>
                                  <span style={{ ...labelStyle, fontWeight: 600 }}>
                                    {l.description}{l.qty > 1 ? ` × ${l.qty}` : ''}
                                    {l.kind === 'product' && <span style={{ display: 'block', fontSize: '0.7rem', opacity: 0.8 }}>Store item</span>}
                                  </span>
                                  <span style={valueStyle}>{inr(l.gross)}</span>
                                </div>
                              ))}
                              <div style={{ ...rowStyle, borderTop: '1px dashed var(--border)', paddingTop: 10 }}>
                                <span style={labelStyle}>Subtotal (before GST)</span><span style={valueStyle}>{inr(quote.subtotal)}</span>
                              </div>
                            </div>

                            {/* Coupon: validated by the quote, taken off before GST */}
                            <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 16, marginTop: 12, marginBottom: 12 }}>
                              <div style={{ color: 'var(--sage)', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Have a coupon?</div>
                              {quote.coupon_code ? (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'rgba(22,163,74,0.08)', border: '1px dashed rgba(22,163,74,0.5)', borderRadius: 12 }}>
                                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#16a34a' }}>🎟️ {quote.coupon_code} applied — you save {inr(quote.discount_amount)} before GST</div>
                                  <button onClick={removeCoupon} aria-label="Remove coupon" style={{ background: 'none', border: 'none', color: 'var(--text-2)', fontSize: '1rem', fontWeight: 700, cursor: 'pointer' }}>✕</button>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <input value={couponInput} onChange={e => { setCouponInput(e.target.value.toUpperCase()); setCouponMsg(''); }} onKeyDown={e => { if (e.key === 'Enter') applyCoupon(); }} placeholder="COUPON CODE"
                                    style={{ flex: 1, minWidth: 0, padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', outline: 'none', color: 'var(--forest)', background: '#fff' }} />
                                  <button onClick={() => applyCoupon()} disabled={!couponInput.trim() || (!!couponCode && quoteStale)}
                                    style={{ padding: '0 20px', borderRadius: 12, border: '1.5px solid var(--forest)', background: 'var(--forest)', color: '#fff', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', opacity: !couponInput.trim() ? 0.6 : 1 }}>
                                    {couponCode && quoteStale ? '…' : 'Apply'}
                                  </button>
                                </div>
                              )}
                              {couponMsg && <div style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600, marginTop: 6 }}>{couponMsg}</div>}
                              {!quote.coupon_code && availableCoupons.length > 0 && (
                                <div style={{ marginTop: 14 }}>
                                  <CouponList coupons={availableCoupons} onApply={code => applyCoupon(code)} busy={!!couponCode && quoteStale}
                                    eligibleTitle="Eligible for this booking" emptyText="No coupons eligible for this booking yet" mutedSurface="#fff" />
                                </div>
                              )}
                            </div>

                            <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {quote.discount_amount > 0 && (
                                <>
                                  <div style={rowStyle}><span style={{ ...labelStyle, color: '#16a34a' }}>Coupon discount{quote.coupon_code ? ` (${quote.coupon_code})` : ''}</span><span style={{ ...valueStyle, color: '#16a34a' }}>−{inr(quote.discount_amount)}</span></div>
                                  <div style={rowStyle}><span style={labelStyle}>Taxable value</span><span style={valueStyle}>{inr(quote.taxable_total)}</span></div>
                                </>
                              )}
                              {quote.gst_breakup.map(g => (
                                <div key={g.rate} style={rowStyle}>
                                  <span style={labelStyle}>GST {g.rate}% <span style={{ fontWeight: 500, fontSize: '0.75rem' }}>on {inr(g.taxable)}</span></span>
                                  <span style={valueStyle}>+{inr(g.amount)}</span>
                                </div>
                              ))}
                            </div>
                            <div style={{ borderTop: '1.5px dashed var(--border)', paddingTop: 20, marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                              <span style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--forest)' }}>Total Amount</span>
                              <span style={{ fontWeight: 700, color: 'var(--forest)', fontSize: '1.9rem', fontFamily: 'var(--font-display)' }}>{inr(quote.total)}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div style={{ marginBottom: 16 }}>
                        <label style={fieldLabel}>INSTRUCTIONS FOR THE GARDENER (OPTIONAL)</label>
                        <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value.slice(0, 500) }))} rows={2} placeholder="e.g. Ring the bell twice; plants are on the terrace"
                          style={{ ...inputStyle, fontWeight: 500, resize: 'vertical', fontFamily: 'inherit' }} />
                      </div>

                      <WalletPayToggle checked={useWallet} onChange={setUseWallet} total={quote?.total ?? 0} />
                      <button onClick={handleAddToCart} disabled={!quote || quoteStale} className="btn"
                        style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', borderRadius: 10, border: '1.2px solid var(--forest)', color: 'var(--forest)', fontWeight: 500, background: '#fff', fontSize: '0.8rem', marginBottom: 12 }}>
                        Add to Cart
                      </button>
                      <button onClick={handleFinish} disabled={submitting || !quote || quoteStale || !!quoteError} className="btn btn-primary"
                        style={{ ...primaryBtn, boxShadow: 'var(--sh-sm)', color: '#fff', fontWeight: 600 }}>
                        {submitting ? <><Spinner size={16} color="#fff" /> Initiating Payment...</> : quote ? `Pay ${inr(quote.total)}` : 'Pay'}
                      </button>
                      <p style={{ textAlign: 'center', marginTop: 16, fontSize: '0.8rem', color: 'var(--sage)', fontWeight: 700 }}>Your booking is confirmed once payment succeeds.</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

            </div>
          </div>
        </main>

        <AnimatePresence>
          {svcInfoOpen && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSvcInfoOpen(false)}
              style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(2,26,9,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
              <motion.div initial={{ y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 24, scale: 0.98 }} onClick={e => e.stopPropagation()}
                role="dialog" aria-modal="true" aria-label="Service details and FAQs" className="custom-scroll"
                style={{ background: '#fff', borderRadius: 24, maxWidth: 680, width: '100%', maxHeight: '85vh', overflowY: 'auto', boxShadow: 'var(--sh-lg)', position: 'relative' }}>
                <div style={{ position: 'sticky', top: 0, zIndex: 2, background: '#fff', borderBottom: '1px solid var(--border)', padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: '24px 24px 0 0' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 2 }}>Service details</div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--forest)' }}>{svcInfo?.name || serviceLabel}</h3>
                  </div>
                  <button onClick={() => setSvcInfoOpen(false)} aria-label="Close" style={{ background: 'var(--bg-elevated)', border: 'none', borderRadius: 12, width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--forest)', flexShrink: 0 }}><IcX /></button>
                </div>
                <div style={{ padding: '20px 24px 24px' }}>
                  {svcInfoLoading && <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '24px 0', color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem' }}><Spinner size={16} color="var(--sage)" /> Loading service details…</div>}
                  {!svcInfoLoading && svcInfo && <ServiceDetailContent service={svcInfo} />}
                  {!svcInfoLoading && !svcInfo && (
                    <p style={{ color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem', padding: '16px 0' }}>
                      Couldn&apos;t load the details right now. You can also view them on the <a href={`/services/${svcInfoSlug}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--forest)', fontWeight: 700 }}>service page</a>.
                    </p>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AddressPicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          initialLat={form.lat || globalLat}
          initialLng={form.lng || globalLng}
          title={addressMode === 'other' ? 'Pick service location' : 'Confirm your location'}
          onConfirm={(p) => {
            setForm(f => ({ ...f, lat: p.lat, lng: p.lng, address: p.address }));
            if (p.zone) { setZone(p.zone); setGlobalZone(p.zone); }
            setCoords(p.lat, p.lng, p.address);
            setAddrFields(prev => ({
              ...prev,
              city: prev.city || p.city || '',
              pincode: prev.pincode || p.pincode || '',
              state: prev.state && prev.state !== 'Uttar Pradesh' ? prev.state : (p.state || prev.state),
            }));
            toast.success('Location set!');
          }}
        />

        <style jsx>{`
          .custom-scroll::-webkit-scrollbar { width: 4px; height: 4px; }
          .custom-scroll::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 10px; }
          .no-scrollbar::-webkit-scrollbar { display: none; }
          .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>
      </div>
    </>
  );
}

export default function BookPage() {
  return (<Suspense fallback={null}><BookFlow /></Suspense>);
}
