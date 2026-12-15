'use client';
// Autopay: a Razorpay UPI Autopay / card token that pays a monthly-plan renewal
// when the wallet can't cover it. Setup is a ₹1 authorisation (refunded) through
// the same Checkout script used for payments.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/store/auth';
import { getAutopay, cancelAutopay, AutopayInfo } from '@/lib/api';
import { setupAutopayWithRazorpay } from '@/lib/razorpay';
import { autopayLabel } from '@/components/RenewalPanel';

const IcRepeat = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>;
const IcUpi    = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>;
const IcCard   = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>;
const IcShield = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;

const METHOD_INFO: Record<string, { title: string; desc: string; Icon: () => JSX.Element }> = {
  upi:  { title: 'UPI Autopay', desc: 'Approve once in your UPI app (GPay, PhonePe, Paytm…). Your app confirms it within a few minutes.', Icon: IcUpi },
  card: { title: 'Debit / credit card', desc: 'Save a card for renewals. Confirmed right away.', Icon: IcCard },
};

const inr = (n: number) => Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function AutopayPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { isAuthenticated, isLoading } = useAuth();
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [working, setWorking] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login?redirect=/autopay');
  }, [isAuthenticated, isLoading, router]);

  const { data, isLoading: aLoad, isError, refetch } = useQuery<AutopayInfo>({
    queryKey: ['autopay'],
    queryFn: getAutopay,
    enabled: isAuthenticated,
  });

  const autopay = data?.autopay ?? null;
  const methods = (data?.methods?.length ? data.methods : ['upi', 'card']).filter(m => m in METHOD_INFO) as ('upi' | 'card')[];
  const showSetup = !autopay || changing;

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['autopay'] });
    qc.invalidateQueries({ queryKey: ['renewal'] });
  };

  const startSetup = async () => {
    setWorking(true);
    setNotice(null);
    try {
      const r = await setupAutopayWithRazorpay(method);
      if (r.ok) {
        const active = r.autopay?.status === 'active';
        const text = r.message || (active ? 'Autopay is on' : 'Autopay requested — your bank or UPI app will confirm shortly');
        if (active) toast.success(text); else toast(text, { icon: '⏳' });
        setNotice({ tone: active ? 'ok' : 'info', text: `${text}. The ₹1 verification charge will be refunded.` });
        setChanging(false);
        refreshAll();
      } else if (r.cancelled) {
        toast('Autopay setup cancelled', { icon: '⚠️' });
      } else {
        toast.error(r.message || 'Autopay setup failed');
      }
    } finally {
      setWorking(false);
    }
  };

  const turnOff = async () => {
    setWorking(true);
    try {
      const r = await cancelAutopay();
      toast.success(r?.message || 'Autopay turned off');
      setConfirmOff(false);
      setNotice(null);
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message || 'Could not turn off autopay');
    } finally {
      setWorking(false);
    }
  };

  if (isLoading) return null;

  return (
    <>
      <Navbar />
      <div style={{ background: 'transparent', paddingTop: 'var(--nav-h)', minHeight: '100svh', position: 'relative' }}>
        <div className="hero-bg-grid" />
        <div className="hero-orb hero-orb-1" style={{ opacity: 0.15 }} />

        {/* Hero */}
        <div style={{ padding: 'clamp(40px,8vw,64px) 0 clamp(72px,12vw,96px)', position: 'relative', borderBottom: '1px solid var(--border)' }}>
          <div className="container" style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)' }}>
                <IcRepeat />
              </div>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--sage)', letterSpacing: '0.15em', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>Autopay</span>
            </div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem,4vw,2.8rem)', fontWeight: 900, color: 'var(--forest)', letterSpacing: '-0.02em', margin: '0 0 12px' }}>
              Autopay for your monthly plan
            </h1>
            <p style={{ color: 'var(--sage)', fontSize: '1rem', lineHeight: 1.7, fontWeight: 500, maxWidth: 620, margin: 0 }}>
              Your monthly plan renews from your wallet. If the wallet is short on renewal day, we charge your UPI or card autopay instead — so your visits never stop.
            </p>
          </div>
        </div>

        <div className="container" style={{ marginTop: -44, paddingBottom: 80, position: 'relative', zIndex: 10 }}>
          <div style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 20 }}>

            {notice && (
              <div style={{ background: notice.tone === 'ok' ? '#DCFCE7' : 'var(--bg-elevated)', border: `1px solid ${notice.tone === 'ok' ? '#86EFAC' : 'var(--border-gold)'}`, borderRadius: 20, padding: '16px 20px', fontSize: '0.9rem', fontWeight: 700, color: notice.tone === 'ok' ? '#166534' : 'var(--forest)', lineHeight: 1.6 }}>
                {notice.text}
                {notice.tone === 'info' && (
                  <button type="button" onClick={() => refetch()} style={{ marginLeft: 8, background: 'none', border: 'none', padding: 0, color: 'var(--forest)', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit' }}>
                    Check status
                  </button>
                )}
              </div>
            )}

            {aLoad ? (
              <div className="card skeleton" style={{ height: 260, borderRadius: 28 }} />
            ) : isError ? (
              <div className="card" style={{ borderRadius: 28, padding: 32, textAlign: 'center' }}>
                <div style={{ fontWeight: 800, color: 'var(--forest)', marginBottom: 12 }}>We couldn&apos;t load your autopay settings.</div>
                <button onClick={() => refetch()} className="btn btn-outline btn-sm">Try again</button>
              </div>
            ) : (
              <>
                {/* Current mandate */}
                {autopay && (
                  <div className="card" style={{ borderRadius: 28, padding: 'clamp(24px,4vw,32px)', border: '2px solid var(--gold)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                        <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', flexShrink: 0 }}>
                          {autopay.method === 'card' ? <IcCard /> : <IcUpi />}
                        </div>
                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.3rem', color: 'var(--forest)' }}>{METHOD_INFO[autopay.method]?.title ?? 'Autopay'}</div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--sage)', marginTop: 2 }}>{autopayLabel(autopay)}</div>
                        </div>
                      </div>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 14px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', background: '#DCFCE7', color: '#16A34A', border: '1px solid #16A34A40' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16A34A' }} /> On
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16, padding: '16px 20px', background: 'var(--bg-elevated)', borderRadius: 20, border: '1px solid var(--border)', marginBottom: 20 }}>
                      <div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>Used when</div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--forest)' }}>Wallet is short on renewal day</div>
                      </div>
                      {autopay.max_amount > 0 && (
                        <div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>Limit per charge</div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--forest)' }}>Up to ₹{inr(autopay.max_amount)}</div>
                        </div>
                      )}
                      {autopay.created_at && (
                        <div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: 4 }}>Set up on</div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--forest)' }}>{new Date(autopay.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      {!changing && (
                        <button onClick={() => setChanging(true)} disabled={working} className="btn btn-outline btn-sm" style={{ padding: '10px 18px' }}>Change method</button>
                      )}
                      <button onClick={() => setConfirmOff(true)} disabled={working} className="btn btn-outline btn-sm" style={{ padding: '10px 18px', borderColor: '#FCA5A5', color: '#DC2626' }}>Turn off autopay</button>
                    </div>
                  </div>
                )}

                {/* Setup */}
                {showSetup && (
                  <div className="card" style={{ borderRadius: 28, padding: 'clamp(24px,4vw,32px)' }}>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.4rem', color: 'var(--forest)', margin: '0 0 6px' }}>
                      {autopay ? 'Switch autopay method' : 'Turn on autopay'}
                    </h2>
                    <p style={{ color: 'var(--sage)', fontSize: '0.9rem', fontWeight: 600, lineHeight: 1.6, margin: '0 0 20px' }}>
                      Choose how renewals should be paid when your wallet runs short.
                    </p>

                    {data && !data.available ? (
                      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 16, padding: '14px 18px', fontSize: '0.88rem', fontWeight: 700, color: 'var(--forest)' }}>
                        Autopay isn&apos;t available right now. Keep your <Link href="/wallet" style={{ color: 'var(--forest)', textDecoration: 'underline' }}>wallet</Link> topped up to renew your plan.
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'grid', gap: 12, marginBottom: 20 }}>
                          {methods.map(m => {
                            const info = METHOD_INFO[m];
                            const sel = method === m;
                            return (
                              <button key={m} type="button" onClick={() => setMethod(m)}
                                style={{ display: 'flex', gap: 16, alignItems: 'center', textAlign: 'left', padding: '18px 20px', borderRadius: 20, border: `2px solid ${sel ? 'var(--forest)' : 'var(--border)'}`, background: sel ? 'rgba(3,65,26,0.04)' : '#fff', cursor: 'pointer', transition: 'all 0.2s var(--ease)', fontFamily: 'inherit' }}>
                                <span style={{ width: 22, height: 22, borderRadius: '50%', border: `2px solid ${sel ? 'var(--forest)' : 'var(--border-mid)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                  {sel && <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--forest)' }} />}
                                </span>
                                <span style={{ color: 'var(--forest)', display: 'flex', flexShrink: 0 }}><info.Icon /></span>
                                <span style={{ flex: 1, minWidth: 0 }}>
                                  <span style={{ display: 'block', fontWeight: 900, fontSize: '1rem', color: 'var(--forest)', marginBottom: 3 }}>{info.title}</span>
                                  <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--sage)', lineHeight: 1.5 }}>{info.desc}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 16, padding: '12px 16px', marginBottom: 20, fontSize: '0.82rem', fontWeight: 600, color: 'var(--forest)', lineHeight: 1.6 }}>
                          We charge <strong>₹1</strong> to verify your {method === 'card' ? 'card' : 'UPI ID'} — it&apos;s refunded automatically.
                          {data?.max_amount ? <> Renewals are only ever charged for your plan amount, up to ₹{inr(data.max_amount)}.</> : null}
                        </div>

                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                          {autopay && changing && (
                            <button onClick={() => setChanging(false)} disabled={working} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
                          )}
                          <button onClick={startSetup} disabled={working} className="btn btn-primary btn-lg" style={{ flex: 2, justifyContent: 'center', boxShadow: 'var(--sh-md)' }}>
                            {working ? <><div className="btn-spinner" /> Opening…</> : `Set up ${METHOD_INFO[method].title}`}
                          </button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16, fontSize: '0.75rem', color: 'var(--earth)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                          <IcShield /> SECURED BY RAZORPAY
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div style={{ fontSize: '0.85rem', color: 'var(--sage)', fontWeight: 600, lineHeight: 1.7 }}>
                  Prefer to pay from your wallet? <Link href="/wallet" style={{ color: 'var(--forest)', fontWeight: 800, textDecoration: 'underline' }}>Top up your wallet</Link> before your renewal date. See renewal dates on <Link href="/subscriptions" style={{ color: 'var(--forest)', fontWeight: 800, textDecoration: 'underline' }}>My Subscriptions</Link>.
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {confirmOff && typeof document !== 'undefined' && createPortal(
        <div className="modal-bg" onClick={() => !working && setConfirmOff(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ background: '#fff', color: 'var(--forest)' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.6rem', textAlign: 'center', marginBottom: 12 }}>Turn off autopay?</h2>
            <p style={{ color: 'var(--sage)', textAlign: 'center', marginBottom: 32, fontSize: '1rem', lineHeight: 1.7, fontWeight: 500 }}>
              Renewals will then be paid only from your wallet. If it&apos;s short on renewal day, your monthly visits may stop.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setConfirmOff(false)} disabled={working} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>Keep autopay</button>
              <button onClick={turnOff} disabled={working}
                style={{ flex: 2, justifyContent: 'center', display: 'flex', alignItems: 'center', padding: '14px', borderRadius: 99, background: '#DC2626', color: '#fff', border: 'none', fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1rem', cursor: 'pointer', opacity: working ? 0.6 : 1, boxShadow: 'var(--sh-md)' }}>
                {working ? 'Turning off…' : 'Yes, turn off'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <Footer />
    </>
  );
}
