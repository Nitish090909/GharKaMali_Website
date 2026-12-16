'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/store/auth';
import { getCustomerRequests, createCustomerRequest, respondToRequestQuote, REQUEST_CATEGORIES } from '@/lib/api';

// Customer requests (flowers, pots, repotting, garden work …) raised by the
// customer or logged by the gardener on a visit. Our team acknowledges them and,
// for paid work, sends a quote the customer approves or rejects here.

const STATUS: Record<string, [string, string, string]> = {
  requested: ['Sent', '#FEF9C3', '#92400E'],
  acknowledged: ['Seen by our team', '#DBEAFE', '#1E40AF'],
  quoted: ['Quote ready', '#FFEDD5', '#9A3412'],
  approved: ['Approved', '#DCFCE7', '#14532D'],
  completed: ['Done', '#DCFCE7', '#16A34A'],
  rejected: ['Closed', '#F3F4F6', '#4B5563'],
};
const catLabel = (k: string) => REQUEST_CATEGORIES.find(c => c.key === k)?.label ?? String(k || '').replace(/_/g, ' ');

export default function RequestsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { isAuthenticated, isLoading } = useAuth();
  const [category, setCategory] = useState('');
  const [details, setDetails] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace('/login?next=/requests'); }, [isAuthenticated, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isLoading: loading } = useQuery<any[]>({
    queryKey: ['customer-requests'],
    queryFn: getCustomerRequests,
    enabled: isAuthenticated,
  });
  const rows = Array.isArray(data) ? data : [];

  const createMut = useMutation({
    mutationFn: () => createCustomerRequest({ category, details: details.trim() || undefined }),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Request sent. Our team will get back to you.');
      setCategory(''); setDetails(''); setFormOpen(false);
      qc.invalidateQueries({ queryKey: ['customer-requests'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Could not send your request'),
  });

  const respondMut = useMutation({
    mutationFn: (v: { id: number; action: 'approve' | 'reject' }) => respondToRequestQuote(v.id, v.action),
    onSuccess: (res: any) => { toast.success(res?.message || 'Thanks, saved.'); qc.invalidateQueries({ queryKey: ['customer-requests'] }); },
    onError: (e: any) => toast.error(e?.message || 'Could not save your answer'),
  });

  return (
    <>
      <Navbar />
      <div style={{ paddingTop: 'calc(var(--nav-h) + 32px)', minHeight: '100svh', paddingBottom: 80 }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 'clamp(1.5rem,3vw,2rem)', color: 'var(--forest)', margin: 0 }}>My Requests</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '4px 0 0' }}>Plants, pots, repotting and other things you&apos;ve asked us for.</p>
            </div>
            <button onClick={() => setFormOpen(o => !o)} className="btn btn-forest btn-sm">{formOpen ? 'Close' : 'New request'}</button>
          </div>

          {formOpen && (
            <div style={{ background: 'var(--bg-card)', borderRadius: 20, padding: 20, border: '1px solid var(--border)', marginBottom: 20 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {REQUEST_CATEGORIES.map(c => (
                  <button key={c.key} type="button" onClick={() => setCategory(c.key)}
                    style={{ padding: '6px 12px', borderRadius: 99, border: `1.5px solid ${category === c.key ? 'var(--forest)' : 'var(--border)'}`, background: category === c.key ? 'var(--forest)' : '#fff', color: category === c.key ? '#fff' : 'var(--text-2)', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                    {c.label}
                  </button>
                ))}
              </div>
              <textarea className="form-input" rows={3} placeholder="Details (optional)" value={details} onChange={e => setDetails(e.target.value.slice(0, 1000))} style={{ resize: 'vertical' }} />
              <button onClick={() => createMut.mutate()} disabled={!category || createMut.isPending} className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
                {createMut.isPending ? 'Sending…' : 'Send request'}
              </button>
            </div>
          )}

          {(isLoading || loading) && Array(3).fill(null).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 18, marginBottom: 12 }} />)}

          {!loading && rows.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No requests yet. Need flowers, pots or repotting? Tap <strong>New request</strong>.
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {rows.map(r => {
              const [label, bg, color] = STATUS[r.status] ?? [String(r.status), '#F3F4F6', '#4B5563'];
              const quote = Number(r.quote_amount_paise) > 0 ? Number(r.quote_amount_paise) / 100 : null;
              return (
                <div key={r.id} style={{ background: 'var(--bg-card)', borderRadius: 18, padding: '16px 18px', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 800, color: 'var(--forest)' }}>{catLabel(r.category)}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                        {r.created_role === 'gardener' ? ' · logged by your gardener' : ''}
                        {r.booking_id ? <> · <Link href={`/bookings/${r.booking_id}`} style={{ color: 'var(--forest)' }}>visit</Link></> : null}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '4px 12px', borderRadius: 99, background: bg, color }}>{label}</span>
                  </div>
                  {r.details && <p style={{ fontSize: '0.86rem', color: 'var(--text-2)', margin: '10px 0 0', lineHeight: 1.6, whiteSpace: 'pre-line' }}>{r.details}</p>}
                  {quote != null && (
                    <div style={{ marginTop: 10, fontSize: '0.88rem', fontWeight: 700, color: 'var(--forest)' }}>Quote: ₹{quote.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                  )}
                  {r.status === 'quoted' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button onClick={() => respondMut.mutate({ id: r.id, action: 'reject' })} disabled={respondMut.isPending} className="btn btn-outline btn-sm">Decline</button>
                      <button onClick={() => respondMut.mutate({ id: r.id, action: 'approve' })} disabled={respondMut.isPending} className="btn btn-forest btn-sm">Approve quote</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
