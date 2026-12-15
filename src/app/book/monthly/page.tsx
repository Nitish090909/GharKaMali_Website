'use client';
// Monthly plant-care booking — the 3-step matrix flow.
//   1. How many plants?            (tiers from GET /monthly-plans/options)
//   2. Visits & preferred weekday  (frequencies allowed for that quantity)
//   3. Review & pay                (POST /monthly-plans/quote — the server is
//                                   the pricing authority; we only display it)
// Checkout: POST /monthly-plans/subscribe (pending) → Razorpay → verify →
// backend activates the subscription and auto-creates the visit bookings.
import { useState, useEffect, useMemo, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '@/components/Navbar';
import StateSelect from '@/components/StateSelect';
import Spinner from '@/components/Spinner';
import WalletPayToggle from '@/components/WalletPayToggle';
import { useAuth } from '@/store/auth';
import { useLocation } from '@/store/location';
import { getMonthlyOptions, quoteMonthlyPlan, subscribeMonthlyPlan, MonthlyOptions, MonthlyQuote } from '@/lib/api';
import { payWithRazorpay } from '@/lib/razorpay';
import { v, firstError, sanitize } from '@/lib/validators';
const AddressPicker = dynamic(() => import('@/components/AddressPicker'), { ssr: false });

const WEEKDAYS = [
  { key: 'mon', label: 'Mon' }, { key: 'tue', label: 'Tue' }, { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' }, { key: 'fri', label: 'Fri' }, { key: 'sat', label: 'Sat' }, { key: 'sun', label: 'Sun' },
];
const isWeekendKey = (k: string) => k === 'sat' || k === 'sun';

const inr = (n: number) => Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
const isWeekendDate = (iso: string) => {
  const dow = new Date(`${iso}T00:00:00`).getDay();
  return dow === 0 || dow === 6;
};

const IcCheck = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12" /></svg>;
const IcPin = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>;

function StepHeader({ num, title, active, done, onClick, locked }: { num: number; title: string; active: boolean; done: boolean; onClick: () => void; locked: boolean }) {
  return (
    <div
      onClick={!locked ? onClick : undefined}
      style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '24px 0', cursor: locked ? 'default' : 'pointer', borderBottom: active ? 'none' : '1px solid var(--border-gold)', opacity: locked ? 0.3 : 1, transition: 'all 0.4s var(--ease)' }}
    >
      <div style={{ width: 30, height: 30, borderRadius: '50%', background: done ? 'var(--forest)' : active ? 'var(--forest-mid)' : 'var(--bg-elevated)', color: done || active ? '#fff' : 'var(--forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: '0.8rem', boxShadow: active ? '0 0 20px rgba(3,65,26,0.25)' : 'none', transition: 'all 0.3s', flexShrink: 0 }}>
        {done ? <IcCheck /> : num}
      </div>
      <h3 style={{ fontSize: 'clamp(0.95rem, 3.5vw, 1.2rem)', fontWeight: 600, color: 'var(--forest)', margin: 0, letterSpacing: '-0.01em' }}>{title}</h3>
      {done && !active && <span style={{ marginLeft: 'auto', fontSize: '0.75rem', fontWeight: 500, color: 'var(--sage)', textTransform: 'uppercase' }}>Change</span>}
    </div>
  );
}

const stepCard = (active: boolean, locked: boolean): CSSProperties => ({
  background: '#fff', borderRadius: 32, padding: active ? '40px' : '0 40px',
  border: active ? '2px solid var(--forest)' : '1px solid var(--border)',
  boxShadow: active ? '0 8px 40px rgba(3,65,26,0.12)' : 'none', overflow: 'hidden',
  filter: locked ? 'blur(4px)' : 'none', pointerEvents: locked ? 'none' : 'auto',
});

export default function MonthlyBookPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { zone: globalZone, lat: globalLat, lng: globalLng, setCoords, setZone: setGlobalZone } = useLocation();

  const [activeStep, setActiveStep] = useState(0);
  const [plants, setPlants] = useState<number>(0);
  const [visits, setVisits] = useState<number>(0);
  const [weekdays, setWeekdays] = useState<string[]>([]);
  const tomorrow = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }, []);
  const [startDate, setStartDate] = useState<string>(tomorrow);
  const [coupon, setCoupon] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);

  // Service address (review step) — same AddressPicker + zone pattern as /book.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [zone, setZone] = useState<any>(globalZone);
  const [addr, setAddr] = useState({ address: '', lat: 0, lng: 0 });
  const [addrFields, setAddrFields] = useState({ roomNo: '', building: '', area: '', city: '', state: 'Uttar Pradesh', pincode: '' });
  const [useWallet, setUseWallet] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { if (globalZone && !zone) setZone(globalZone); }, [globalZone, zone]);
  useEffect(() => {
    if (globalLat && globalLng && addr.lat === 0 && addr.lng === 0) {
      setAddr(a => ({ ...a, lat: globalLat, lng: globalLng }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalLat, globalLng]);

  // ── Options: the plants × visits matrix (server-defined, never hardcoded) ──
  const { data: options, isLoading: optionsLoading, isError: optionsError } = useQuery<MonthlyOptions>({
    queryKey: ['monthly-options'],
    queryFn: getMonthlyOptions,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const tiers = options?.tiers ?? [];
  const tier = tiers.find(t => t.plants === plants);

  // Keep the selection valid when the tier changes (e.g. 50 plants has no
  // 2-visit option): drop a frequency the new tier doesn't offer.
  useEffect(() => {
    if (tier && visits && !tier.visit_options.includes(visits)) setVisits(0);
  }, [tier, visits]);
  // 2/3/4 visits take one weekday; the 8-visit plan takes two different ones.
  const neededDays = visits === 8 ? 2 : 1;
  useEffect(() => {
    setWeekdays(w => (w.length > neededDays ? w.slice(0, neededDays) : w));
  }, [neededDays]);

  const toggleWeekday = (key: string) => {
    setWeekdays(w => {
      if (w.includes(key)) return w.filter(x => x !== key);
      if (neededDays === 1) return [key];
      return w.length < 2 ? [...w, key] : [w[1], key];
    });
  };

  const selectionValid = !!tier && !!visits && weekdays.length === neededDays && !!startDate;

  // ── Quote: the server computes dates, surcharge, GST and total ─────────────
  const weekdayKey = weekdays.join(',');
  const { data: quote, isFetching: quoting, error: quoteError } = useQuery<MonthlyQuote>({
    queryKey: ['monthly-quote', plants, visits, weekdayKey, startDate, coupon],
    queryFn: () => quoteMonthlyPlan({
      plants, visits, weekdays, start_date: startDate,
      ...(coupon ? { coupon_code: coupon } : {}),
    }),
    enabled: selectionValid,
    staleTime: 30_000,
    retry: 1,
  });

  // A quote that fails WITH a coupon applied usually means the coupon just
  // became invalid — drop it and re-quote clean instead of blocking checkout.
  useEffect(() => {
    if (quoteError && coupon) {
      toast.error((quoteError as any)?.message || 'Coupon could not be applied');
      setCoupon('');
      setCouponInput('');
    }
  }, [quoteError, coupon]);

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) { setCouponMsg('Enter a coupon code'); return; }
    if (!selectionValid) { setCouponMsg('Complete your plan selection first'); return; }
    setCouponLoading(true); setCouponMsg('');
    try {
      await quoteMonthlyPlan({ plants, visits, weekdays, start_date: startDate, coupon_code: code });
      setCoupon(code);
      toast.success(`Coupon ${code} applied`);
    } catch (e: any) {
      setCoupon('');
      setCouponMsg(e?.message || 'Invalid coupon code');
    } finally { setCouponLoading(false); }
  };

  const updateAddr = (patch: Partial<typeof addrFields>) => setAddrFields(f => ({ ...f, ...patch }));

  // ── Checkout: subscribe (pending) → Razorpay → backend activates ───────────
  const handlePay = async () => {
    if (!quote) return;
    if (!isAuthenticated) {
      toast('Please log in to complete your booking', { icon: '🔐' });
      router.push('/login?next=/book/monthly');
      return;
    }
    if (addr.lat === 0 || addr.lng === 0) { toast.error('Please pin your service location first'); setPickerOpen(true); return; }
    if (!zone) { toast.error('Selected location is not serviceable'); return; }
    const err = firstError([
      v.addressLine(addrFields.roomNo,   { field: 'flat/room number', min: 1, max: 10 }),
      v.addressLine(addrFields.building, { field: 'building',         min: 2, max: 60 }),
      v.addressLine(addrFields.area,     { field: 'area/landmark',    min: 2, max: 80 }),
      v.city(addrFields.city),
      v.pincode(addrFields.pincode),
    ]);
    if (err) { toast.error(err); return; }

    setSubmitting(true);
    try {
      const fullAddress = [addrFields.roomNo, addrFields.building, addrFields.area, addrFields.city, addrFields.state, addrFields.pincode].filter(Boolean).join(', ') || addr.address;
      const res = await subscribeMonthlyPlan({
        plants, visits, weekdays, start_date: startDate,
        ...(coupon ? { coupon_code: coupon } : {}),
        geofence_id: zone?.id ?? null,
        service_address: fullAddress,
        service_latitude: addr.lat,
        service_longitude: addr.lng,
        flat_no: addrFields.roomNo, building: addrFields.building, area: addrFields.area,
        city: addrFields.city, state: addrFields.state, pincode: addrFields.pincode,
        payment_method: 'razorpay',
      });
      const pay = await payWithRazorpay({ type: 'subscription', subscription_id: res.subscription.id, use_wallet: useWallet });
      if (pay.ok) {
        toast.success('Monthly plan activated!');
        router.push('/subscriptions');
      } else {
        // On cancel/failure the backend has voided the unpaid subscription.
        toast(pay.cancelled ? 'Payment cancelled — plan not placed.' : (pay.message || 'Payment failed'), { icon: '⚠️' });
        setSubmitting(false);
      }
    } catch (e: any) {
      toast.error(e?.message || 'Could not set up your plan. Please try again.');
      setSubmitting(false);
    }
  };

  const chip = (sel: boolean): CSSProperties => ({
    padding: '10px 16px', borderRadius: 99, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`,
    background: sel ? 'var(--forest)' : '#fff', color: sel ? '#fff' : 'var(--forest)',
    fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer', transition: 'all 0.2s',
  });

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(165deg, #eef6ee 0%, #f5f9f4 55%, #ecf2e9 100%)', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <Navbar />
      <main style={{ flex: 1, padding: 'calc(var(--nav-h) + 24px) 16px 100px', zIndex: 10 }}>
        <div className="container" style={{ maxWidth: 800, margin: '0 auto', padding: 0 }}>

          <div style={{ textAlign: 'center', marginBottom: 40, padding: '0 10px' }}>
            <h1 style={{ fontSize: 'clamp(1.8rem, 5vw, 2.5rem)', fontWeight: 700, color: 'var(--forest)', marginBottom: 8, letterSpacing: '-0.02em' }}>
              Monthly Plant Care
            </h1>
            <p style={{ color: 'var(--sage)', fontWeight: 400, fontSize: '0.95rem', lineHeight: 1.5 }}>
              Pick your plants, choose your visits — we handle the rest, every month.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* ── STEP 1: HOW MANY PLANTS ─────────────────────────────────── */}
            <div style={stepCard(activeStep === 0, false)}>
              <StepHeader num={1} title="How Many Plants?" active={activeStep === 0} done={activeStep > 0} onClick={() => setActiveStep(0)} locked={false} />
              <AnimatePresence>
                {activeStep === 0 && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ paddingBottom: 40, borderTop: '1px solid var(--border-gold)', paddingTop: 32 }}>
                    {optionsLoading && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 0', color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Spinner size={16} color="var(--sage)" /> Loading plans…
                      </div>
                    )}
                    {optionsError && (
                      <div style={{ background: 'rgba(220,38,38,0.06)', color: '#7f1d1d', borderRadius: 12, padding: '12px 16px', fontSize: '0.85rem', fontWeight: 600 }}>
                        We couldn&apos;t load the monthly plans right now. Please refresh or try again shortly.
                      </div>
                    )}
                    {!optionsLoading && !optionsError && (
                      <>
                        <p style={{ color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem', marginBottom: 20, lineHeight: 1.6 }}>
                          Choose the number of plants we&apos;ll care for. Every plan includes free vermicompost each month.
                        </p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12, marginBottom: 28 }}>
                          {tiers.map(t => {
                            const sel = plants === t.plants;
                            const fromPrice = Math.min(...Object.values(t.prices).map(Number));
                            return (
                              <div key={t.plants} onClick={() => setPlants(t.plants)}
                                style={{ padding: '18px 14px', borderRadius: 20, border: `2.5px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, cursor: 'pointer', background: sel ? 'rgba(3,65,26,0.04)' : '#fff', transition: 'all 0.25s', textAlign: 'center' }}>
                                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--forest)', lineHeight: 1 }}>{t.plants}</div>
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '4px 0 8px' }}>plants</div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--forest)' }}>from ₹{inr(fromPrice)}<span style={{ fontSize: '0.68rem', opacity: 0.6 }}>/mo</span></div>
                                {t.compost_kg > 0 && (
                                  <div style={{ marginTop: 8, display: 'inline-block', fontSize: '0.66rem', fontWeight: 800, color: 'var(--forest)', background: 'rgba(3,65,26,0.07)', padding: '4px 9px', borderRadius: 99 }}>
                                    🌿 {t.compost_kg} kg compost
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <button onClick={() => setActiveStep(1)} disabled={!tier} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px 20px', borderRadius: 10, fontWeight: 500, fontSize: '0.85rem' }}>
                          Next: Visits &amp; Schedule
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ── STEP 2: VISITS & WEEKDAY(S) ─────────────────────────────── */}
            <div style={stepCard(activeStep === 1, activeStep < 1)}>
              <StepHeader num={2} title="Visits & Preferred Day" active={activeStep === 1} done={activeStep > 1} onClick={() => setActiveStep(1)} locked={activeStep < 1} />
              <AnimatePresence>
                {activeStep === 1 && tier && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ paddingBottom: 40, borderTop: '1px solid var(--border-gold)', paddingTop: 32 }}>

                    <label style={{ display: 'block', fontWeight: 800, marginBottom: 12, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--sage)' }}>1. Visits per month</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginBottom: 28 }}>
                      {tier.visit_options.map(vs => {
                        const sel = visits === vs;
                        return (
                          <div key={vs} onClick={() => setVisits(vs)}
                            style={{ padding: '16px 12px', borderRadius: 18, border: `2.5px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, cursor: 'pointer', background: sel ? 'rgba(3,65,26,0.04)' : '#fff', transition: 'all 0.25s', textAlign: 'center' }}>
                            <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--forest)' }}>{vs} visits</div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sage)', marginBottom: 6 }}>
                              {vs === 2 ? 'every ~15 days' : vs === 8 ? 'twice a week' : vs === 4 ? 'every week' : '3 weeks in a row'}
                            </div>
                            <div style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.9rem' }}>₹{inr(Number(tier.prices[String(vs)] ?? tier.prices[vs]))}<span style={{ fontSize: '0.68rem', opacity: 0.6 }}>/mo</span></div>
                          </div>
                        );
                      })}
                    </div>

                    {visits > 0 && (
                      <>
                        <label style={{ display: 'block', fontWeight: 800, marginBottom: 12, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--sage)' }}>
                          2. {visits === 8 ? 'Pick two different weekdays' : 'Pick your preferred weekday'}
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                          {WEEKDAYS.map(w => (
                            <button key={w.key} type="button" onClick={() => toggleWeekday(w.key)} style={chip(weekdays.includes(w.key))}>
                              {w.label}
                            </button>
                          ))}
                        </div>
                        {options && weekdays.some(isWeekendKey) ? (
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#7a5c00', background: '#fff8e1', border: '1.5px solid #f5c842', borderRadius: 12, padding: '10px 14px', marginBottom: 24 }}>
                            Weekend visits (Sat/Sun) add ₹{inr(options.weekend_surcharge)} per visit.
                          </div>
                        ) : options ? (
                          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', marginBottom: 24 }}>
                            Tip: Sat/Sun visits carry a ₹{inr(options.weekend_surcharge)}/visit weekend charge.
                          </div>
                        ) : <div style={{ marginBottom: 24 }} />}

                        <label style={{ display: 'block', fontWeight: 800, marginBottom: 12, fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--sage)' }}>3. Start from</label>
                        <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 10 }} className="no-scrollbar">
                          {Array.from({ length: 21 }).map((_, i) => {
                            const d = new Date(); d.setDate(d.getDate() + i + 1);
                            const ds = d.toISOString().split('T')[0];
                            const sel = startDate === ds;
                            return (
                              <div key={ds} onClick={() => setStartDate(ds)}
                                style={{ flexShrink: 0, width: 78, height: 88, borderRadius: 20, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'var(--forest)' : '#fff', color: sel ? '#fff' : 'var(--forest)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}>
                                <span style={{ fontSize: '0.62rem', fontWeight: 800, textTransform: 'uppercase', opacity: 0.6, marginBottom: 3 }}>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                                <span style={{ fontSize: '1.3rem', fontWeight: 900, lineHeight: 1 }}>{d.getDate()}</span>
                                <span style={{ fontSize: '0.62rem', fontWeight: 700, opacity: 0.5, marginTop: 3 }}>{d.toLocaleDateString('en-US', { month: 'short' })}</span>
                              </div>
                            );
                          })}
                        </div>
                        <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage)', margin: '8px 0 24px' }}>
                          Your first visit lands on the first {weekdays.length ? weekdays.map(w => WEEKDAYS.find(x => x.key === w)?.label).join(' / ') : 'chosen day'} on or after this date.
                        </p>
                      </>
                    )}

                    <button onClick={() => setActiveStep(2)} disabled={!selectionValid} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px 20px', borderRadius: 10, fontWeight: 500, fontSize: '0.85rem' }}>
                      Next: Review &amp; Pay
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ── STEP 3: REVIEW & PAY ────────────────────────────────────── */}
            <div style={stepCard(activeStep === 2, activeStep < 2)}>
              <StepHeader num={3} title="Review & Confirm" active={activeStep === 2} done={false} onClick={() => setActiveStep(2)} locked={activeStep < 2} />
              <AnimatePresence>
                {activeStep === 2 && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ paddingBottom: 40, borderTop: '1px solid var(--border-gold)', paddingTop: 32 }}>

                    {quoting && !quote && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 0', color: 'var(--sage)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Spinner size={16} color="var(--sage)" /> Calculating your price…
                      </div>
                    )}
                    {!!quoteError && !coupon && (
                      <div style={{ background: 'rgba(220,38,38,0.06)', color: '#7f1d1d', borderRadius: 12, padding: '12px 16px', fontSize: '0.85rem', fontWeight: 600, marginBottom: 16 }}>
                        {(quoteError as any)?.message || 'We couldn’t price this selection. Please adjust it and try again.'}
                      </div>
                    )}

                    {quote && (
                      <>
                        {/* Planned visit dates — straight from the server schedule */}
                        <div style={{ marginBottom: 20 }}>
                          <div style={{ color: 'var(--sage)', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>
                            Your {quote.visit_dates.length} planned visits
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {quote.visit_dates.map(d => {
                              const we = isWeekendDate(d);
                              return (
                                <span key={d} style={{ padding: '7px 12px', borderRadius: 99, fontSize: '0.78rem', fontWeight: 700, background: we ? '#fff8e1' : 'var(--bg-elevated)', border: `1.5px solid ${we ? '#f5c842' : 'var(--border)'}`, color: we ? '#7a5c00' : 'var(--forest)' }}>
                                  {fmtDate(d)}{we ? ' · weekend' : ''}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {/* Price summary — every number comes from the server quote */}
                        <div style={{ background: 'var(--bg-elevated)', borderRadius: 24, padding: 24, marginBottom: 24, opacity: quoting ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                          <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: 'var(--sage)', fontWeight: 700, fontSize: '0.9rem' }}>Monthly care · {quote.plants} plants × {quote.visits} visits</span>
                              <span style={{ fontWeight: 800, color: 'var(--forest)' }}>₹{inr(quote.base_price)}</span>
                            </div>
                            {quote.compost_kg > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--sage)', fontWeight: 700, fontSize: '0.9rem' }}>Vermicompost · {quote.compost_kg} kg/month</span>
                                <span style={{ fontWeight: 800, color: '#16a34a' }}>Free</span>
                              </div>
                            )}
                            {quote.weekend_visits > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--sage)', fontWeight: 700, fontSize: '0.9rem' }}>Weekend surcharge · {quote.weekend_visits} visit{quote.weekend_visits > 1 ? 's' : ''} × ₹{inr(quote.weekend_surcharge_per_visit)}</span>
                                <span style={{ fontWeight: 800, color: 'var(--forest)' }}>+₹{inr(quote.weekend_surcharge)}</span>
                              </div>
                            )}
                            {quote.discount > 0 && quote.coupon && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '0.9rem' }}>Discount ({quote.coupon.code})</span>
                                <span style={{ fontWeight: 800, color: '#16a34a' }}>−₹{inr(quote.discount)}</span>
                              </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: 'var(--sage)', fontWeight: 700, fontSize: '0.9rem' }}>GST ({Math.round(quote.gst_rate * 100)}%)</span>
                              <span style={{ fontWeight: 800, color: 'var(--forest)' }}>+₹{inr(quote.gst)}</span>
                            </div>
                          </div>
                          <div style={{ borderTop: '1.5px dashed var(--border)', paddingTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--forest)' }}>Total / month</span>
                            <span style={{ fontWeight: 700, color: 'var(--forest)', fontSize: '1.8rem', fontFamily: 'var(--font-display)' }}>₹{inr(quote.total)}</span>
                          </div>
                        </div>

                        {/* Coupon */}
                        <div style={{ marginBottom: 24 }}>
                          <div style={{ color: 'var(--sage)', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Have a coupon?</div>
                          {coupon ? (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'rgba(22,163,74,0.08)', border: '1px dashed rgba(22,163,74,0.5)', borderRadius: 12 }}>
                              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#16a34a' }}>🎟️ {coupon} applied</div>
                              <button onClick={() => { setCoupon(''); setCouponInput(''); setCouponMsg(''); }} aria-label="Remove coupon" style={{ background: 'none', border: 'none', color: 'var(--text-2)', fontSize: '1rem', fontWeight: 700, cursor: 'pointer', lineHeight: 1 }}>✕</button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: 8 }}>
                              <input value={couponInput} onChange={e => { setCouponInput(e.target.value.toUpperCase()); setCouponMsg(''); }}
                                onKeyDown={e => { if (e.key === 'Enter') applyCoupon(); }} placeholder="COUPON CODE"
                                style={{ flex: 1, minWidth: 0, padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', outline: 'none', color: 'var(--forest)', background: '#fff' }} />
                              <button onClick={applyCoupon} disabled={couponLoading || !couponInput.trim()}
                                style={{ padding: '0 20px', borderRadius: 12, border: '1.5px solid var(--forest)', background: 'var(--forest)', color: '#fff', fontWeight: 800, fontSize: '0.82rem', cursor: couponLoading || !couponInput.trim() ? 'not-allowed' : 'pointer', opacity: couponLoading || !couponInput.trim() ? 0.6 : 1 }}>
                                {couponLoading ? '…' : 'Apply'}
                              </button>
                            </div>
                          )}
                          {couponMsg && <div style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600, marginTop: 6 }}>{couponMsg}</div>}
                        </div>

                        {/* Service address */}
                        <div style={{ marginBottom: 24 }}>
                          <div style={{ color: 'var(--sage)', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Service address</div>
                          {addr.lat !== 0 && addr.lng !== 0 ? (
                            <div style={{ padding: '14px 16px', background: 'var(--bg-elevated)', border: '1px dashed var(--forest-mid)', borderRadius: 14, display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--forest)', lineHeight: 1.45 }}>
                                  {addr.address || `${addr.lat.toFixed(5)}, ${addr.lng.toFixed(5)}`}
                                </div>
                                {zone?.name && <div style={{ fontSize: '0.72rem', color: 'var(--forest-mid)', fontWeight: 700, marginTop: 4 }}>✓ {zone.name}</div>}
                              </div>
                              <button type="button" onClick={() => setPickerOpen(true)} style={{ padding: '6px 12px', borderRadius: 10, border: '1.5px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', flexShrink: 0 }}>Change</button>
                            </div>
                          ) : (
                            <button type="button" onClick={() => setPickerOpen(true)} className="btn btn-forest" style={{ width: '100%', justifyContent: 'center', padding: '13px', borderRadius: 12, fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                              <IcPin /> Pin your service location
                            </button>
                          )}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <input placeholder="Flat / Room no." value={addrFields.roomNo} maxLength={10} onChange={e => updateAddr({ roomNo: sanitize.addressLine(e.target.value, 10) })} style={{ padding: 13, borderRadius: 12, border: '1.5px solid var(--border)', fontWeight: 600, fontSize: '0.85rem' }} />
                            <input placeholder="Building / Society" value={addrFields.building} maxLength={60} onChange={e => updateAddr({ building: sanitize.addressLine(e.target.value, 60) })} style={{ padding: 13, borderRadius: 12, border: '1.5px solid var(--border)', fontWeight: 600, fontSize: '0.85rem' }} />
                            <input placeholder="Area / Landmark" value={addrFields.area} maxLength={80} onChange={e => updateAddr({ area: sanitize.addressLine(e.target.value, 80) })} style={{ gridColumn: '1 / -1', padding: 13, borderRadius: 12, border: '1.5px solid var(--border)', fontWeight: 600, fontSize: '0.85rem' }} />
                            <input placeholder="City" value={addrFields.city} maxLength={40} onChange={e => updateAddr({ city: sanitize.city(e.target.value) })} style={{ padding: 13, borderRadius: 12, border: '1.5px solid var(--border)', fontWeight: 600, fontSize: '0.85rem' }} />
                            <StateSelect value={addrFields.state} onChange={s => updateAddr({ state: s })} inputStyle={{ padding: 13, borderRadius: 12 }} />
                            <input placeholder="Pincode" inputMode="numeric" maxLength={6} value={addrFields.pincode} onChange={e => updateAddr({ pincode: sanitize.pincode(e.target.value) })} style={{ padding: 13, borderRadius: 12, border: '1.5px solid var(--border)', fontWeight: 600, fontSize: '0.85rem' }} />
                          </div>
                        </div>

                        <WalletPayToggle checked={useWallet} onChange={setUseWallet} total={quote.total} />
                        <button onClick={handlePay} disabled={submitting || quoting} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '13px 20px', borderRadius: 10, fontSize: '0.9rem', boxShadow: 'var(--sh-sm)', color: '#fff', fontWeight: 600, marginTop: 12 }}>
                          {submitting
                            ? <><Spinner size={16} color="#fff" /> Initiating Payment…</>
                            : isAuthenticated ? `Subscribe · ₹${inr(quote.total)}/mo` : `Log In & Subscribe · ₹${inr(quote.total)}/mo`}
                        </button>
                        <p style={{ textAlign: 'center', marginTop: 16, fontSize: '0.8rem', color: 'var(--sage)', fontWeight: 700 }}>100% Secure Checkout Guarantee</p>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>
        </div>
      </main>

      <AddressPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialLat={addr.lat || globalLat}
        initialLng={addr.lng || globalLng}
        title="Pin your service location"
        onConfirm={(p: any) => {
          setAddr({ lat: p.lat, lng: p.lng, address: p.address });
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
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
