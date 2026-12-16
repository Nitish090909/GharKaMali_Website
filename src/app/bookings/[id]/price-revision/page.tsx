'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/store/auth';
import { getPriceRevision, acceptPriceRevision, declinePriceRevision, PriceRevision } from '@/lib/api';

// Our team changed a surcharge on an unpaid one-time booking. The customer sees
// old vs new total (and the new priced lines) and accepts or declines. Payment
// is blocked (409 PRICE_REVISION_PENDING) until they answer.

const inr = (n: any) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function Surcharges({ title, rows }: { title: string; rows: any[] }) {
  return (
    <div style={{ flex: '1 1 220px', background: 'var(--bg)', borderRadius: 14, padding: '14px 16px' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>{title}</div>
      {rows.length === 0 && <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>No extra charges</div>}
      {rows.map((s: any, i: number) => (
        <div key={s.key ?? i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.85rem', marginBottom: 4 }}>
          <span style={{ color: 'var(--text-2)' }}>{s.name}{s.reason ? <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)' }}>{s.reason}</span> : null}</span>
          <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{inr(s.amount)}</span>
        </div>
      ))}
    </div>
  );
}

export default function PriceRevisionPage() {
  const { id } = useParams<{ id: string }>();
  const bookingId = parseInt(id);
  const router = useRouter();
  const qc = useQueryClient();
  const { isAuthenticated, isLoading } = useAuth();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);

  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace('/login'); }, [isAuthenticated, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: rev, isLoading: loading, refetch } = useQuery<PriceRevision>({
    queryKey: ['price-revision', bookingId],
    queryFn: () => getPriceRevision(bookingId),
    enabled: isAuthenticated && !!bookingId,
  });

  const done = (msg: string) => {
    toast.success(msg, { duration: 6000 });
    qc.invalidateQueries({ queryKey: ['booking', id] });
    router.push(`/bookings/${bookingId}`);
  };

  const accept = async () => {
    if (rev?.after_total == null) return;
    setBusy('accept');
    try {
      const res: any = await acceptPriceRevision(bookingId, rev.after_total);
      done(res?.message || 'New price accepted. You can pay now.');
    } catch (e: any) {
      if (e?.data?.code === 'PRICE_CHANGED') {
        toast('The price changed again. Please review the latest amount.', { icon: 'ℹ️' });
        await refetch();
      } else toast.error(e?.message || 'Could not accept the new price');
    } finally { setBusy(null); }
  };

  const decline = async () => {
    setBusy('decline');
    try {
      const res: any = await declinePriceRevision(bookingId);
      done(res?.message || 'Declined. Your booking keeps its original price; our team will contact you.');
    } catch (e: any) {
      toast.error(e?.message || 'Could not decline');
    } finally { setBusy(null); }
  };

  const lines: any[] = Array.isArray(rev?.lines) ? (rev!.lines as any[]) : [];
  const pending = rev?.status === 'pending';

  return (
    <>
      <Navbar />
      <div style={{ paddingTop: 'calc(var(--nav-h) + 32px)', minHeight: '100svh', paddingBottom: 80 }}>
        <div className="container" style={{ maxWidth: 680 }}>
          <Link href={`/bookings/${bookingId}`} style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--forest)', textDecoration: 'none' }}>← Back to booking</Link>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 'clamp(1.5rem,3vw,2rem)', color: 'var(--forest)', margin: '12px 0 8px' }}>Updated price</h1>

          {(isLoading || loading) && <div className="skeleton" style={{ height: 220, borderRadius: 24 }} />}

          {rev && !pending && (
            <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: 24, border: '1px solid var(--border)' }}>
              <p style={{ fontSize: '0.92rem', color: 'var(--text-2)', lineHeight: 1.6, margin: 0 }}>
                {rev.status === 'none' ? 'There is no price change waiting on this booking.'
                  : rev.status === 'accepted' ? `You accepted the new total of ${inr(rev.after_total)}.`
                  : rev.status === 'declined' ? 'You declined the price change. Our team will contact you.'
                  : `This price change is ${String(rev.status).replace(/_/g, ' ')}.`}
              </p>
              <Link href={`/bookings/${bookingId}`} className="btn btn-forest btn-sm" style={{ marginTop: 16, display: 'inline-flex' }}>Go to booking</Link>
            </div>
          )}

          {rev && pending && (
            <div style={{ background: 'var(--bg-card)', borderRadius: 24, padding: 24, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 18 }}>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-2)', lineHeight: 1.6, margin: 0 }}>
                Our team updated the extra charges on this booking. Please accept the new price to pay, or decline to keep the original price (our team will then contact you).
              </p>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div><div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>WAS</div><div style={{ fontSize: '1.3rem', fontWeight: 800, textDecoration: 'line-through', color: 'var(--text-muted)' }}>{inr(rev.before_total)}</div></div>
                <div style={{ fontSize: '1.3rem', color: 'var(--text-muted)' }}>→</div>
                <div><div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>NEW TOTAL (INCL. GST)</div><div style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--forest)' }}>{inr(rev.after_total)}</div></div>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Surcharges title="Extra charges before" rows={Array.isArray(rev.surcharges_before) ? rev.surcharges_before : []} />
                <Surcharges title="Extra charges now" rows={Array.isArray(rev.surcharges_after) ? rev.surcharges_after : []} />
              </div>
              {lines.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>New bill</div>
                  {lines.map((l: any, i: number) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.85rem', marginBottom: 4 }}>
                      <span style={{ color: 'var(--text-2)' }}>{l.description}{Number(l.qty) > 1 ? ` × ${l.qty}` : ''} <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>GST {l.gst_rate}%</span></span>
                      <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{inr(l.total)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button onClick={decline} disabled={!!busy} className="btn btn-outline" style={{ flex: '1 1 160px', justifyContent: 'center' }}>{busy === 'decline' ? 'Declining…' : 'Decline'}</button>
                <button onClick={accept} disabled={!!busy} className="btn btn-primary" style={{ flex: '2 1 220px', justifyContent: 'center' }}>{busy === 'accept' ? 'Accepting…' : `Accept ${inr(rev.after_total)}`}</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
