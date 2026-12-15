'use client';
// Monthly-plan renewal status for one subscription: when it renews and for how
// much, whether the wallet covers it (else a prefilled recharge), the autopay
// backup, a failed renewal's "Pay now", and the auto-renew switch.
// Only matrix plans (plan_snapshot) renew; the API answers 400 for others and
// the panel then renders nothing.
import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getSubscriptionRenewal, setSubscriptionAutoRenew, renewSubscriptionNow, downloadInvoiceAt, RenewalStatus, RenewalHistoryItem, AutopayView } from '@/lib/api';

const inr = (n: number) => Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const fmtDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
const dayBefore = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
const fmtDay = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export function autopayLabel(a: AutopayView | null | undefined): string {
  if (!a) return '';
  if (a.method === 'card') {
    const net = a.details?.network ? `${a.details.network} ` : 'Card ';
    return a.details?.last4 ? `${net}•••• ${a.details.last4}` : 'Card';
  }
  return a.details?.vpa ? `UPI · ${a.details.vpa}` : 'UPI Autopay';
}

const label: CSSProperties = { fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 };
const value: CSSProperties = { fontSize: '0.9rem', fontWeight: 800, color: 'var(--forest)' };

// invoicesOnly: just the paid-renewal invoice list (for plans that have ended
// or been cancelled — their past invoices must stay downloadable).
export default function RenewalPanel({ subscriptionId, compact = false, invoicesOnly = false }: { subscriptionId: number; compact?: boolean; invoicesOnly?: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmOff, setConfirmOff] = useState(false);
  const [busy, setBusy] = useState<'toggle' | 'pay' | null>(null);
  const [downloading, setDownloading] = useState<number | null>(null);

  const { data, isLoading, isError } = useQuery<RenewalStatus>({
    queryKey: ['renewal', subscriptionId],
    queryFn: () => getSubscriptionRenewal(subscriptionId),
    retry: false,
    staleTime: 30_000,
  });

  if (isError) return null; // 400 → plan doesn't auto-renew; hide.
  if (invoicesOnly && (isLoading || !data)) return null;
  if (isLoading || !data) {
    return <div className="skeleton" style={{ height: compact ? 96 : 140, borderRadius: 20 }} />;
  }

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['renewal', subscriptionId] });
    qc.invalidateQueries({ queryKey: ['subscriptions'] });
    qc.invalidateQueries({ queryKey: ['subs-dash'] });
    qc.invalidateQueries({ queryKey: ['wallet'] });
  };

  const setAutoRenew = async (on: boolean) => {
    setBusy('toggle');
    try {
      const r = await setSubscriptionAutoRenew(subscriptionId, on);
      toast.success(r?.message || (on ? 'Auto-renew is on' : 'Auto-renew is off'));
      setConfirmOff(false);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not update auto-renew');
    } finally { setBusy(null); }
  };

  const payNow = async () => {
    setBusy('pay');
    try {
      const r = await renewSubscriptionNow(subscriptionId);
      toast.success(r?.message || 'Plan renewed');
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not renew — please recharge your wallet');
      refresh();
    } finally { setBusy(null); }
  };

  // Tax invoice for one paid renewal — same backend PDF download as bookings/orders.
  const downloadRenewalInvoice = async (h: RenewalHistoryItem) => {
    setDownloading(h.id);
    try {
      await downloadInvoiceAt(h.invoice_path || `/renewals/${h.id}/invoice`, `invoice-${h.invoice_number || `renewal-${h.id}`}.pdf`);
    } catch (e: any) {
      toast.error(e?.message || 'Could not download the invoice. Please try again.');
    } finally { setDownloading(null); }
  };

  const history = Array.isArray(data.history) ? data.history : [];
  const r = data.renewal;
  const amount = r?.amount ?? data.amount;
  const shortfall = Number(data.shortfall) || 0;
  const rechargeAmount = Math.ceil(shortfall);
  const failed = r?.status === 'failed';
  const charging = r?.status === 'charging';
  const nextDates = (r?.visit_dates || []).filter(Boolean);

  const invoiceList = (
    <>
      <div style={{ ...label, marginBottom: 8 }}>Renewal invoices</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {history.map(h => (
          <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--forest)' }}>
                {fmtDay(h.period_start)} – {fmtDay(h.period_end)} · ₹{inr(h.amount)}
              </div>
              {h.invoice_number && <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--sage)' }}>{h.invoice_number}</div>}
            </div>
            <button type="button" onClick={() => downloadRenewalInvoice(h)} disabled={downloading === h.id} className="btn btn-outline btn-sm" style={{ padding: '6px 14px', fontSize: '0.75rem', opacity: downloading === h.id ? 0.6 : 1 }}>
              {downloading === h.id ? 'Downloading…' : 'Download'}
            </button>
          </div>
        ))}
      </div>
    </>
  );

  if (invoicesOnly) {
    if (!history.length) return null;
    return (
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', border: '1.5px solid var(--border-gold)', borderRadius: 20, padding: '18px 22px', cursor: 'default' }}>
        {invoiceList}
      </div>
    );
  }

  return (
    <div onClick={e => e.stopPropagation()} style={{ background: '#fff', border: `1.5px solid ${failed ? 'rgba(220,38,38,0.35)' : 'var(--border-gold)'}`, borderRadius: 20, padding: compact ? '18px 20px' : '20px 22px', cursor: 'default' }}>
      {/* Header: renewal summary + auto-renew switch */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <div style={{ fontSize: '0.8rem', fontWeight: 900, color: 'var(--forest)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Monthly renewal</div>
        {!compact && (
          <button
            type="button" role="switch" aria-checked={data.auto_renew} aria-label="Auto-renew"
            disabled={busy === 'toggle'}
            onClick={() => (data.auto_renew ? setConfirmOff(true) : setAutoRenew(true))}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: busy === 'toggle' ? 'default' : 'pointer', padding: 0, fontFamily: 'inherit' }}
          >
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: data.auto_renew ? 'var(--forest)' : 'var(--sage)' }}>Auto-renew {data.auto_renew ? 'on' : 'off'}</span>
            <span style={{ width: 40, height: 22, borderRadius: 99, background: data.auto_renew ? 'var(--forest)' : 'var(--border-mid)', position: 'relative', transition: 'background 0.2s', opacity: busy === 'toggle' ? 0.6 : 1 }}>
              <span style={{ position: 'absolute', top: 3, left: data.auto_renew ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
            </span>
          </button>
        )}
      </div>

      {data.auto_renew ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 12, marginBottom: 14 }}>
          <div><div style={label}>Renews on</div><div style={value}>{fmtDate(data.renews_on)}</div></div>
          <div><div style={label}>Amount</div><div style={value}>₹{inr(amount)}</div></div>
          <div><div style={label}>Wallet balance</div><div style={{ ...value, color: shortfall > 0 ? '#B45309' : 'var(--forest)' }}>₹{inr(data.wallet_balance)}</div></div>
        </div>
      ) : (
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--sage)', lineHeight: 1.6, marginBottom: 14 }}>
          Auto-renew is off — your plan ends on <strong style={{ color: 'var(--forest)' }}>{fmtDate(dayBefore(data.renews_on))}</strong>. Turn it back on to keep your visits going.
        </div>
      )}

      {/* Failed renewal → reason + Pay now */}
      {data.auto_renew && failed && (
        <div style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: 14, padding: '12px 14px', marginBottom: 12 }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#991B1B', marginBottom: 4 }}>Renewal payment didn&apos;t go through</div>
          {r?.last_error && <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#991B1B', marginBottom: 10, lineHeight: 1.5 }}>{r.last_error}</div>}
          <button type="button" onClick={payNow} disabled={busy === 'pay'} className="btn btn-primary btn-sm" style={{ padding: '9px 18px', fontSize: '0.8rem' }}>
            {busy === 'pay' ? 'Paying…' : `Pay now · ₹${inr(amount)}`}
          </button>
        </div>
      )}

      {data.auto_renew && charging && (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 14, padding: '10px 14px', marginBottom: 12, fontSize: '0.8rem', fontWeight: 700, color: 'var(--forest)' }}>
          Autopay charge in progress — we&apos;ll notify you once it goes through.
        </div>
      )}

      {/* Wallet short → prefilled recharge */}
      {data.auto_renew && shortfall > 0 && !charging && (
        <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 14, padding: '12px 14px', marginBottom: 12 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#92400E', marginBottom: 10, lineHeight: 1.5 }}>
            Your wallet is ₹{inr(shortfall)} short for this renewal{data.charge_on ? `, which is paid on ${fmtDate(data.charge_on)}` : ''}.
            {data.autopay ? ' Autopay will cover it otherwise.' : ''}
          </div>
          <button type="button" onClick={() => router.push(`/wallet?amount=${rechargeAmount}`)} className="btn btn-primary" style={{ padding: '11px 22px', fontSize: '0.9rem', fontWeight: 800, boxShadow: 'var(--sh-sm)' }}>
            Recharge ₹{rechargeAmount.toLocaleString('en-IN')}
          </button>
        </div>
      )}

      {data.auto_renew && !compact && nextDates.length > 0 && !failed && (
        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--sage)', marginBottom: 12, lineHeight: 1.6 }}>
          Next month&apos;s visits: <span style={{ color: 'var(--forest)', fontWeight: 700 }}>{nextDates.map(d => fmtDate(d)).join(', ')}</span>
        </div>
      )}

      {/* Autopay backup */}
      {data.auto_renew && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: '1px dashed var(--border-mid)', paddingTop: 12 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--forest)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: data.autopay ? '#16A34A' : '#9CA3AF', flexShrink: 0 }} />
            {data.autopay ? <>Autopay backup on · <span style={{ color: 'var(--sage)' }}>{autopayLabel(data.autopay)}</span></> : 'No autopay backup'}
          </div>
          <Link href="/autopay" style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--forest)', textDecoration: 'underline' }}>
            {data.autopay ? 'Manage autopay' : 'Turn on autopay'}
          </Link>
        </div>
      )}

      {/* Paid renewals → GST tax invoice per period */}
      {!compact && history.length > 0 && (
        <div style={{ borderTop: '1px dashed var(--border-mid)', paddingTop: 12, marginTop: data.auto_renew ? 12 : 0 }}>
          {invoiceList}
        </div>
      )}

      {compact && (
        <Link href="/subscriptions" style={{ display: 'inline-block', marginTop: 12, fontSize: '0.78rem', fontWeight: 800, color: 'var(--earth)', textDecoration: 'none', textTransform: 'uppercase' }}>
          Renewal settings →
        </Link>
      )}

      {/* Confirm before turning auto-renew off */}
      {confirmOff && typeof document !== 'undefined' && createPortal(
        <div className="modal-bg" onClick={() => busy !== 'toggle' && setConfirmOff(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ background: '#fff', color: 'var(--forest)' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.6rem', textAlign: 'center', marginBottom: 12 }}>Turn off auto-renew?</h2>
            <p style={{ color: 'var(--sage)', textAlign: 'center', marginBottom: 32, fontSize: '1rem', lineHeight: 1.7, fontWeight: 500 }}>
              Your plan will end on {fmtDate(dayBefore(data.renews_on))} and no further visits will be scheduled. You can turn it back on any time before then.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setConfirmOff(false)} disabled={busy === 'toggle'} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>Keep renewing</button>
              <button onClick={() => setAutoRenew(false)} disabled={busy === 'toggle'}
                style={{ flex: 2, justifyContent: 'center', display: 'flex', alignItems: 'center', padding: '14px', borderRadius: 99, background: '#DC2626', color: '#fff', border: 'none', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1rem', cursor: 'pointer', opacity: busy === 'toggle' ? 0.6 : 1, boxShadow: 'var(--sh-md)' }}>
                {busy === 'toggle' ? 'Turning off…' : 'Yes, turn off'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
