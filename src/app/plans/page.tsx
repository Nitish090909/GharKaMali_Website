'use client';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { getPlans, getFaqs } from '@/lib/api';
import { planSlug } from '@/lib/slug';
import { cleanPlanDescription, planCoverageText, getPlanPrice, priceSuffix } from '@/lib/planHelpers';
import SmoothScrollProvider from '@/components/SmoothScrollProvider';
import { useLocation } from '@/store/location';

const IcArrow = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>;
const IcCheck = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="3.5"><polyline points="20 6 9 17 4 12"/></svg>;
const IcX = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--err)" strokeWidth="3.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
const IcShield = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
const IcChevronLeft = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>;
const IcChevronRight = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>;

// Qualitative feature rows (checkmarks). These describe tiers in increasing order
// of richness, so they're derived per-column from the plan's position rather than
// keyed to specific plan names (plan names/count can change).
//   minTier: 0-based index of the first column where the feature is included.
const COMPARE_FEATURES = [
  { label: 'Certified & verified plant expert', minTier: 0 },
  { label: 'Before & after photo proof', minTier: 0 },
  { label: 'Live GPS tracking', minTier: 0 },
  { label: 'Plant health report', minTier: 1 },
  { label: 'Priority scheduling', minTier: 2 },
  { label: 'Dedicated plant expert', minTier: 2 },
  { label: 'Free fertilizer application', minTier: 1 },
  { label: '24/7 WhatsApp support', minTier: 2 },
];

// Numeric rows whose values come straight from the real plan data (source of
// truth), so they can never drift from what the plans actually offer.
const COMPARE_NUMERIC = [
  { label: 'Visits per month', value: (p: any) => (p?.visits_per_month ? String(p.visits_per_month) : '—') },
  { label: 'Max plants covered', value: (p: any) => (p?.max_plants ? String(p.max_plants) : 'Unlimited') },
];

const DEFAULT_FAQS = [
  { q: 'Can I change or cancel my plan anytime?', a: 'Yes. You can pause or cancel your subscription at any time with no questions asked. There are no lock-in periods or cancellation fees.' },
  { q: 'Are your plant experts background-verified?', a: 'Absolutely. Every plant expert goes through a thorough background check, skill assessment, and training program before being assigned to customers.' },
  { q: "What if I'm not satisfied with the visit?", a: "We offer a 100% satisfaction guarantee. If you're not happy, we'll send a replacement plant expert free of charge within 24 hours." },
  { q: 'How does the live tracking work?', a: "Once your plant expert starts their journey, you'll get a live map link showing their real-time location. You'll also receive WhatsApp updates at every milestone." },
  { q: 'Can I request the same plant expert every visit?', a: 'Yes, on our Premium plan you get a dedicated plant expert who learns your garden over time. Standard and Basic plans try to maintain consistency but cannot guarantee the same plant expert.' },
];

function CheckCell({ val }: { val: boolean | string }) {
  if (typeof val === 'string') return <span style={{ fontWeight: 800, color: 'var(--forest)', fontSize: '0.9rem' }}>{val}</span>;
  return val
    ? <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(22, 163, 74, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}><IcCheck/></div>
    : <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}><IcX/></div>;
}

function PlanCarousel({ items }: { items: any[] }) {
  const { zone } = useLocation();
  const [isMobile, setIsMobile] = useState(false);

  // Bounded desktop state — no looping
  const copies = 7;
  const mid = items.length * Math.floor(copies / 2);
  const [activeIdx, setActiveIdx] = useState(mid);
  const [isJumping, setIsJumping] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check, { passive: true });
    return () => window.removeEventListener('resize', check);
  }, []);

  const realIdx = activeIdx - mid; // 0-based real index
  const canPrev = realIdx > 0;
  const canNext = realIdx < items.length - 1;

  const handlePrev = () => { if (canPrev) setActiveIdx(p => p - 1); };
  const handleNext = () => { if (canNext) setActiveIdx(p => p + 1); };

  // ── Mobile: horizontal scroll snap (ends at last card) ──
  if (isMobile) {
    return (
      <div style={{ margin: '0 -20px', padding: '20px 0 32px' }}>
        <div style={{ display: 'flex', overflowX: 'auto', gap: 16, padding: '8px 20px 16px', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
          {items.map((plan: any, i: number) => {
            const isDark = plan.name?.toLowerCase().includes('standard');
            return (
              <div key={plan.id || i} style={{ flexShrink: 0, width: 'calc(100vw - 60px)', maxWidth: 360, scrollSnapAlign: 'center', background: isDark ? 'var(--forest)' : '#fff', borderRadius: 28, border: `1.5px solid ${isDark ? 'transparent' : 'var(--border-gold)'}`, padding: '32px 24px', boxShadow: isDark ? 'var(--sh-xl)' : 'var(--sh-md)', position: 'relative' }}>
                {isDark && <div style={{ position: 'absolute', top: 14, right: 20, background: 'var(--gold)', color: 'var(--forest)', padding: '4px 14px', borderRadius: 99, fontSize: '0.62rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.08em' }}>FEATURED</div>}
                <div style={{ fontSize: '0.68rem', fontWeight: 600, color: isDark ? 'rgba(255,255,255,0.55)' : 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.16em', marginBottom: 10 }}>{plan.plan_type}</div>
                <h3 style={{ fontSize: '1.8rem', fontWeight: 700, color: isDark ? '#fff' : 'var(--forest)', marginBottom: 10, letterSpacing: '-0.02em' }}>{plan.name}</h3>
                <p style={{ color: isDark ? 'rgba(255,255,255,0.65)' : 'var(--text-2)', fontSize: '0.9rem', marginBottom: planCoverageText(plan) ? 12 : 24, lineHeight: 1.7 }}>{cleanPlanDescription(plan.description) || 'Professional botanical care for your space.'}</p>
                {plan.plan_type === 'subscription' && planCoverageText(plan) && (
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: isDark ? 'var(--gold)' : 'var(--forest)', marginBottom: 24 }}>🌿 {planCoverageText(plan)}</div>
                )}
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, marginBottom: 28, flexWrap: 'wrap', maxWidth: '100%', overflow: 'hidden' }}>
                  <span style={{ fontSize: 'clamp(1.6rem, 7vw, 2.4rem)', fontWeight: 700, color: isDark ? 'var(--gold)' : 'var(--forest)', lineHeight: 0.95, wordBreak: 'break-word' }}>
                    ₹{getPlanPrice(plan, zone)}
                  </span>
                  <span style={{ fontSize: 'clamp(0.85rem, 2.5vw, 1rem)', color: isDark ? 'rgba(255,255,255,0.35)' : 'var(--sage)', fontWeight: 700, flexShrink: 0 }}>{priceSuffix(plan)}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
                  {(Array.isArray(plan.features) ? plan.features : []).slice(0, 4).map((f: string, idx: number) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.85rem', color: isDark ? 'rgba(255,255,255,0.8)' : 'var(--forest)', fontWeight: 600 }}>
                      <span style={{ color: isDark ? 'var(--gold)' : 'var(--forest)', opacity: 0.8 }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><polyline points="20 6 9 17 4 12"/></svg></span>
                      {f}
                    </div>
                  ))}
                </div>
                <Link href={plan.plan_type === 'subscription' ? '/book/monthly' : `/book/${planSlug(plan)}`} className={`btn ${isDark ? 'btn-gold' : 'btn-forest'}`} style={{ width: '100%', justifyContent: 'center', padding: '16px', fontSize: '0.9rem', fontWeight: 800, borderRadius: 18 }}>
                  {plan.plan_type === 'subscription' ? 'Subscribe Now' : 'Book Now'}
                </Link>
              </div>
            );
          })}
        </div>
        <p style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-faint)', fontWeight: 600, letterSpacing: '0.08em', marginTop: 4, textTransform: 'uppercase' }}>← Swipe to explore →</p>
      </div>
    );
  }

  // ── Desktop: original 3D carousel, bounded (no loop) ──
  const multiItems = Array(copies).fill(items).flat();
  const cardWidth = 360;
  const gap = 32;
  const step = cardWidth + gap;

  return (
    <section style={{ overflowX: 'hidden', overflowY: 'visible', padding: '100px 0', position: 'relative', background: 'transparent' }}>
      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '100vw', height: '800px', background: 'radial-gradient(circle at center, rgba(3,65,26,0.02) 0%, transparent 60%)', pointerEvents: 'none' }} />

      {/* Nav Controls */}
      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '100%', maxWidth: '1200px', display: 'flex', justifyContent: 'space-between', zIndex: 100, pointerEvents: 'none' }}>
        <button
          onClick={handlePrev}
          className="p-nav-btn p-nav-prev"
          disabled={!canPrev}
          style={{ pointerEvents: 'auto', opacity: canPrev ? 1 : 0.25, cursor: canPrev ? 'pointer' : 'default' }}
        ><IcArrow /></button>
        <button
          onClick={handleNext}
          className="p-nav-btn p-nav-next"
          disabled={!canNext}
          style={{ pointerEvents: 'auto', opacity: canNext ? 1 : 0.25, cursor: canNext ? 'pointer' : 'default' }}
        ><IcArrow /></button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', position: 'relative', minHeight: 660, alignItems: 'center' }}>
        <motion.div
          animate={{ x: -(activeIdx * step) }}
          transition={isJumping ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 30, mass: 1 }}
          style={{ display: 'flex', gap: gap, alignItems: 'center', position: 'absolute', left: `calc(50% - ${cardWidth/2}px)` }}
        >
          {multiItems.map((plan, i) => {
            const isCenter = i === activeIdx;
            const isDark = plan.name?.toLowerCase().includes('standard');
            const cardReal = i - mid;
            const inBounds = cardReal >= 0 && cardReal <= items.length - 1;
            return (
              <motion.div
                key={`${plan.id}-${i}`}
                initial={false}
                animate={{
                  scale: isCenter ? 1.08 : 0.85,
                  opacity: isCenter ? 1 : (inBounds ? 0.45 : 0),
                  y: isCenter ? 0 : 25,
                  rotateY: isCenter ? 0 : (i < activeIdx ? 12 : -12),
                  z: isCenter ? 80 : 0
                }}
                transition={{ type: 'spring', stiffness: 240, damping: 28 }}
                style={{ width: cardWidth, flexShrink: 0, cursor: inBounds && !isCenter ? 'pointer' : 'default', pointerEvents: inBounds ? 'auto' : 'none' }}
                onClick={() => {
                  if (!inBounds) return;
                  setActiveIdx(i);
                }}
              >
                <div className={`p-card ${isDark ? 'dark' : ''}`} style={{
                  background: isDark ? 'var(--forest)' : '#fff',
                  borderRadius: 40,
                  border: isCenter ? '2.5px solid var(--gold)' : '1px solid var(--border)',
                  padding: '52px 40px',
                  minHeight: 620,
                  width: '100%',
                  boxSizing: 'border-box',
                  display: 'flex', flexDirection: 'column',
                  boxShadow: isCenter ? '0 60px 120px rgba(3,65,26,0.3), 0 0 45px rgba(201,168,76,0.2)' : 'var(--sh-sm)',
                  transition: 'border 0.4s var(--ease)',
                  position: 'relative', overflow: 'visible'
                }}>
                  {isCenter && (
                    <div style={{ position: 'absolute', top: 16, right: 32, background: 'var(--gold)', color: 'var(--forest)', padding: '7px 20px', borderRadius: 99, fontSize: '0.68rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.08em', zIndex: 20 }}>
                      FEATURED PLAN
                    </div>
                  )}
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: isDark ? 'rgba(255,255,255,0.6)' : 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.18em', marginBottom: 14 }}>{plan.plan_type}</div>
                  <h3 style={{ fontSize: '2.2rem', fontWeight: 700, color: isDark ? '#fff' : 'var(--forest)', marginBottom: 16, letterSpacing: '-0.03em', lineHeight: 1.05 }}>{plan.name}</h3>
                  <p style={{ color: isDark ? 'rgba(255,255,255,0.7)' : 'var(--text-2)', fontSize: '1rem', marginBottom: planCoverageText(plan) ? 14 : 40, lineHeight: 1.7, flexShrink: 0 }}>{cleanPlanDescription(plan.description) || 'Premium botanical luxury for your flourishing space.'}</p>
                  {plan.plan_type === 'subscription' && planCoverageText(plan) && (
                    <div style={{ fontSize: '0.9rem', fontWeight: 800, color: isDark ? 'var(--gold)' : 'var(--forest)', marginBottom: 40 }}>🌿 {planCoverageText(plan)}</div>
                  )}
                  <div style={{ marginBottom: 28, maxWidth: '100%', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', maxWidth: '100%' }}>
                      <span style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', fontWeight: 700, color: isDark ? 'var(--gold)' : 'var(--forest)', fontFamily: 'var(--font-display)', lineHeight: 0.95, wordBreak: 'break-word' }}>
                        ₹{getPlanPrice(plan, zone)}
                      </span>
                      <span style={{ fontSize: 'clamp(0.95rem, 1.6vw, 1.15rem)', color: isDark ? 'rgba(255,255,255,0.4)' : 'var(--sage)', fontWeight: 700, flexShrink: 0 }}>{priceSuffix(plan)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 28 }}>
                    {(Array.isArray(plan.features) ? plan.features : []).slice(0, 5).map((f: string, idx: number) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: '0.92rem', color: isDark ? 'rgba(255,255,255,0.8)' : 'var(--forest)', fontWeight: 700 }}>
                        <span style={{ color: isDark ? 'var(--gold)' : 'var(--forest)', opacity: 0.75 }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12"/></svg></span>
                        {f}
                      </div>
                    ))}
                  </div>
                  <Link href={plan.plan_type === 'subscription' ? '/book/monthly' : `/book/${planSlug(plan)}`} className={`btn ${isDark ? 'btn-gold' : 'btn-forest'}`} style={{ width: '100%', justifyContent: 'center', padding: '20px', fontSize: '1rem', fontWeight: 600, borderRadius: 24, marginTop: 'auto' }}>
                    {plan.plan_type === 'subscription' ? 'Subscribe Now' : 'Book Now'}
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      <style jsx>{`
        .p-nav-btn { width: 64px; height: 64px; border-radius: 50%; border: 1px solid var(--border-strong); background: #fff; color: var(--forest); cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: var(--sh-lg); transition: background 0.25s, color 0.25s, box-shadow 0.25s; }
        .p-nav-prev { transform: translateX(-10px) rotate(180deg); }
        .p-nav-next { transform: translateX(10px); }
        .p-nav-btn:hover:not(:disabled) { background: var(--forest); color: #fff; box-shadow: var(--sh-xl); }
        .p-card { transform-style: preserve-3d; }
      `}</style>
    </section>
  );
}

export default function PlansPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const { data: plansRaw, isLoading } = useQuery({ queryKey:['plans'], queryFn:getPlans });
  const { data: faqsRaw } = useQuery({ queryKey:['faqs'], queryFn:() => getFaqs() });
  
  const dynamicFaqs = Array.isArray(faqsRaw) ? faqsRaw : [];
  const FAQS = dynamicFaqs.length > 0 ? dynamicFaqs.map((f: any) => ({ q: f.question, a: f.answer })) : DEFAULT_FAQS;

  const plans: any[] = (plansRaw as any[]) ?? [];
  const subPlans = plans.filter((p:any) => p.plan_type === 'subscription');
  // Comparison table shows the monthly subscription tiers only — exclude One-Time
  // (ondemand) and the Annual variants (duration ~365 days / "-annual" slug).
  const isAnnual = (p:any) =>
    Number(p?.duration_days) >= 360 ||
    /-annual$/i.test(p?.slug || '') ||
    /\(annual\)/i.test(p?.name || '');
  const comparePlans = subPlans.filter((p:any) => !isAnnual(p));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef1 = useRef<HTMLDivElement>(null);
  const tableRef2 = useRef<HTMLDivElement>(null);

  const [colIdx1, setColIdx1] = useState(0); // For first table
  const [colIdx2, setColIdx2] = useState(0); // For second table
  const [isMobileView, setIsMobileView] = useState(false);

  useEffect(() => {
    const check = () => setIsMobileView(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if(!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const resize = () => { canvas.width = window.innerWidth; canvas.height = canvas.parentElement?.offsetHeight || 600; };
    resize(); window.addEventListener('resize', resize);
    const W = canvas.width, H = canvas.height;
    const pts = Array.from({length:30}, () => ({ x:Math.random()*W, y:Math.random()*H, r:60+Math.random()*120, o:0.02+Math.random()*0.05 }));
    let t = 0;
    const draw = () => {
      t += 0.008; ctx.clearRect(0,0,W,H);
      pts.forEach(p => {
        ctx.beginPath(); ctx.arc(p.x, p.y + Math.sin(t + p.x/100)*30, p.r, 0, Math.PI*2);
        ctx.strokeStyle = `rgba(3,65,26,${p.o})`; ctx.lineWidth = 1.5; ctx.stroke();
      });
      requestAnimationFrame(draw);
    };
    draw();
    return () => window.removeEventListener('resize', resize);
  }, []);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <SmoothScrollProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <Navbar />
      <div style={{ background: 'transparent', paddingTop:'var(--nav-h)', minHeight:'100svh' }}>
        
        {/* HERO — high-impact, value-led, matches brand reference */}
        <div className="plans-hero" style={{
          position:'relative',
          padding:'clamp(40px, 6vw, 72px) 0 clamp(72px, 10vw, 120px)',
          overflow:'hidden', textAlign:'center',
          background:'linear-gradient(180deg, #E4F1E8 0%, rgba(228,241,232,0.6) 40%, var(--bg) 100%)',
        }}>
          {/* Decorative orbs that draw the eye */}
          <div style={{ position:'absolute', top:'-10%', left:'-8%', width:'380px', height:'380px', borderRadius:'50%', background:'radial-gradient(circle, rgba(201,168,76,0.18) 0%, transparent 70%)', filter:'blur(40px)', pointerEvents:'none' }} />
          <div style={{ position:'absolute', top:'10%', right:'-8%', width:'420px', height:'420px', borderRadius:'50%', background:'radial-gradient(circle, rgba(3,65,26,0.12) 0%, transparent 70%)', filter:'blur(50px)', pointerEvents:'none' }} />
          <canvas ref={canvasRef} className="plans-hero-canvas" style={{ position:'absolute', inset:0, width:'100%', height:'100%' }} />

          <div className="container" style={{ position:'relative', zIndex:5 }}>
            {/* Overline */}
            <div style={{ display:'inline-flex', alignItems:'center', gap:10, background:'#fff', border:'1.5px solid var(--gold)', borderRadius:99, padding:'7px 22px', marginBottom:22, boxShadow:'0 4px 16px rgba(201,168,76,0.18)' }}>
              <span className="pulse-dot" />
              <span style={{ fontSize:'0.72rem', fontWeight:900, color:'var(--earth)', textTransform:'uppercase', letterSpacing:'0.28em' }}>Transparent Pricing</span>
            </div>

            {/* Headline */}
            <h1 style={{
              fontFamily:'var(--font-display)',
              fontSize:'clamp(2.2rem, 6vw, 4.2rem)',
              fontWeight:900, color:'var(--forest)',
              margin:'0 0 18px',
              letterSpacing:'-0.035em', lineHeight:1.02,
            }}>
              Invest in your{' '}
              <span style={{
                fontStyle:'italic',
                background:'linear-gradient(135deg, var(--earth) 0%, var(--gold) 100%)',
                WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent', backgroundClip:'text',
              }}>
                garden&rsquo;s
              </span>{' '}
              future<span style={{ color:'var(--earth)' }}>.</span>
            </h1>

            {/* Subtitle */}
            <p style={{
              fontSize:'clamp(0.95rem, 1.4vw, 1.12rem)',
              color:'var(--text-2)', maxWidth:620,
              margin:'0 auto 24px', lineHeight:1.7, fontWeight:500,
            }}>
              Certified plant experts, fair and transparent pricing, and a satisfaction promise.
              Pick a plan that fits your green space — <strong style={{ color:'var(--forest)' }}>change or cancel anytime</strong>.
            </p>

            {/* Trust strip — gives the eye somewhere to land */}
            <div style={{ display:'inline-flex', flexWrap:'wrap', justifyContent:'center', gap:'10px 22px', padding:'10px 22px', background:'rgba(255,255,255,0.7)', backdropFilter:'blur(8px)', border:'1px solid var(--border-gold)', borderRadius:99 }}>
              {[
                { ic:'✓', t:'No lock-in contracts' },
                { ic:'★', t:'Vetted specialists' },
                { ic:'💬', t:'WhatsApp updates' },
                { ic:'🛡', t:'Satisfaction promise' },
              ].map((b,i) => (
                <div key={i} style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:'0.78rem', fontWeight:700, color:'var(--forest)' }}>
                  <span style={{ color:'var(--earth)' }}>{b.ic}</span> {b.t}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="container" style={{ marginTop:'clamp(-80px, -8vw, -56px)', paddingBottom:'clamp(48px, 6vw, 80px)', position:'relative', zIndex:6 }}>
          {isLoading ? (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))', gap:32 }}>
              {[1,2,3].map(i => <div key={i} className="skeleton" style={{ height:560, borderRadius:40 }} />)}
            </div>
          ) : plans.length === 0 ? (
             <div style={{ textAlign:'center', padding:100, background:'#fff', borderRadius:40, border:'2px dashed var(--border-gold)' }}>
               <h3 style={{ color:'var(--forest)', fontSize:'1.5rem', fontWeight:900 }}>Crafting premium plans...</h3>
               <p style={{ color:'var(--sage)', marginTop:12 }}>Contact our concierge for bespoke garden care.</p>
             </div>
          ) : (
             <PlanCarousel items={plans} />
          )}

          {/* Guarantee Banner */}
          <div className="guarantee-premium" style={{ marginTop: 80, padding: '48px 56px', background: '#fff', border: '2px solid var(--gold)', borderRadius: 40, display: 'flex', gap: 40, alignItems: 'center', flexWrap: 'wrap', boxShadow: 'var(--sh-lg)', position:'relative', overflow:'hidden' }}>
            <div className="guarantee-icon" style={{ width: 72, height: 72, borderRadius: 24, background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', flexShrink: 0, border:'1.5px solid var(--border-gold)' }}><IcShield/></div>
            <div style={{ flex: 1 }}>
              <h3 style={{ fontWeight: 700, fontSize: '1.4rem', marginBottom: 8, color: 'var(--forest)' }}>100% Satisfaction Guarantee</h3>
              <p style={{ color: 'var(--sage)', fontSize: '1rem', lineHeight: 1.8, fontWeight:500 }}>Not completely wowed by your visit? We’ll send a replacement expert free of charge within 24 hours. Your garden’s happiness is our priority.</p>
            </div>
            <a href="https://wa.me/919643701701" className="btn btn-primary" style={{ padding:'18px 36px', borderRadius:18, fontWeight:900 }}>Discuss with Concierge</a>
          </div>

          {/* Professional vs Normal Gardener Comparison */}
          <div style={{ marginTop: 100 }}>
            <div style={{ textAlign:'center', marginBottom:52 }}>
              <span className="overline">Expertise Matters</span>
              <h2 className="display-2" style={{ color:'var(--forest)', marginTop:12 }}>Professional vs Normal Gardener</h2>
              <p style={{ color:'var(--text-2)', fontSize:'1.05rem', maxWidth:540, margin:'12px auto 0', lineHeight:1.7 }}>
                See how our professional gardeners deliver advanced care compared to regular service.
              </p>
            </div>
            <div style={{ position: 'relative' }}>
              {isMobileView && (
                <div style={{ position: 'absolute', top: 0, bottom: 0, left: -20, right: -20, pointerEvents: 'none', zIndex: 100 }}>
                  <button className="floating-nav-btn" onClick={() => setColIdx1(prev => Math.max(0, prev - 1))} style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 44, height: 44, opacity: colIdx1 === 0 ? 0 : 1, transition: 'all 0.3s', background: '#fff', boxShadow: '0 8px 30px rgba(0,0,0,0.12)', border: '1px solid var(--border)' }}><IcChevronLeft /></button>
                  <button className="floating-nav-btn" onClick={() => setColIdx1(prev => Math.min(1, prev + 1))} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 44, height: 44, opacity: colIdx1 === 1 ? 0 : 1, transition: 'all 0.3s', background: '#fff', boxShadow: '0 8px 30px rgba(0,0,0,0.12)', border: '1px solid var(--border)' }}><IcChevronRight /></button>
                </div>
              )}

              <div ref={tableRef1} className="no-scrollbar table-container-shadow" style={{ width:'100%', overflowX:'auto', WebkitOverflowScrolling:'touch' as any, position: 'relative' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr style={{ background:'var(--bg-sage)' }}>
                      <th className="sticky-col" style={{ padding:'18px 20px', textAlign:'left', fontWeight:600, color:'var(--forest)', fontSize:'0.9rem', whiteSpace: 'nowrap', background: 'var(--bg-sage)', zIndex: 12, borderRight: '2px solid var(--border-gold)' }}>Feature</th>
                      {(!isMobileView || colIdx1 === 0) && <th style={{ padding:'18px 20px', textAlign:'center', fontWeight:600, color:'var(--forest)', fontSize:'0.9rem', whiteSpace: 'normal', background: 'var(--bg-sage)', zIndex: 11 }}>Normal Gardener</th>}
                      {(!isMobileView || colIdx1 === 1) && <th style={{ padding:'18px 20px', textAlign:'center', fontWeight:600, color:'var(--earth)', fontSize:'0.9rem', whiteSpace: 'normal', background: 'var(--bg-sage)', zIndex: 11 }}>Professional Gardener</th>}
                    </tr>
                  </thead>
                <tbody>
                  {[
                    { feature: 'Plant health assessment', normal: '✕', professional: '✓' },
                    { feature: 'Soil testing & analysis', normal: '✕', professional: '✓' },
                    { feature: 'Pest & disease management', normal: 'Basic', professional: 'Advanced' },
                    { feature: 'Fertilization program', normal: 'Basic', professional: 'Advanced' },
                    { feature: 'Seasonal care planning', normal: '✕', professional: '✓' },
                    { feature: 'Pruning & trimming', normal: '✓', professional: '✓' },
                    { feature: 'Emergency support', normal: '✕', professional: '✓' },
                    { feature: 'Detailed visit reports', normal: '✕', professional: '✓' },
                  ].map((row, i) => (
                    <tr key={i} style={{ borderTop:'1px solid var(--border)', background: i % 2 === 0 ? '#fafcfa' : '#fff' }}>
                      <td className="sticky-col" style={{ padding:'16px 20px', fontWeight:500, color:'var(--forest)', fontSize:'0.88rem', whiteSpace: 'normal', background: i % 2 === 0 ? '#fafcfa' : '#fff', borderRight: '2px solid var(--border-gold)' }}>{row.feature}</td>
                      {(!isMobileView || colIdx1 === 0) && <td style={{ padding:'16px 20px', textAlign:'center', color: row.normal === '✓' ? 'var(--success)' : 'var(--text-2)', fontSize: '1rem', whiteSpace: 'normal' }}>{row.normal}</td>}
                      {(!isMobileView || colIdx1 === 1) && <td style={{ padding:'16px 20px', textAlign:'center', fontWeight:500, color: row.professional === '✓' ? 'var(--success)' : 'var(--forest)', fontSize: '1rem', whiteSpace: 'normal' }}>{row.professional}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

          {/* Comparison table */}
          {comparePlans.length >= 2 && (
            <div style={{ marginTop: 100 }}>
              <div style={{ textAlign:'center', marginBottom:52 }}>
                <span className="overline">Feature Breakdown</span>
                <h2 className="display-2" style={{ color: 'var(--forest)', marginTop: 8 }}>Compare Exclusive Benefits</h2>
              </div>
              <div style={{ position: 'relative' }}>
                {isMobileView && (
                  <div style={{ position: 'absolute', top: 0, bottom: 0, left: -20, right: -20, pointerEvents: 'none', zIndex: 100 }}>
                    <button className="floating-nav-btn" onClick={() => setColIdx2(prev => Math.max(0, prev - 1))} style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 44, height: 44, opacity: colIdx2 === 0 ? 0 : 1, transition: 'all 0.3s', background: '#fff', boxShadow: '0 8px 30px rgba(0,0,0,0.12)', border: '1px solid var(--border)' }}><IcChevronLeft /></button>
                    <button className="floating-nav-btn" onClick={() => setColIdx2(prev => Math.min(comparePlans.length - 1, prev + 1))} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'auto', width: 44, height: 44, opacity: colIdx2 === comparePlans.length - 1 ? 0 : 1, transition: 'all 0.3s', background: '#fff', boxShadow: '0 8px 30px rgba(0,0,0,0.12)', border: '1px solid var(--border)' }}><IcChevronRight /></button>
                  </div>
                )}
                
                <div ref={tableRef2} className="no-scrollbar table-container-shadow" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling:'touch' as any, position: 'relative' }}>
                  <table className="plans-compare-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--forest)' }}>
                        <th className="sticky-col" style={{ padding: '18px 20px', textAlign: 'left', color: 'rgba(255,255,255,0.5)', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em', whiteSpace: 'nowrap', background: 'var(--forest)', borderRight: '1px solid rgba(255,255,255,0.1)' }}>Feature</th>
                        {comparePlans.map((p: any, j: number) => (
                          (!isMobileView || colIdx2 === j) && <th key={p.id || p.name} style={{ padding: '18px 20px', textAlign: 'center', color: 'var(--gold)', fontSize: '0.9rem', fontWeight: 600, whiteSpace: 'normal', background: 'var(--forest)' }}>{p.name}</th>
                        ))}
                      </tr>
                    </thead>
                  <tbody>
                    {/* Numeric rows — values pulled live from each plan (source of truth) */}
                    {COMPARE_NUMERIC.map((f, i) => (
                      <tr key={f.label} style={{ borderBottom: '1px solid var(--border)', background: i % 2 === 0 ? '#fafcfa' : '#fff' }}>
                        <td className="sticky-col" style={{ padding: '14px 20px', fontSize: '0.88rem', color: 'var(--forest)', fontWeight: 500, whiteSpace: 'normal', background: i % 2 === 0 ? '#fafcfa' : '#fff', borderRight: '1px solid var(--border-gold)' }}>{f.label}</td>
                        {comparePlans.map((p: any, j: number) => (
                          (!isMobileView || colIdx2 === j) && <td key={p.id || j} style={{ padding: '14px 20px', textAlign: 'center', whiteSpace: 'normal' }}><CheckCell val={f.value(p)}/></td>
                        ))}
                      </tr>
                    ))}
                    {/* Qualitative rows — included from minTier column onward */}
                    {COMPARE_FEATURES.map((f, i) => (
                      <tr key={f.label} style={{ borderBottom: '1px solid var(--border)', background: (i + COMPARE_NUMERIC.length) % 2 === 0 ? '#fafcfa' : '#fff' }}>
                        <td className="sticky-col" style={{ padding: '14px 20px', fontSize: '0.88rem', color: 'var(--forest)', fontWeight: 500, whiteSpace: 'normal', background: (i + COMPARE_NUMERIC.length) % 2 === 0 ? '#fafcfa' : '#fff', borderRight: '1px solid var(--border-gold)' }}>{f.label}</td>
                        {comparePlans.map((p: any, j: number) => (
                          (!isMobileView || colIdx2 === j) && <td key={p.id || j} style={{ padding: '14px 20px', textAlign: 'center', whiteSpace: 'normal' }}><CheckCell val={j >= f.minTier}/></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* FAQ */}
          <div style={{ marginTop: 120 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '2.2rem', textAlign: 'center', marginBottom: 52, color: 'var(--forest)' }}>Frequently Asked Questions</h2>
            <div style={{ maxWidth: 800, margin: '0 auto', display:'flex', flexDirection:'column', gap:16 }}>
              {FAQS.map((faq, i) => (
                <div key={i} style={{ background:'#fff', borderRadius:24, border:`1.5px solid ${openFaq===i?'var(--forest)':'var(--border)'}`, overflow:'hidden', transition:'all 0.3s var(--ease)' }}>
                  <button onClick={() => setOpenFaq(openFaq===i?null:i)} style={{ width:'100%', padding:'28px 32px', display:'flex', justifyContent:'space-between', alignItems:'center', border:'none', background:'none', cursor:'pointer', textAlign:'left' }}>
                    <span style={{ fontWeight:800, fontSize:'1.1rem', color:'var(--forest)' }}>{faq.q}</span>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--sage)" strokeWidth="2.5" style={{ transform:openFaq===i?'rotate(180deg)':'none', transition:'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)', flexShrink:0 }}><polyline points="6 9 12 15 18 9"/></svg>
                  </button>
                  <AnimatePresence>
                    {openFaq===i && (
                      <motion.div initial={{ height:0, opacity:0 }} animate={{ height:'auto', opacity:1 }} exit={{ height:0, opacity:0 }} transition={{ duration:0.3 }}>
                        <div style={{ padding:'0 32px 32px', color:'var(--sage)', lineHeight:1.8, fontSize:'1.05rem', fontWeight:500 }}>{faq.a}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Footer />

      <style jsx global>{`
        .pulse-dot { width:10px; height:10px; border-radius:50%; background:var(--gold); animation: pulse 2s infinite; }
        @keyframes pulse { 0% { transform:scale(1); opacity:1; } 50% { transform:scale(1.5); opacity:0.5; } 100% { transform:scale(1); opacity:1; } }
        .skeleton { background: linear-gradient(90deg, var(--bg-elevated) 25%, var(--border-gold) 50%, var(--bg-elevated) 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; }
        @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
        /* Plans page: hide particle dots on mobile */
        @media (max-width: 767px) {
          .plans-hero-canvas { display: none !important; }
        }
        /* Compare table: always scrollable on mobile */
        .plans-compare-table { table-layout: auto; }
        @media (max-width: 640px) {
          .guarantee-premium { flex-direction: column !important; align-items: flex-start !important; }
          .guarantee-icon { width: 56px !important; height: 56px !important; }
        }
      `}</style>
    </SmoothScrollProvider>
  );
}
