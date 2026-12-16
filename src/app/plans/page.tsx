'use client';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { getPlans, getFaqs, getGeofences } from '@/lib/api';
import { planSlug } from '@/lib/slug';
import { cleanPlanDescription, planCoverageText, getPlanPrice, priceSuffix, pricePrefix, planHref, planButtonText } from '@/lib/planHelpers';
import SmoothScrollProvider from '@/components/SmoothScrollProvider';
import { useLocation } from '@/store/location';

const IcArrow = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>;
const IcShield = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
const IcChevronLeft = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>;
const IcChevronRight = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>;

// Fallback FAQs (shown only while the admin FAQ table is empty). Kept in line
// with the current rules: no fixed prices in copy, pest inspection free on
// every visit with treatment paid, cities taken from the live service zones.
function defaultFaqs(cities: string[]) {
  const where = cities.length ? cities.join(', ') : 'our live service areas';
  return [
    { q: 'How is the monthly plan priced?', a: 'You build it yourself: choose how many plants you have, how many visits you want each month and your preferred visit day. You see the exact price for your choices, including GST, before you pay. Visits on a Saturday or Sunday carry a small weekend charge.' },
    { q: 'How is a one-time visit priced?', a: 'By the number of plants. Each plant-count range has a fixed price, shown for your area on the booking page. For more than 200 plants we prepare a custom quote.' },
    { q: 'Is pest control included?', a: 'Every visit includes a pest inspection at no extra charge. If treatment is needed, it is a paid service: add pest treatment to your visit, or book Plant Pest Control Treatment on its own.' },
    { q: 'Will a gardener be available on my chosen days?', a: 'We check gardener availability before you pay. If your time is taken, we show you the nearest open times and dates.' },
    { q: 'How does the monthly plan renew?', a: 'It renews every month from your GharKaMali wallet. We remind you a few days before if your balance is short, and you can turn on UPI or card autopay as a backup. You can switch auto-renew off any time.' },
    { q: "What if I'm not happy with a visit?", a: 'After every visit you get a visit report with photos. If something was not done as expected, tap "Report a problem" on the report or raise a complaint, and our team will look into it.' },
    { q: 'Which areas do you serve?', a: `We currently serve ${where}. Enter your pincode on the booking page to check your address.` },
  ];
}

// Featured (dark) styling goes to the monthly card.
const isFeaturedPlan = (plan: any) => plan?.plan_type === 'subscription' || !!plan?.is_best_value;

// One plan card. size 'lg' = desktop, 'sm' = mobile swipe row.
function PlanCard({ plan, zone, size, badge }: { plan: any; zone: any; size: 'sm' | 'lg'; badge?: string | null }) {
  const isDark = isFeaturedPlan(plan);
  const lg = size === 'lg';
  const coverage = planCoverageText(plan);
  const prefix = pricePrefix(plan);
  const features: string[] = (Array.isArray(plan.features) ? plan.features : []).slice(0, lg ? 6 : 5);
  return (
    <div className={lg ? `p-card ${isDark ? 'dark' : ''}` : undefined} style={{
      background: isDark ? 'var(--forest)' : '#fff',
      borderRadius: lg ? 40 : 28,
      border: lg ? (badge ? '2.5px solid var(--gold)' : '1px solid var(--border)') : `1.5px solid ${isDark ? 'transparent' : 'var(--border-gold)'}`,
      padding: lg ? '52px 40px' : '32px 24px',
      minHeight: lg ? 620 : undefined,
      width: '100%', boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column',
      boxShadow: lg ? (badge ? '0 60px 120px rgba(3,65,26,0.3), 0 0 45px rgba(201,168,76,0.2)' : 'var(--sh-sm)') : (isDark ? 'var(--sh-xl)' : 'var(--sh-md)'),
      transition: 'border 0.4s var(--ease)',
      position: 'relative', overflow: 'visible', height: '100%',
    }}>
      {badge && (
        <div style={{ position: 'absolute', top: lg ? 16 : 14, right: lg ? 32 : 20, background: 'var(--gold)', color: 'var(--forest)', padding: lg ? '7px 20px' : '4px 14px', borderRadius: 99, fontSize: lg ? '0.68rem' : '0.62rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.08em', zIndex: 20 }}>
          {badge}
        </div>
      )}
      <div style={{ fontSize: lg ? '0.75rem' : '0.68rem', fontWeight: 600, color: isDark ? 'rgba(255,255,255,0.6)' : 'var(--sage)', textTransform: 'uppercase', letterSpacing: lg ? '0.18em' : '0.16em', marginBottom: lg ? 14 : 10 }}>
        {plan.plan_type === 'subscription' ? 'Monthly' : plan.plan_type === 'ondemand' ? 'One-time' : plan.plan_type}
      </div>
      <h3 style={{ fontSize: lg ? '2.2rem' : '1.8rem', fontWeight: 700, color: isDark ? '#fff' : 'var(--forest)', marginBottom: lg ? 16 : 10, letterSpacing: lg ? '-0.03em' : '-0.02em', lineHeight: 1.05 }}>{plan.name}</h3>
      <p style={{ color: isDark ? 'rgba(255,255,255,0.7)' : 'var(--text-2)', fontSize: lg ? '1rem' : '0.9rem', marginBottom: coverage ? (lg ? 14 : 12) : (lg ? 32 : 24), lineHeight: 1.7, flexShrink: 0 }}>
        {plan.tagline || cleanPlanDescription(plan.description) || 'Professional botanical care for your space.'}
      </p>
      {plan.plan_type === 'subscription' && coverage && (
        <div style={{ fontSize: lg ? '0.9rem' : '0.82rem', fontWeight: 800, color: isDark ? 'var(--gold)' : 'var(--forest)', marginBottom: lg ? 32 : 24 }}>🌿 {coverage}</div>
      )}
      <div style={{ marginBottom: 28, maxWidth: '100%', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', maxWidth: '100%' }}>
          {prefix && <span style={{ fontSize: lg ? '1.05rem' : '0.95rem', fontWeight: 700, color: isDark ? 'rgba(255,255,255,0.75)' : 'var(--sage)', flexShrink: 0 }}>{prefix.trim()}</span>}
          <span style={{ fontSize: lg ? 'clamp(1.8rem, 4vw, 3rem)' : 'clamp(1.6rem, 7vw, 2.4rem)', fontWeight: 700, color: isDark ? 'var(--gold)' : 'var(--forest)', fontFamily: lg ? 'var(--font-display)' : undefined, lineHeight: 0.95, wordBreak: 'break-word' }}>
            ₹{getPlanPrice(plan, zone)}
          </span>
          <span style={{ fontSize: lg ? 'clamp(0.95rem, 1.6vw, 1.15rem)' : 'clamp(0.85rem, 2.5vw, 1rem)', color: isDark ? 'rgba(255,255,255,0.45)' : 'var(--sage)', fontWeight: 700, flexShrink: 0 }}>{priceSuffix(plan)}</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: lg ? 12 : 10, marginBottom: 28 }}>
        {features.map((f: string, idx: number) => (
          <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: lg ? 14 : 10, fontSize: lg ? '0.92rem' : '0.85rem', color: isDark ? 'rgba(255,255,255,0.8)' : 'var(--forest)', fontWeight: lg ? 700 : 600, lineHeight: 1.45 }}>
            <span style={{ color: isDark ? 'var(--gold)' : 'var(--forest)', opacity: 0.8, flexShrink: 0, marginTop: 2 }}><svg width={lg ? 16 : 14} height={lg ? 16 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={lg ? 4 : 3.5}><polyline points="20 6 9 17 4 12"/></svg></span>
            {f}
          </div>
        ))}
      </div>
      <Link href={planHref(plan, planSlug(plan))} className={`btn ${isDark ? 'btn-gold' : 'btn-forest'}`} style={{ width: '100%', justifyContent: 'center', padding: lg ? '20px' : '16px', fontSize: lg ? '1rem' : '0.9rem', fontWeight: lg ? 600 : 800, borderRadius: lg ? 24 : 18, marginTop: 'auto' }}>
        {planButtonText(plan)}
      </Link>
    </div>
  );
}

function PlanCarousel({ items }: { items: any[] }) {
  const { zone } = useLocation();
  const [isMobile, setIsMobile] = useState(false);

  // Bounded desktop state — no looping
  const copies = 7;
  const mid = items.length * Math.floor(copies / 2);
  const [activeIdx, setActiveIdx] = useState(mid);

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
        <div style={{ display: 'flex', overflowX: 'auto', gap: 16, padding: '8px 20px 16px', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', justifyContent: items.length === 1 ? 'center' : undefined }}>
          {items.map((plan: any, i: number) => (
            <div key={plan.id || i} style={{ flexShrink: 0, width: 'calc(100vw - 60px)', maxWidth: 360, scrollSnapAlign: 'center' }}>
              <PlanCard plan={plan} zone={zone} size="sm" badge={isFeaturedPlan(plan) ? 'FEATURED' : null} />
            </div>
          ))}
        </div>
        {items.length > 1 && (
          <p style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-faint)', fontWeight: 600, letterSpacing: '0.08em', marginTop: 4, textTransform: 'uppercase' }}>← Swipe to explore →</p>
        )}
      </div>
    );
  }

  // ── Desktop, few plans (One-Time + Monthly): side-by-side cards ──
  if (items.length <= 3) {
    return (
      <section style={{ padding: '100px 0 60px', position: 'relative' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, justifyContent: 'center', alignItems: 'stretch' }}>
          {items.map((plan: any, i: number) => (
            <div key={plan.id || i} style={{ width: 380, maxWidth: '100%', display: 'flex' }}>
              <PlanCard plan={plan} zone={zone} size="lg" badge={isFeaturedPlan(plan) ? 'FEATURED PLAN' : null} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ── Desktop, many plans: 3D carousel, bounded (no loop) ──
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
          transition={{ type: 'spring', stiffness: 220, damping: 30, mass: 1 }}
          style={{ display: 'flex', gap: gap, alignItems: 'center', position: 'absolute', left: `calc(50% - ${cardWidth/2}px)` }}
        >
          {multiItems.map((plan, i) => {
            const isCenter = i === activeIdx;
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
                <PlanCard plan={plan} zone={zone} size="lg" badge={isCenter ? 'FEATURED PLAN' : null} />
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

export default function PlansPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const { data: plansRaw, isLoading } = useQuery({ queryKey:['plans'], queryFn:getPlans });
  const { data: faqsRaw } = useQuery({ queryKey:['faqs'], queryFn:() => getFaqs() });
  
  const dynamicFaqs = Array.isArray(faqsRaw) ? faqsRaw : [];
  const { data: zonesRaw } = useQuery({ queryKey: ['geofences'], queryFn: getGeofences, enabled: dynamicFaqs.length === 0, staleTime: 10 * 60_000 });
  const liveCities: string[] = Array.from(new Set((Array.isArray(zonesRaw) ? zonesRaw : []).map((z: any) => String(z.city || '').trim()).filter(Boolean)));
  const FAQS = dynamicFaqs.length > 0 ? dynamicFaqs.map((f: any) => ({ q: f.question, a: f.answer })) : defaultFaqs(liveCities);

  const plans: any[] = (plansRaw as any[]) ?? [];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef1 = useRef<HTMLDivElement>(null);

  const [colIdx1, setColIdx1] = useState(0); // Professional vs normal table (mobile column)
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
              Book a one-time visit, or build a monthly plan around your plants and visit days — <strong style={{ color:'var(--forest)' }}>change or cancel anytime</strong>.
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
              <h3 style={{ fontWeight: 700, fontSize: '1.4rem', marginBottom: 8, color: 'var(--forest)' }}>Every Visit, Reported</h3>
              <p style={{ color: 'var(--sage)', fontSize: '1rem', lineHeight: 1.8, fontWeight:500 }}>After every visit you get a report with photos, the work done and your plants’ health. Not happy with something? Report it from the visit report and our team will look into it.</p>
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
                    { feature: 'Pest inspection on every visit', normal: '✕', professional: '✓' },
                    { feature: 'Pest treatment (paid add-on)', normal: 'Basic', professional: 'Advanced' },
                    { feature: 'Fertilization program', normal: 'Basic', professional: 'Advanced' },
                    { feature: 'Seasonal care planning', normal: '✕', professional: '✓' },
                    { feature: 'Pruning & trimming', normal: '✓', professional: '✓' },
                    { feature: 'Before/after photos', normal: '✕', professional: '✓' },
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
        .p-nav-btn { width: 64px; height: 64px; border-radius: 50%; border: 1px solid var(--border-strong); background: #fff; color: var(--forest); cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: var(--sh-lg); transition: background 0.25s, color 0.25s, box-shadow 0.25s; }
        .p-nav-prev { transform: translateX(-10px) rotate(180deg); }
        .p-nav-next { transform: translateX(10px); }
        .p-nav-btn:hover:not(:disabled) { background: var(--forest); color: #fff; box-shadow: var(--sh-xl); }
        .p-card { transform-style: preserve-3d; }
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
