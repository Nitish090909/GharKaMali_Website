'use client';
import { useState, useEffect } from 'react';
import { useCart } from '@/store/cart';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { createOrder, validateCoupon, getAvailableCoupons } from '@/lib/api';
import CouponList, { AvailableCoupon } from '@/components/CouponList';
import { payWithRazorpay } from '@/lib/razorpay';
import WalletPayToggle from '@/components/WalletPayToggle';
import { sanitize } from '@/lib/validators';
import StateSelect from '@/components/StateSelect';
import { useAuth } from '@/store/auth';
import { useLocation } from '@/store/location';
import dynamic from 'next/dynamic';
const AddressPicker = dynamic(() => import('./AddressPicker'), { ssr: false });

/* Icons */
const IcX = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>;
const IcTrash = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4h6v2" /></svg>;
const IcCart = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>;
const IcArrow = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>;
const IcLeaf = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>;
const IcCheck = () => <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>;

/* Product icon map */
const PRODUCT_ICONS: Record<string, () => JSX.Element> = {
  tool: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>,
  service: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>,
  default: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>,
};

function getProductIcon(icon: string, type?: string) {
  if (type === 'service') return PRODUCT_ICONS.service;
  return icon && PRODUCT_ICONS[icon] ? PRODUCT_ICONS[icon] : PRODUCT_ICONS.default;
}

type CheckoutStep = 'cart' | 'address' | 'processing' | 'success';

export default function CartDrawer() {
  const { items, isOpen, closeCart, removeItem, updateQty, totalItems, totalPrice, clearCart, pruneExpiredServices, wantsMali } = useCart();
  const { user, updateUser } = useAuth();
  const { lat: storeLat, lng: storeLng, zone: userZone, setCoords } = useLocation();
  const [step, setStep] = useState<CheckoutStep>('cart');
  const [useWallet, setUseWallet] = useState(false);
  const [addrF, setAddrF] = useState({ roomNo: '', building: '', city: '', state: 'Uttar Pradesh', pincode: '' });
  const [address, setAddress] = useState('');
  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLng, setPinLng] = useState<number | null>(null);
  const [mapAddress, setMapAddress] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const buildAddress = (f: typeof addrF) => [f.roomNo, f.building, f.city, f.state, f.pincode].filter(Boolean).join(', ');
  const updateAddrF = (patch: Partial<typeof addrF>) => {
    const next = { ...addrF, ...patch };
    setAddrF(next);
    setAddress(buildAddress(next));
  };
  const [orderNum, setOrderNum] = useState('');
  const [maliBooked, setMaliBooked] = useState<any>(null);

  // GST claim
  const [applyGst, setApplyGst] = useState(false);
  const [gstin, setGstin] = useState('');
  const [bizName, setBizName] = useState('');

  // Discount coupon
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState<AvailableCoupon[]>([]);
  // products only
  const productItemsForGst = items.filter(i => !i.type || i.type === 'product');
  const hasGstableProducts = productItemsForGst.length > 0;
  const gstinValid = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase());
  
  // Multi-Address Support
  const [savedLocs, setSavedLocs] = useState<any[]>([]);
  const [selectedLocId, setSelectedLocId] = useState<number | null>(null);
  const [useSaved, setUseSaved] = useState(false);

  // Drop expired service visits the moment the drawer opens, with an
  // explanation — a past-dated visit can never check out.
  useEffect(() => {
    if (!isOpen) return;
    const n = pruneExpiredServices();
    if (n) toast('An expired visit date was removed from your cart — please pick a new date.', { icon: '🗓️', duration: 5000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && user) {
      const { getMyAddresses } = require('@/lib/api');
      getMyAddresses().then((res: any) => {
        setSavedLocs(res || []);
        if (Array.isArray(res) && res.length > 0) {
          setUseSaved(true);
          const def = res.find((a: any) => a.is_default) || res[0];
          setSelectedLocId(def.id);
        }
      }).catch(console.error);
    }
  }, [isOpen, user]);

  // Pre-fill from the address already entered during plan/booking selection —
  // don't make the customer type it again at checkout.
  useEffect(() => {
    if (step !== 'address') return;
    const serviceWithAddress = items.find(i => i.type === 'service' && i.bookingDetails?.service_address);
    if (!serviceWithAddress?.bookingDetails) return;
    const bd = serviceWithAddress.bookingDetails;
    if (bd.service_address && !address) {
      setAddress(bd.service_address);
      setUseSaved(false);
    }
    if (bd.service_latitude && bd.service_longitude && pinLat == null) {
      setPinLat(bd.service_latitude);
      setPinLng(bd.service_longitude);
      setMapAddress(bd.service_address || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Cart is service-only and already has a full address+pin from the booking flow —
  // nothing left to ask the customer for.
  const hasProducts = items.some(i => !i.type || i.type === 'product');
  const serviceAddressItem = items.find(i => i.type === 'service' && i.bookingDetails?.service_address);
  const addressAlreadyKnown = !hasProducts && !!serviceAddressItem;

  // Product-only subtotal — coupons apply to merchandise, not service bookings.
  const productSubtotal = items
    .filter(i => !i.type || i.type === 'product')
    .reduce((s, i) => s + i.price * i.qty, 0);

  // Load coupons with server-side eligibility + exact savings for the current
  // product subtotal. Re-fetched (debounced) whenever the rounded subtotal
  // changes so the "Save ₹x" figures and eligibility always match the cart.
  const couponSubtotalKey = Math.round(productSubtotal);
  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    const t = setTimeout(() => {
      getAvailableCoupons('products', couponSubtotalKey)
        .then((res: any) => { if (!cancelled) setAvailableCoupons(Array.isArray(res) ? res : []); })
        .catch(() => { if (!cancelled) setAvailableCoupons([]); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [isOpen, user, couponSubtotalKey]);

  // Drop any applied coupon when the product subtotal changes, so a stale
  // discount can't outlive the cart it was validated against.
  useEffect(() => {
    setAppliedCoupon(null);
    setCouponMsg('');
  }, [productSubtotal]);

  if (!isOpen) return null;

  const total = totalItems();
  const price = totalPrice();
  // GST is always charged on products (added on top of the listed price).
  // Service prices in the cart are already GST-inclusive — no extra GST here.
  const productGst = Math.round(items
    .filter(i => !i.type || i.type === 'product')
    .reduce((s, i) => s + i.price * i.qty * (Number(i.gst_rate) || 0) / 100, 0) * 100) / 100;
  const discount = appliedCoupon ? Math.min(appliedCoupon.discount, productSubtotal) : 0;
  const payable = Math.max(0, price + productGst - discount);

  const applyCoupon = async (codeArg?: string) => {
    const code = (codeArg ?? couponInput).trim();
    if (!code) { setCouponMsg('Enter a coupon code'); return; }
    if (productSubtotal <= 0) { setCouponMsg('Add a product to use a coupon'); return; }
    setCouponInput(code.toUpperCase());
    setCouponLoading(true);
    setCouponMsg('');
    try {
      // req() unwraps to the `data` object on success, or returns the
      // { success:false, message } envelope on a (200) validation failure.
      const res: any = await validateCoupon(code, productSubtotal, 'products');
      if (res && res.code && res.discount_amount != null) {
        setAppliedCoupon({ code: res.code, discount: Number(res.discount_amount) || 0 });
        setCouponMsg('');
        toast.success(`Coupon ${res.code} applied`);
      } else {
        setAppliedCoupon(null);
        setCouponMsg(res?.message || 'Invalid coupon code');
      }
    } catch (e: any) {
      setAppliedCoupon(null);
      setCouponMsg(e?.message || 'Could not validate coupon');
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponMsg('');
  };

  const handleCheckout = async () => {
    if (!user) {
      toast.error('Please login to place an order');
      return;
    }

    let finalAddress = address;
    let finalCity = addrF.city;
    let finalPincode = addrF.pincode;
    let finalLat = pinLat || storeLat;
    let finalLng = pinLng || storeLng;

    if (useSaved && selectedLocId) {
      const loc = savedLocs.find(a => a.id === selectedLocId);
      if (loc) {
        finalAddress = [loc.flat_no, loc.building, loc.area, loc.city, loc.state, loc.pincode].filter(Boolean).join(', ');
        finalCity = loc.city;
        finalPincode = loc.pincode;
        finalLat = parseFloat(loc.latitude);
        finalLng = parseFloat(loc.longitude);
      }
    } else if (addressAlreadyKnown && serviceAddressItem?.bookingDetails) {
      // Address + pin were already captured during plan/booking selection — reuse them as-is.
      finalAddress = serviceAddressItem.bookingDetails.service_address || finalAddress;
      finalLat = serviceAddressItem.bookingDetails.service_latitude || finalLat;
      finalLng = serviceAddressItem.bookingDetails.service_longitude || finalLng;
    } else {
      const { v, firstError } = await import('@/lib/validators');
      const err = firstError([
        v.addressLine(addrF.roomNo,   { field: 'flat/room number', min: 1, max: 10 }),
        v.addressLine(addrF.building, { field: 'building',         min: 2, max: 60 }),
        v.city(addrF.city),
        v.pincode(addrF.pincode),
      ]);
      if (err) { toast.error(err); return; }
    }

    setStep('processing');

    try {
      const productItems = items.filter(i => !i.type || i.type === 'product');
      const serviceItems = items.filter(i => i.type === 'service');

      let orderResponse: any = null;
      let bookingResponses: any[] = [];
      // Everything in the cart is paid together in ONE Razorpay transaction.
      const fulfill: { type: 'order' | 'booking' | 'subscription'; id: number }[] = [];

      // 1. Process Shop Order if products exist
      if (productItems.length > 0) {
        // Validate GST inputs if the user opted in
        if (applyGst) {
          if (!gstinValid) { toast.error('Please enter a valid 15-character GSTIN'); setStep('address'); return; }
          if (!bizName.trim()) { toast.error('Business / Legal Name is required for GST claim'); setStep('address'); return; }
        }
        const shippingStateForOrder = (useSaved && selectedLocId)
          ? (savedLocs.find(a => a.id === selectedLocId)?.state || addrF.state)
          : addrF.state;

        orderResponse = await createOrder({
          items: productItems.map(i => ({ product_id: i.id, quantity: i.qty })),
          shipping_address: finalAddress,
          shipping_city: finalCity,
          shipping_pincode: finalPincode,
          geofence_id: userZone?.id,
          service_latitude: finalLat || undefined,
          service_longitude: finalLng || undefined,
          apply_gst: applyGst,
          payment_method: 'razorpay',
          ...(appliedCoupon ? { coupon_code: appliedCoupon.code } : {}),
          ...(applyGst ? {
            shipping_state: shippingStateForOrder,
            billing_gstin: gstin.trim().toUpperCase(),
            billing_business_name: bizName.trim(),
          } : {}),
        });
        setOrderNum(orderResponse?.order_number || orderResponse?.txnid || 'GKM-ORD-' + Date.now());
        if (orderResponse?.order_id) fulfill.push({ type: 'order', id: orderResponse.order_id });
      }

      // 2. Process Service Bookings/Subscriptions if services exist
      if (serviceItems.length > 0) {
        const { createBooking, createSubscription } = await import('@/lib/api');
        for (const svc of serviceItems) {
          const isSub = svc.bookingDetails?.plan_type?.toLowerCase() === 'subscription';
          let res: any;
          
          const svcLat = svc.bookingDetails?.service_latitude || pinLat || storeLat || 0;
          const svcLng = svc.bookingDetails?.service_longitude || pinLng || storeLng || 0;
          if (isSub) {
            res = await createSubscription({
              plan_id: svc.bookingDetails?.plan_id!,
              geofence_id: svc.bookingDetails?.geofence_id || svc.bookingDetails?.zone_id!,
              service_address: svc.bookingDetails?.service_address || finalAddress,
              service_latitude: svcLat,
              service_longitude: svcLng,
              plant_count: svc.bookingDetails?.plant_count || 1,
              preferred_gardener_id: svc.bookingDetails?.preferred_gardener_id || null,
              auto_renew: svc.bookingDetails?.auto_renew ?? true,
              addon_ids: svc.bookingDetails?.addons || [],
              addons: svc.bookingDetails?.addons || [],
              total_amount: svc.bookingDetails?.price,
              payment_method: 'razorpay',
              ...(svc.bookingDetails?.coupon_code ? { coupon_code: svc.bookingDetails.coupon_code } : {}),
            });
          } else {
            const bd = svc.bookingDetails || {};
            // The server prices the visit again; expected_total is the quote the
            // customer saw, so a moved price comes back as 409 PRICE_CHANGED.
            res = await createBooking({
              geofence_id: bd.geofence_id || bd.zone_id!,
              scheduled_date: bd.scheduled_date!,
              scheduled_time: bd.scheduled_time,
              service_address: bd.service_address || finalAddress,
              service_latitude: svcLat,
              service_longitude: svcLng,
              flat_no: bd.flat_no, building: bd.building, area: bd.area,
              city: bd.city, state: bd.state, pincode: bd.pincode,
              ...(bd.locality ? { locality: bd.locality } : {}),
              plant_count: bd.plant_count || 1,
              vermicompost_kg: bd.vermicompost_kg || undefined,
              preferred_gardener_id: bd.preferred_gardener_id || null,
              customer_notes: bd.notes || bd.customer_notes || 'Booked via cart',
              addons: bd.addons || [],
              products: bd.products || [],
              ...(bd.service_type ? { service_type: bd.service_type } : {}),
              ...(bd.coupon_code ? { coupon_code: bd.coupon_code } : {}),
              ...(bd.price ? { expected_total: bd.price } : {}),
            }).catch((err: any) => {
              const fresh = err?.data?.code === 'PRICE_CHANGED' ? Number(err?.data?.data?.total) : NaN;
              if (Number.isFinite(fresh) && fresh > 0) {
                // Keep the cart honest: show the server's new total, let the customer re-confirm.
                useCart.setState(s => ({
                  items: s.items.map(i => i === svc ? { ...i, price: fresh, mrp: fresh, bookingDetails: { ...i.bookingDetails, price: fresh } } : i),
                }));
                throw new Error(`The price of "${svc.name}" changed to ₹${fresh.toLocaleString('en-IN')}. Please review your cart and check out again.`);
              }
              throw err;
            });
          }
          bookingResponses.push(res);
          if (res?.id) fulfill.push({ type: isSub ? 'subscription' : 'booking', id: res.id });
        }

        // If it was ONLY services, set orderNum to the first booking number for the UI
        if (productItems.length === 0) {
          setOrderNum(bookingResponses[0]?.booking_number || 'GKM-BKG-' + Date.now());
        }
        setMaliBooked(bookingResponses[0]);
      }

      // Single combined Razorpay payment for the whole cart (products + visits).
      if (fulfill.length > 0) {
        const pay = await payWithRazorpay({ fulfill, use_wallet: useWallet });
        if (!pay.ok) {
          // Backend voids the whole unpaid cart (stock + coupon restored) on cancel.
          toast.error(pay.cancelled ? 'Payment cancelled — your order was not placed.' : (pay.message || 'Payment failed'));
          setStep('address');
          return;
        }
      }

      setStep('success');
      clearCart();
    } catch (err: any) {
      console.error('Checkout Error:', err);
      toast.error(err.message || 'Checkout failed. Please try again.');
      setStep('address');
    }
  };

  const handleClose = () => {
    closeCart();
    setTimeout(() => {
      setStep('cart');
      setAddrF({ roomNo: '', building: '', city: '', state: 'Uttar Pradesh', pincode: '' });
      setAddress('');
      setOrderNum('');
      setMaliBooked(null);
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponMsg('');
    }, 400);
  };

  return (
    <>
      <div className="cart-overlay" onClick={handleClose} />
      <div className="cart-drawer" style={{ background: '#fff', color: 'var(--forest)' }}>
        {/* Header */}
        <div className="cart-header" style={{ borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)' }}>
              <IcCart />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--forest)', fontFamily: 'var(--font-display)', letterSpacing: '0.02em' }}>
                {step === 'cart' ? 'Your Cart' : step === 'address' ? 'Delivery Details' : step === 'processing' ? 'Processing…' : 'Order Placed!'}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--sage)', fontWeight: 600 }}>
                {step === 'cart' ? `${total} ${total === 1 ? 'item' : 'items'}` : step === 'success' ? 'Payment successful' : ''}
              </div>
            </div>
          </div>
          <button onClick={handleClose} style={{ width: 34, height: 34, borderRadius: '50%', border: 'none', background: 'rgba(3,65,26,0.05)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', transition: 'all 0.3s' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(3,65,26,0.1)'; e.currentTarget.style.color = 'var(--forest-mid)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(3,65,26,0.05)'; e.currentTarget.style.color = 'var(--forest)'; }}>
            <IcX />
          </button>
        </div>

        {/* ── STEP: CART ── */}
        {step === 'cart' && (
          <>
            <div className="cart-body">
              {items.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center', padding: '40px 24px' }}>
                  <div style={{ width: 80, height: 80, borderRadius: 24, background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', marginBottom: 20, border: '1px solid var(--border)' }}><IcLeaf /></div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.2rem', marginBottom: 8, color: 'var(--forest)' }}>Your cart is empty</div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--sage)', lineHeight: 1.7, marginBottom: 24 }}>Add plants, tools & fertilizers from our garden shop</p>
                  <Link href="/shop" onClick={closeCart} className="btn btn-primary btn-sm">Browse Market <IcArrow /></Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {items.map(item => {
                    const Icon = getProductIcon(item.icon, item.type);
                    const isService = item.type === 'service';
                    return (
                      <div key={item.id} style={{ display: 'flex', gap: 14, padding: '14px', background: isService ? 'rgba(3,65,26,0.03)' : 'var(--bg)', borderRadius: 16, border: isService ? '1px dashed var(--forest-mid)' : '1px solid var(--border-mid)', transition: 'all 0.2s', boxShadow: 'var(--sh-xs)' }}>
                        <div style={{ width: 52, height: 52, borderRadius: 12, background: '#fff', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', flexShrink: 0 }}><Icon /></div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--forest)', lineHeight: 1.3, marginBottom: 2 }} className="truncate">
                            {item.name}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: isService ? 'var(--forest-mid)' : 'var(--earth)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 4 }}>
                            {isService && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>}
                            {item.category}
                          </div>
                          
                          {isService && item.bookingDetails && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--sage)', fontWeight: 600, marginBottom: 8, background: '#fff', padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-light)' }}>
                              <div>📅 {(() => {
                                // Subscription plans carry no visit date (visits are scheduled after
                                // purchase) — never render "Invalid Date" for them.
                                const raw = item.bookingDetails?.scheduled_date;
                                const d = raw ? new Date(raw) : null;
                                if (d && !isNaN(d.getTime())) {
                                  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${item.bookingDetails?.scheduled_time ? ` at ${item.bookingDetails.scheduled_time}` : ''}`;
                                }
                                return item.bookingDetails?.plan_type?.toLowerCase() === 'subscription'
                                  ? 'Starts on purchase · visits scheduled after'
                                  : 'Date to be scheduled';
                              })()}</div>
                              <div className="truncate">📍 {item.bookingDetails.service_address}</div>
                            </div>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            {!isService ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', borderRadius: 99, padding: '4px 10px', border: '1.5px solid var(--border-mid)' }}>
                                <button onClick={() => updateQty(item.id, item.qty - 1)} style={{ background: 'none', border: 'none', color: 'var(--forest)', fontSize: '1rem', cursor: 'pointer', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, fontWeight: 800 }}>−</button>
                                <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--forest)', minWidth: 16, textAlign: 'center' }}>{item.qty}</span>
                                <button onClick={() => updateQty(item.id, item.qty + 1)} style={{ background: 'none', border: 'none', color: 'var(--forest)', fontSize: '1rem', cursor: 'pointer', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, fontWeight: 800 }}>+</button>
                              </div>
                            ) : <div />}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                               <div style={{ textAlign: 'right' }}>
                                 <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.95rem', color: 'var(--forest)' }}>₹{(item.price * item.qty).toLocaleString('en-IN')}</span>
                                 {!isService && item.qty > 1 && (
                                   <div style={{ fontSize: '0.68rem', color: 'var(--text-2)', fontWeight: 600, marginTop: 1 }}>₹{item.price.toLocaleString('en-IN')} × {item.qty}</div>
                                 )}
                               </div>
                               <button onClick={() => { removeItem(item.id); toast.success('Removed from cart'); }} style={{ width: 28, height: 28, borderRadius: '50%', border: 'none', background: 'rgba(220,38,38,0.1)', color: 'var(--err)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' }}
                                 onMouseEnter={e => e.currentTarget.style.background = 'rgba(220,38,38,0.2)'}
                                 onMouseLeave={e => e.currentTarget.style.background = 'rgba(220,38,38,0.1)'}>
                                 <IcTrash />
                               </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Gardener Upsell */}
                  {!items.some(i => i.type === 'service') && !wantsMali && (
                    <div style={{ marginTop: 8, padding: '16px', background: 'rgba(212,163,115,0.06)', borderRadius: 20, border: '1.5px dashed var(--gold)', display: 'flex', gap: 14, alignItems: 'center' }}>
                       <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fff', border: '1px solid var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gold-deep)', flexShrink: 0 }}>
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>
                       </div>
                       <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--forest)', marginBottom: 2 }}>Need a Plant Expert?</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--sage)', fontWeight: 600, marginBottom: 8 }}>Book a professional plant expert visit with these plants</div>
                          <Link href="/book" onClick={closeCart} style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--gold-deep)', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
                             Book On-Demand Visit <IcArrow />
                          </Link>
                       </div>
                    </div>
                  )}

                  {/* ── Coupon entry / applied ── */}
                  {productSubtotal > 0 && (
                    <div style={{ marginTop: 4 }}>
                      {appliedCoupon ? (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: 'rgba(22,163,74,0.08)', border: '1px dashed rgba(22,163,74,0.5)', borderRadius: 12 }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#16a34a' }}>🎟️ {appliedCoupon.code} applied</div>
                          <button onClick={removeCoupon} style={{ background: 'none', border: 'none', color: 'var(--text-2)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>Remove</button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            value={couponInput}
                            onChange={e => { setCouponInput(e.target.value.toUpperCase()); setCouponMsg(''); }}
                            onKeyDown={e => { if (e.key === 'Enter') applyCoupon(); }}
                            placeholder="COUPON CODE"
                            style={{ flex: 1, padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box' }}
                          />
                          <button onClick={() => applyCoupon()} disabled={couponLoading || !couponInput.trim()}
                            style={{ padding: '0 20px', borderRadius: 12, border: '1.5px solid var(--forest)', background: 'var(--forest)', color: '#fff', fontWeight: 800, fontSize: '0.82rem', cursor: couponLoading || !couponInput.trim() ? 'not-allowed' : 'pointer', opacity: couponLoading || !couponInput.trim() ? 0.6 : 1, whiteSpace: 'nowrap' }}>
                            {couponLoading ? '…' : 'Apply'}
                          </button>
                        </div>
                      )}
                      {couponMsg && <div style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600, marginTop: 6 }}>{couponMsg}</div>}
                    </div>
                  )}

                  {/* ── Available coupons (Zomato-style): eligible first with exact savings ── */}
                  {productSubtotal > 0 && !appliedCoupon && availableCoupons.length > 0 && (
                    <CouponList
                      coupons={availableCoupons}
                      onApply={code => applyCoupon(code)}
                      busy={couponLoading}
                      eligibleTitle="Eligible for your cart"
                      emptyText="No coupons eligible for this cart yet"
                      mutedSurface="var(--bg-elevated)"
                    />
                  )}
                </div>
              )}
            </div>
            {items.length > 0 && (
              <div className="cart-footer" style={{ background: 'var(--bg-elevated)', borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.9rem', color: 'var(--text-2)' }}>
                  <span>Subtotal ({items.length === total ? `${total} ${total === 1 ? 'item' : 'items'}` : `${items.length} ${items.length === 1 ? 'product' : 'products'} · ${total} items`})</span>
                  <span style={{ fontWeight: 800 }}>₹{price.toLocaleString('en-IN')}</span>
                </div>
                {productGst > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.9rem', color: 'var(--text-2)' }}>
                    <span>GST</span>
                    <span style={{ fontWeight: 800 }}>+ ₹{productGst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18, fontSize: '0.9rem', color: 'var(--text-2)' }}>
                  <span>Delivery Cost</span>
                  <span style={{ fontWeight: 800, color: 'var(--forest-mid)' }}>FREE</span>
                </div>

                {discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: '0.9rem', color: '#16a34a', fontWeight: 700 }}>
                    <span>Discount</span>
                    <span>− ₹{discount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 18, marginBottom: 24 }}>
                  <span style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--forest)' }}>Total Amount</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.4rem', color: 'var(--forest)' }}>₹{payable.toLocaleString('en-IN')}</span>
                </div>
                <button onClick={() => setStep('address')} className="btn btn-primary w-full" style={{ justifyContent: 'center', padding: '16px', fontWeight: 800 }}>
                  Checkout Now <IcArrow />
                </button>
                <Link href="/shop" onClick={closeCart} className="btn btn-outline w-full" style={{ justifyContent: 'center', marginTop: 12, opacity: 0.9, textDecoration: 'none', display: 'flex', alignItems: 'center' }}>Continue Shopping</Link>
              </div>
            )}
          </>
        )}

        {/* ── STEP: ADDRESS ── */}
        {step === 'address' && (
          <>
            <div className="cart-body">
              <div style={{ marginBottom: 20, padding: '14px 16px', background: 'var(--bg-elevated)', borderRadius: 16, border: '1px solid var(--border)' }}>
                <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--forest)', marginBottom: 4 }}>Order Summary</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--sage)', fontWeight: 600 }}>{total} items · <strong style={{ color: 'var(--forest)' }}>₹{payable.toLocaleString('en-IN')}</strong> total{discount > 0 && <span style={{ color: '#16a34a' }}> · 🎟️ {appliedCoupon?.code} (−₹{discount.toLocaleString('en-IN')})</span>}</div>
              </div>

              {addressAlreadyKnown && (
                <div style={{ marginBottom: 16, padding: '14px 16px', background: 'rgba(3,65,26,0.04)', borderRadius: 16, border: '1.5px dashed var(--forest-mid)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.7rem', fontWeight: 800, color: 'var(--forest-mid)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                    Address from your booking
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--forest)', lineHeight: 1.5 }}>{address}</div>
                  <button
                    type="button"
                    onClick={() => { setUseSaved(false); setAddress(''); setPinLat(null); setPinLng(null); }}
                    style={{ marginTop: 10, padding: '6px 14px', borderRadius: 10, border: '1.5px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                  >
                    Use a different address
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

                {!addressAlreadyKnown && savedLocs.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                      <button onClick={() => setUseSaved(true)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${useSaved ? 'var(--forest)' : 'var(--border)'}`, background: useSaved ? 'rgba(3,65,26,0.05)' : '#fff', color: 'var(--forest)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}>Saved Address</button>
                      <button onClick={() => setUseSaved(false)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${!useSaved ? 'var(--forest)' : 'var(--border)'}`, background: !useSaved ? 'rgba(3,65,26,0.05)' : '#fff', color: 'var(--forest)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}>New Address</button>
                    </div>

                    {useSaved ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto', paddingRight: 4 }}>
                        {savedLocs.map(loc => (
                          <div key={loc.id} onClick={() => setSelectedLocId(loc.id)} style={{ padding: '12px 14px', borderRadius: 12, border: `1.5px solid ${selectedLocId === loc.id ? 'var(--forest)' : 'var(--border)'}`, background: selectedLocId === loc.id ? 'rgba(3,65,26,0.03)' : '#fff', cursor: 'pointer', position: 'relative' }}>
                            <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--forest)', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                              {loc.label || 'Home'} {loc.is_default && <span style={{ fontSize: '0.65rem', background: 'var(--forest)', color: '#fff', padding: '1px 6px', borderRadius: 4 }}>DEFAULT</span>}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--sage)', fontWeight: 600, lineHeight: 1.4 }} className="truncate-2">
                              {loc.flat_no}, {loc.building}, {loc.area}, {loc.city}
                            </div>
                            {selectedLocId === loc.id && <div style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--forest)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}

                {!addressAlreadyKnown && (!useSaved || savedLocs.length === 0) && (
                  <>
                    {/* Row 1: Room + Building */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.78rem', marginBottom: 6, color: 'var(--forest)' }}>Room / Flat No. *</label>
                    <input value={addrF.roomNo} maxLength={10} onChange={e => updateAddrF({ roomNo: sanitize.addressLine(e.target.value, 10) })} placeholder="e.g. B-204"
                      style={{ width: '100%', padding: '11px 13px', borderRadius: 11, border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.88rem', background: '#fff', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box', fontWeight: 600, transition: 'border-color 0.2s' }}
                      onFocus={e => e.target.style.borderColor = 'var(--forest)'}
                      onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.78rem', marginBottom: 6, color: 'var(--forest)' }}>Block / Building *</label>
                    <input value={addrF.building} maxLength={60} onChange={e => updateAddrF({ building: sanitize.addressLine(e.target.value, 60) })} placeholder="e.g. ATS Pristine"
                      style={{ width: '100%', padding: '11px 13px', borderRadius: 11, border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.88rem', background: '#fff', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box', fontWeight: 600, transition: 'border-color 0.2s' }}
                      onFocus={e => e.target.style.borderColor = 'var(--forest)'}
                      onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                  </div>
                </div>

                {/* Row 2: City + Pincode */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.78rem', marginBottom: 6, color: 'var(--forest)' }}>City *</label>
                    <input value={addrF.city} maxLength={40} onChange={e => updateAddrF({ city: sanitize.city(e.target.value) })} placeholder="e.g. Noida"
                      style={{ width: '100%', padding: '11px 13px', borderRadius: 11, border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.88rem', background: '#fff', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box', fontWeight: 600, transition: 'border-color 0.2s' }}
                      onFocus={e => e.target.style.borderColor = 'var(--forest)'}
                      onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontWeight: 700, fontSize: '0.78rem', marginBottom: 6, color: 'var(--forest)' }}>Pincode *</label>
                    <input value={addrF.pincode} onChange={e => updateAddrF({ pincode: sanitize.pincode(e.target.value) })} placeholder="e.g. 201301" inputMode="numeric" maxLength={6}
                      style={{ width: '100%', padding: '11px 13px', borderRadius: 11, border: '1.5px solid var(--border)', fontFamily: 'var(--font-body)', fontSize: '0.88rem', background: '#fff', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box', fontWeight: 600, transition: 'border-color 0.2s' }}
                      onFocus={e => e.target.style.borderColor = 'var(--forest)'}
                      onBlur={e => e.target.style.borderColor = 'var(--border)'} />
                  </div>
                </div>

                {/* Row 3: State (full width) */}
                <div>
                  <label style={{ display: 'block', fontWeight: 700, fontSize: '0.78rem', marginBottom: 6, color: 'var(--forest)' }}>State *</label>
                  <StateSelect value={addrF.state} onChange={s => updateAddrF({ state: s })} />
                </div>

                {/* Address preview */}
                {address.trim() && (
                  <div style={{ padding: '9px 13px', background: 'rgba(3,65,26,0.04)', borderRadius: 10, border: '1px dashed var(--forest-mid)', fontSize: '0.78rem', color: 'var(--forest)', fontWeight: 600, lineHeight: 1.5 }}>
                    📍 {address}
                  </div>
                )}
                </>
                )}

                {/* ── GST Invoice Claim ─────────────────────────────────── */}
                {hasGstableProducts && (
                  <div style={{ border: '1.5px solid var(--border)', borderRadius: 12, padding: 14, background: '#fff' }}>
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={applyGst}
                        onChange={e => setApplyGst(e.target.checked)}
                        style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--forest)', cursor: 'pointer', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--forest)' }}>Add GSTIN for input credit</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--sage)' }}>GST is already included in your total. Businesses can add their GSTIN so the tax invoice supports an input-credit claim.</div>
                      </div>
                    </label>

                    {applyGst && (
                      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div>
                          <label style={{ display: 'block', fontWeight: 700, fontSize: '0.72rem', marginBottom: 4, color: 'var(--forest)' }}>Business / Legal Name *</label>
                          <input
                            value={bizName}
                            onChange={e => setBizName(e.target.value)}
                            placeholder="e.g. Acme Greens Pvt Ltd"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--border)', fontFamily: 'inherit', fontSize: '0.85rem', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontWeight: 700, fontSize: '0.72rem', marginBottom: 4, color: 'var(--forest)' }}>GSTIN *</label>
                          <input
                            value={gstin}
                            onChange={e => setGstin(e.target.value.toUpperCase())}
                            placeholder="e.g. 09AAAAA0000A1Z5"
                            maxLength={15}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${gstin && !gstinValid ? '#dc2626' : 'var(--border)'}`, fontFamily: 'monospace', fontSize: '0.85rem', outline: 'none', color: 'var(--forest)', boxSizing: 'border-box', letterSpacing: '0.5px' }}
                          />
                          {gstin && !gstinValid && (
                            <div style={{ fontSize: '0.7rem', color: '#dc2626', marginTop: 4, fontWeight: 600 }}>Invalid GSTIN format (15 chars)</div>
                          )}
                        </div>
                        {(() => {
                          const activeState = (useSaved && selectedLocId)
                            ? (savedLocs.find(a => a.id === selectedLocId)?.state || addrF.state)
                            : addrF.state;
                          const isUP = (activeState || '').toLowerCase().includes('uttar');
                          return (
                            <div style={{ padding: 8, borderRadius: 8, fontSize: '0.72rem', fontWeight: 600,
                              background: isUP ? 'rgba(3,65,26,0.06)' : 'rgba(217,119,6,0.08)',
                              color: isUP ? 'var(--forest)' : '#92400e' }}>
                              {isUP
                                ? 'SGST + CGST will apply (intra-state)'
                                : `IGST will apply (inter-state — ${activeState || 'state not set'})`}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Map pin — only shown when a gardener service is in the cart */}
                {items.some(i => i.type === 'service') && (
                  <div style={{ padding: '12px 14px', background: '#fff', border: '1.5px dashed var(--forest-mid)', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 3 }}>Map Pin (for gardener)</div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--forest)', lineHeight: 1.4 }} className="truncate">
                        {pinLat && pinLng
                          ? (mapAddress || `${pinLat.toFixed(5)}, ${pinLng.toFixed(5)}`)
                          : 'No pin yet — tap to pick on map'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      style={{ padding: '8px 12px', borderRadius: 10, border: '1.5px solid var(--forest)', background: '#fff', color: 'var(--forest)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', flexShrink: 0 }}
                    >
                      {pinLat && pinLng ? 'Change' : 'Pick'}
                    </button>
                  </div>
                )}

                <div style={{ padding: 12, background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-gold)', fontSize: '0.78rem', color: 'var(--sage)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  <strong style={{ color: 'var(--forest)' }}>Secure checkout.</strong> 256-bit encrypted payment processing.
                </div>
              </div>
            </div>
            <div className="cart-footer" style={{ borderTop: '1px solid var(--border)' }}>
              <WalletPayToggle checked={useWallet} onChange={setUseWallet} total={payable} />
              <button onClick={handleCheckout} disabled={!useSaved && !address.trim()} className="btn btn-primary w-full" style={{ justifyContent: 'center', padding: '14px', opacity: (!useSaved && !address.trim()) ? 0.5 : 1 }}>
                Complete Purchase · ₹{payable.toLocaleString('en-IN')} <IcArrow />
              </button>
              <button onClick={() => setStep('cart')} className="btn btn-outline w-full btn-sm" style={{ justifyContent: 'center', marginTop: 10 }}>← Back to Cart</button>
            </div>
          </>
        )}

        {/* ── STEP: PROCESSING ── */}
        {step === 'processing' && (
          <div className="cart-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 24px' }}>
            <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', marginBottom: 24, animation: 'pulse 1.2s ease infinite' }}>
              <IcCart />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.15rem', color: 'var(--forest)', marginBottom: 8 }}>Processing Securely…</div>
            <p style={{ fontSize: '0.85rem', color: 'var(--sage)', fontWeight: 600 }}>Please wait, confirming details across platform</p>
            <style>{`@keyframes pulse { 0%,100%{transform:scale(1);box-shadow:var(--sh-xs)} 50%{transform:scale(1.08);box-shadow:var(--sh-md)} }`}</style>
          </div>
        )}

        {/* ── STEP: SUCCESS ── */}
        {step === 'success' && (
          <div className="cart-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 24px' }}>
            <div style={{ width: 80, height: 80, borderRadius: '50%', background: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', marginBottom: 24, animation: 'popIn 0.5s var(--ease)', boxShadow: 'var(--sh-md)' }}>
              <IcCheck />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.35rem', marginBottom: 8, color: 'var(--forest)' }}>Payment Successful!</div>
            <p style={{ fontSize: '0.9rem', color: 'var(--sage)', fontWeight: 600, lineHeight: 1.7, maxWidth: 280, marginBottom: 8 }}>
              Hooray! Expect delivery to your address soon.
            </p>
            {orderNum && (
              <div style={{ margin: '16px 0', padding: '12px 20px', background: 'var(--bg-elevated)', borderRadius: 16, border: '1px dashed var(--border-gold)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--earth)', marginBottom: 4, fontWeight: 700, letterSpacing: '0.1em' }}>ORDER RECEIPT NO.</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--forest)', fontSize: '1.05rem' }}>{orderNum}</div>
              </div>
            )}

            {/* Mali Booking Confirmation Card */}
            {maliBooked && (
              <div style={{ margin: '12px 0 16px', padding: '16px 20px', background: 'var(--bg-elevated)', borderRadius: 20, border: '1.5px solid var(--border-gold)', maxWidth: 320, width: '100%', textAlign: 'left', boxShadow: 'var(--sh-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>
                  <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--forest)' }}>Plant Expert Visit Scheduled</div>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--sage)', lineHeight: 1.6, fontWeight: 500 }}>
                  A professional botanical expert will contact you within 24 hours to sync the right schedule.
                </div>
                {maliBooked.booking_number && (
                  <div style={{ marginTop: 12, fontSize: '0.75rem', color: 'var(--earth)', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>REF: {maliBooked.booking_number}</div>
                )}
              </div>
            )}

            <button onClick={handleClose} className="btn btn-primary" style={{ padding: '14px 32px', marginTop: 20, width: '100%', justifyContent: 'center' }}>Enjoy your Day</button>
            <style>{`@keyframes popIn { from{transform:scale(0.6);opacity:0} to{transform:scale(1);opacity:1} }`}</style>
          </div>
        )}
      </div>

      <AddressPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialLat={pinLat ?? storeLat}
        initialLng={pinLng ?? storeLng}
        title="Pin service location"
        onConfirm={(p) => {
          setPinLat(p.lat);
          setPinLng(p.lng);
          setMapAddress(p.address);
          setCoords(p.lat, p.lng, p.address);
          if (!useSaved && !addrF.city && p.city) updateAddrF({ city: p.city });
          if (!useSaved && !addrF.pincode && p.pincode) updateAddrF({ pincode: p.pincode });
          toast.success('Location pinned!');
        }}
      />
    </>
  );
}
