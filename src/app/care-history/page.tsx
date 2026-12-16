'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/store/auth';
import { getVisitHistory } from '@/lib/api';

// The customer's plant-care history (GET /visits/history): completed visits with
// plant health, repeat issues, last compost / fertiliser / pest treatment and
// what is due next.

const fmt = (d?: string | null) => d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const card: React.CSSProperties = { background: 'var(--bg-card)', borderRadius: 20, padding: '18px 20px', border: '1px solid var(--border)' };
const h2: React.CSSProperties = { fontWeight: 800, fontSize: '1rem', color: 'var(--forest)', margin: '0 0 10px' };

export default function CareHistoryPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace('/login?next=/care-history'); }, [isAuthenticated, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isLoading: loading } = useQuery<any>({ queryKey: ['visit-history'], queryFn: getVisitHistory, enabled: isAuthenticated });
  const visits: any[] = data?.visits || [];
  const due: any[] = data?.due_soon || [];
  const repeat: any[] = data?.repeat_issues || [];
  const lasts = [
    ['Compost', data?.last_compost],
    ['Fertiliser', data?.last_fertilizer],
    ['Pest treatment', data?.last_pest_control],
  ] as [string, any][];

  return (
    <>
      <Navbar />
      <div style={{ paddingTop: 'calc(var(--nav-h) + 32px)', minHeight: '100svh', paddingBottom: 80 }}>
        <div className="container" style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 'clamp(1.5rem,3vw,2rem)', color: 'var(--forest)', margin: 0 }}>Plant Care History</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '4px 0 0' }}>Every completed visit, what was done and what&apos;s due next.</p>
          </div>

          {(isLoading || loading) && Array(3).fill(null).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 18 }} />)}

          {!loading && data && visits.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No completed visits yet. <Link href="/book" style={{ color: 'var(--forest)', fontWeight: 700 }}>Book a visit</Link>
            </div>
          )}

          {due.length > 0 && (
            <div style={card}>
              <h2 style={h2}>Due soon</h2>
              {due.map((d, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.86rem', marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-2)' }}>{d.label}</span>
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(d.due_date)}</span>
                </div>
              ))}
              <Link href="/book" className="btn btn-forest btn-sm" style={{ marginTop: 8, display: 'inline-flex' }}>Book a visit</Link>
            </div>
          )}

          {lasts.some(([, v]) => v) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              {lasts.filter(([, v]) => v).map(([label, v]) => (
                <div key={label} style={card}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Last {label.toLowerCase()}</div>
                  <div style={{ fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>{fmt(v.applied_at || v.visit_date)}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>{v.item}{v.quantity ? ` · ${v.quantity}${v.unit ? ` ${v.unit}` : ''}` : ''}</div>
                </div>
              ))}
            </div>
          )}

          {repeat.length > 0 && (
            <div style={{ ...card, background: '#fff8e1', border: '1.5px solid #f5c842' }}>
              <h2 style={{ ...h2, color: '#7a5c00' }}>Coming back again</h2>
              {repeat.map((r, i) => (
                <div key={i} style={{ fontSize: '0.86rem', color: '#7a5c00', marginBottom: 4 }}>
                  <strong style={{ textTransform: 'capitalize' }}>{r.label}</strong> — seen on {r.visits} visits ({fmt(r.first_seen)} to {fmt(r.last_seen)})
                </div>
              ))}
            </div>
          )}

          {visits.map(v => (
            <Link key={v.booking_id} href={`/bookings/${v.booking_id}`} style={{ ...card, display: 'flex', gap: 14, textDecoration: 'none', color: 'inherit' }}>
              {v.thumbnail && <img src={v.thumbnail} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 12, flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, color: 'var(--forest)' }}>{fmt(v.visit_date)}</span>
                  {v.plant_health_label && <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--forest-mid)' }}>{v.plant_health_label}</span>}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {v.booking_number}{v.gardener?.name ? ` · ${v.gardener.name}` : ''}
                  {v.treatments > 0 ? ` · ${v.treatments} treatment${v.treatments > 1 ? 's' : ''}` : ''}
                  {(v.photos?.before || 0) + (v.photos?.after || 0) > 0 ? ` · ${(v.photos?.before || 0) + (v.photos?.after || 0)} photos` : ''}
                </div>
                {(v.conditions || []).filter((c: string) => c !== 'healthy').length > 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 4, textTransform: 'capitalize' }}>{v.conditions.filter((c: string) => c !== 'healthy').map((c: string) => c.replace(/_/g, ' ')).join(', ')}</div>
                )}
                {v.next_action && <div style={{ fontSize: '0.8rem', color: 'var(--forest)', marginTop: 4 }}>Next: {v.next_action}{v.next_action_date ? ` (${fmt(v.next_action_date)})` : ''}</div>}
              </div>
            </Link>
          ))}
        </div>
      </div>
      <Footer />
    </>
  );
}
