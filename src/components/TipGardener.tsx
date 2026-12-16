'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getTipConfig } from '@/lib/api';
import { payTipWithRazorpay } from '@/lib/razorpay';

// Online tip for a completed visit. Amount limits and suggestions come from
// GET /tips/config. The tip goes to the gardener in full with their monthly pay.
// Status comes from the booking (tip_status: successful | under_review |
// refunded | pending | null).

const newKey = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : `tip-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function TipGardener({ booking, onChange }: { booking: any; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number>(0);
  const [custom, setCustom] = useState('');
  const [paying, setPaying] = useState(false);
  const [checking, setChecking] = useState(false);

  const { data: cfg } = useQuery({ queryKey: ['tip-config'], queryFn: getTipConfig, staleTime: 10 * 60_000, enabled: open });

  const status: string | null = booking?.tip_status ?? null;
  const tipAmt = Number(booking?.tip_amount) || 0;
  const name = booking?.gardener?.name || 'your gardener';
  const box: React.CSSProperties = { background: 'var(--bg-card)', borderRadius: 24, padding: '18px 20px', border: '1px solid var(--border)' };

  if (status === 'successful') {
    return <div style={{ ...box, fontSize: '0.85rem', fontWeight: 700, color: '#16a34a' }}>You tipped {name} ₹{tipAmt.toLocaleString('en-IN')}. Thank you!{booking.tip_reference ? <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 4 }}>Ref: {booking.tip_reference}</div> : null}</div>;
  }
  if (status === 'under_review' || checking) {
    return <div style={{ ...box, fontSize: '0.85rem', fontWeight: 600, color: '#7a5c00' }}>We received your tip payment{tipAmt ? ` of ₹${tipAmt.toLocaleString('en-IN')}` : ''} and are confirming it. This usually takes a few minutes.</div>;
  }
  if (status === 'refunded') {
    return <div style={{ ...box, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-2)' }}>Your tip{tipAmt ? ` of ₹${tipAmt.toLocaleString('en-IN')}` : ''} was refunded.</div>;
  }

  const min = cfg?.min ?? 1;
  const max = cfg?.max ?? 0;
  const value = custom ? Number(custom) : amount;
  const valid = !!cfg && Number.isFinite(value) && value >= min && value <= max;

  const pay = async () => {
    if (!valid) return;
    setPaying(true);
    const res = await payTipWithRazorpay(booking.id, value, newKey());
    setPaying(false);
    if (res.status === 'successful') {
      toast.success(`Thank you! ₹${value.toLocaleString('en-IN')} goes to ${name} with their monthly pay.`);
      setOpen(false);
    } else if (res.status === 'under_review') {
      setChecking(true);
      toast("Payment received — we're confirming it.", { icon: '⏳' });
      setOpen(false);
    } else if (res.status === 'already_paid') {
      toast(res.message || 'You have already tipped for this visit.', { icon: 'ℹ️' });
      setOpen(false);
    } else if (res.status === 'cancelled') {
      return;
    } else {
      toast.error(res.message || 'Tip payment failed. You were not charged.');
    }
    onChange();
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn btn-outline w-full" style={{ justifyContent: 'center' }}>
        {status === 'pending' ? 'Finish tipping your gardener' : 'Tip your gardener'}
      </button>
    );
  }

  return (
    <div style={box}>
      <h3 style={{ fontWeight: 700, fontSize: '0.95rem', margin: '0 0 4px' }}>Tip {name}</h3>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 12px', lineHeight: 1.5 }}>100% of your tip goes to {name}, paid with their monthly earnings.</p>
      {!cfg ? <div className="skeleton" style={{ height: 40, borderRadius: 12 }} /> : (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {cfg.suggested.map(a => (
              <button key={a} type="button" onClick={() => { setAmount(a); setCustom(''); }}
                style={{ padding: '8px 14px', borderRadius: 99, border: `1.5px solid ${!custom && amount === a ? 'var(--forest)' : 'var(--border)'}`, background: !custom && amount === a ? 'var(--forest)' : '#fff', color: !custom && amount === a ? '#fff' : 'var(--forest)', fontWeight: 700, cursor: 'pointer' }}>
                ₹{a}
              </button>
            ))}
          </div>
          <input className="form-input" inputMode="numeric" placeholder={`Other amount (₹${min}–₹${max})`} value={custom}
            onChange={e => setCustom(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          {custom && !valid && <div style={{ fontSize: '0.74rem', color: 'var(--err)', marginTop: 4 }}>Enter an amount between ₹{min} and ₹{max}.</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button onClick={() => setOpen(false)} className="btn btn-outline btn-sm" style={{ flex: 1, justifyContent: 'center' }}>Not now</button>
            <button onClick={pay} disabled={!valid || paying} className="btn btn-primary btn-sm" style={{ flex: 2, justifyContent: 'center' }}>
              {paying ? 'Opening payment…' : valid ? `Tip ₹${value.toLocaleString('en-IN')}` : 'Choose an amount'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
