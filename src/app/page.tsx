'use client';
import { useLocation } from '@/store/location';
import { maliVisitLabel } from '@/lib/pricing';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import Navbar from '@/components/Navbar';
import { useGSAPAnimations } from '@/hooks/useGSAPAnimations';
import { useStoryScroll } from '@/hooks/useStoryScroll';
import { useInView } from '@/hooks/useInView';
import Words from '@/components/Words';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/lib/appLinks';
import GrowthVine from '@/components/GrowthVine';
import Footer from '@/components/Footer';
import PageLoader from '@/components/PageLoader';
import ImageFadeSlider from '@/components/ImageFadeSlider';
import PriveHomeSection from '@/components/prive/PriveHomeSection';
import { getPlans, getBlogs, getTaglines, getBanners, getShopProducts, getPublicReviews } from '@/lib/api';
import { planSlug } from '@/lib/slug';
import { SHOP_ENABLED } from '@/lib/features';
import { Banner, bannerCta } from '@/lib/bannerLink';
import { cleanPlanDescription, planCoverageText, getPlanPrice, priceSuffix, pricePrefix, planHref, planButtonText } from '@/lib/planHelpers';
import dynamic from 'next/dynamic';
import SmoothScrollProvider from '@/components/SmoothScrollProvider';
import ProductCard from '@/components/ProductCard';
const ValleyScene = dynamic(() => import('@/components/ValleyScene'), { ssr: false });

/* ── TYPEWRITER — absolutely smooth, zero layout shift ── */
const TypeWriter = ({ words, style, className }: { words: string[]; style?: React.CSSProperties; className?: string }) => {
  const [text, setText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [loopNum, setLoopNum] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Only type while on screen and the tab is visible — no idle re-renders.
  const [active, setActive] = useState(true);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    let onScreen = true;
    const sync = () => setActive(onScreen && document.visibilityState === 'visible');
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); });
    io.observe(el);
    document.addEventListener('visibilitychange', sync);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync); };
  }, []);

  useEffect(() => {
    if (!active) return;
    const speed = isDeleting ? 35 : 100;
    timerRef.current = setTimeout(() => {
      const i = loopNum % words.length;
      const fullText = words[i];
      if (!isDeleting) {
        const next = fullText.substring(0, text.length + 1);
        setText(next);
        if (next === fullText) {
          timerRef.current = setTimeout(() => setIsDeleting(true), 2400);
          return;
        }
      } else {
        const next = fullText.substring(0, text.length - 1);
        setText(next);
        if (next === '') { setIsDeleting(false); setLoopNum(n => n + 1); }
      }
    }, speed);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [text, isDeleting, loopNum, words, active]);

  return (
    <div
      ref={boxRef}
      className={`typewriter-container ${className || ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        height: '1.5em',
        overflow: 'hidden',
        lineHeight: 1.25,
        ...style,
      }}
    >
      <span style={{
        fontSize: 'clamp(0.82rem, 2.5vw, 1.2rem)',
        color: 'var(--gold)',
        fontWeight: 700,
        fontStyle: 'italic',
        opacity: 1,
        whiteSpace: 'nowrap'
      }}>
        {text}
      </span>
      <span style={{
        animation: active ? 'blink 0.9s step-end infinite' : 'none',
        opacity: 0.8,
        fontWeight: 300,
        color: 'var(--gold)',
        fontSize: 'clamp(0.82rem, 2.5vw, 1.2rem)',
        marginLeft: '4px'
      }}>|</span>
    </div>
  );
};

/* ── 3D PLANT BUTTON ── */
const Plant3DButton = ({ href, children, primary = false, onClick }: any) => {
  const ref = useRef<HTMLAnchorElement>(null);
  const onMove = (e: React.MouseEvent) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 20;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -20;
    ref.current.style.transform = `perspective(600px) rotateX(${y}deg) rotateY(${x}deg) translateY(-4px) scale(1.04)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = 'perspective(600px) rotateX(0) rotateY(0) translateY(0) scale(1)';
  };
  const Comp = href ? 'a' : 'button';
  return (
    <a
      ref={ref}
      href={href}
      onClick={onClick}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`btn-3d-plant ${primary ? 'btn-3d-primary' : 'btn-3d-outline'}`}
      style={{ transition: 'transform 0.18s ease, box-shadow 0.18s ease', transformStyle: 'preserve-3d', willChange: 'transform', display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
    >
      {/* Tiny floating leaf decoration */}
      <span className="btn-leaf-deco" style={{ position: 'absolute', top: -14, right: -14, color: 'var(--earth)', pointerEvents: 'none', animation: 'leafFloat 2s ease-in-out infinite' }}><IcLeaf /></span>
      {children}
    </a>
  );
};

/* ── ICONS ── */
const IcArrow = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>;
const IcStar = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="#C9A84C"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>;
const IcLeaf = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>;
const IcMap = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>;
const IcCalendar = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>;
const IcScissors = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" /></svg>;
const IcDroplet = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>;
const IcSun = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>;
const IcChat = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
const IcHome = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>;
const IcShield = () => <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>;
const IcWhatsApp = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>;

/* ── COUNTER ── */
function Counter({ end, suffix = '' }: { end: number; suffix?: string }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        obs.disconnect();
        let start = 0;
        const step = end / 60;
        const t = setInterval(() => {
          start += step;
          if (start >= end) { setVal(end); clearInterval(t); } else setVal(Math.floor(start));
        }, 20);
      }
    }, { threshold: 0.5 });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, [end]);
  return <span ref={ref}>{val.toLocaleString('en-IN')}{suffix}</span>;
}

function Stars() {
  return <div style={{ display: 'flex', gap: 2 }}>{[1, 2, 3, 4, 5].map(i => <IcStar key={i} />)}</div>;
}

const AppDownloadPopup = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // Only show once per browser session — reloads won't re-trigger it,
    // a new session (new tab/visit) will see it once.
    if (sessionStorage.getItem('appPopupSeen')) return;
    const t = setTimeout(() => {
      setShow(true);
      sessionStorage.setItem('appPopupSeen', '1');
    }, 5000);
    return () => clearTimeout(t);
  }, []);

  if (!show) return null;
  return (
    <div className="app-popup-overlay" onClick={() => setShow(false)}>
      <div className="app-popup-box" onClick={e => e.stopPropagation()}>
        <button className="close" onClick={() => setShow(false)}>×</button>
        <img src="/logo.png" alt="GharKaMali" style={{ width: 140, height: 'auto', objectFit: 'contain', display: 'block', margin: '0 auto 8px' }} />
        <h3 style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--ink)', marginBottom: 12 }}>Join the Green Club</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: 32, fontWeight: 500 }}>
          Download the GharKaMali app to track your plant growth, get digital health reports, and manage bookings instantly.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="app-popup-stores">
            <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="app-store-btn">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.48.83-.72 0-1.82-.81-3-.79-1.54.02-2.97.9-3.76 2.28-1.6 2.78-.41 6.89 1.15 9.15.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.4-.92-2.42-3.65zM14.1 5.86c.63-.77 1.06-1.83.94-2.9-.91.04-2.02.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.06-.52 2.69-1.27z"/></svg>
              <span><small>Download on the</small>App Store</span>
            </a>
            <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="app-store-btn play">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M4.2 2.3c-.25.27-.4.68-.4 1.2v17c0 .52.15.93.4 1.2l.07.06L13.8 12.2v-.22L4.27 2.24l-.07.06zM16.98 15.4l-3.18-3.18v-.22l3.18-3.18.07.04 3.77 2.14c1.08.61 1.08 1.61 0 2.22l-3.77 2.14-.07.04zM17.05 15.36L13.8 12.1 4.2 21.7c.36.38.94.42 1.6.05l11.25-6.39M17.05 8.84L5.8 2.45c-.66-.37-1.24-.33-1.6.05l9.6 9.6 3.25-3.26z"/></svg>
              <span><small>Get it on</small>Play Store</span>
            </a>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--sage)', fontWeight: 600 }}>Available on Play Store & App Store</div>
        </div>
      </div>
    </div>
  );
};

/* ── DATA ── */

const SERVICE_ITEMS = [
  { Icon: IcHome, title: 'Plant Expert Visit (45 mins)', desc: 'A trained plant expert visit focused on deep root inspection, de-weeding, and soil health monitoring.' },
  { Icon: IcLeaf, title: 'Botanical Analysis', desc: 'Detailed diagnosis of pest presence, leaf nutrition levels, and seasonal growth optimization.' },
  { Icon: IcScissors, title: 'Precision Pruning', desc: 'Expert shaping and dead foliage removal to encourage healthy new growth cycles.' },
  { Icon: IcDroplet, title: 'Hydration Strategy', desc: 'Custom watering schedules based on plant species and specific micro-climate conditions.' },
  { Icon: IcSun, title: 'Light Optimization', desc: 'Strategic plant positioning for optimal photosynthesis and temperature regulation.' },
  { Icon: IcChat, title: 'Digital Plant Report', desc: 'Visual follow-up shared on WhatsApp including growth tracking and long-term care plans.' },
];

const REVIEWS = [
  { name: 'Priya Sharma', city: 'Noida, Sector 78', society: 'ATS Pristine', rating: 5, avatar: 'P', text: 'My balcony garden was dying. After just 2 visits from GharKaMali, every plant bounced back to life. The gardener was so knowledgeable.' },
  { name: 'Rajesh Kumar', city: 'Greater Noida West', society: 'Gaur City', rating: 5, avatar: 'R', text: 'At just ₹349 per visit, this is a steal. The gardener spent 40 minutes, trimmed everything, and identified a disease early.' },
  { name: 'Anjali Mehta', city: 'Noida, Sector 137', society: 'Supertech Capetown', rating: 5, avatar: 'A', text: 'They sent before/after photos on WhatsApp. My husband could not believe the transformation. Subscribed to monthly plan immediately.' },
  { name: 'Suresh Verma', city: 'Noida, Sector 62', society: 'Godrej Properties', rating: 5, avatar: 'S', text: 'Professional, punctual, and truly knowledgeable. My terrace garden has never looked better. Highly recommend!' },
];

/* ── SHARED AUTO-SCROLL MARQUEE (JS-driven, seamless loop + nav buttons) ── */
function ScrollMarquee({ id, speed = 0.55, gap = 24, children }: {
  id: string;
  speed?: number;
  gap?: number;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    // Only run while on screen — no wasted frames while the page scrolls elsewhere.
    let visible = false;
    let acc = 0;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(rafRef.current);
      if (visible) rafRef.current = requestAnimationFrame(tick);
    }, { rootMargin: '100px' });
    const tick = () => {
      if (!visible) return;
      if (!pausedRef.current) {
        acc += speed;
        const step = Math.floor(acc);
        acc -= step;
        if (step) el.scrollLeft += step;
        const half = el.scrollWidth / 2;
        if (el.scrollLeft >= half) el.scrollLeft -= half;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    io.observe(el);
    return () => { cancelAnimationFrame(rafRef.current); io.disconnect(); };
  }, [speed]);

  const skip = (dir: number) => {
    const el = containerRef.current;
    if (!el) return;
    const half = el.scrollWidth / 2;
    let next = el.scrollLeft + dir * 324;
    if (next < 0) next += half;
    if (next >= half) next -= half;
    el.scrollLeft = next;
  };

  const navBtnStyle: React.CSSProperties = {
    width: 44, height: 44, borderRadius: '50%',
    border: '1px solid var(--border)', background: '#fff', color: 'var(--forest)',
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: 'var(--sh-md)', pointerEvents: 'auto', flexShrink: 0, padding: 0,
  };

  return (
    <div style={{ position: 'relative', margin: '0 -20px', padding: '0 20px' }}>
      <div
        ref={containerRef}
        id={id}
        style={{ overflowX: 'hidden', padding: '20px 0', scrollbarWidth: 'none' }}
        onMouseEnter={() => { pausedRef.current = true; }}
        onMouseLeave={() => { pausedRef.current = false; }}
      >
        <div style={{ display: 'flex', gap, width: 'max-content' }}>
          {children}
        </div>
      </div>
      {/* Nav buttons */}
      <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'space-between', pointerEvents: 'none', zIndex: 10, padding: '0 10px' }}>
        <button className="btn btn-white btn-sm" style={navBtnStyle} onClick={() => skip(-1)}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--forest)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = 'var(--forest)'; }}>
          <span style={{ transform: 'rotate(180deg)', display: 'inline-flex' }}><IcArrow /></span>
        </button>
        <button className="btn btn-white btn-sm" style={navBtnStyle} onClick={() => skip(1)}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--forest)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = 'var(--forest)'; }}>
          <IcArrow />
        </button>
      </div>
    </div>
  );
}

function TestimonialsSection({ reviews }: { reviews: any[] }) {
  return (
    <section className="section section-overflow trust-section" id="testimonials">
      <div className="container">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 32 }}>
          <div className="section-divider-line" />
          <span className="overline overline-dot">Social Proof</span>
          <h2 className="display-2" style={{ color: 'var(--forest)', marginTop: 12 }}>Trusted by Homes Across NCR</h2>
        </div>

        <ScrollMarquee id="testimonials-track" speed={0.5} gap={24}>
          {[...reviews, ...reviews].map((r, i) => (
            <div key={i} className="testimonial-marquee-card">
              <Stars />
              <p style={{ color: 'var(--forest)', fontSize: '0.88rem', lineHeight: 1.7, margin: '16px 0', fontStyle: 'normal', fontWeight: 600 }}>
                &ldquo;{r.comment || r.text}&rdquo;
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: '25%', background: 'var(--bg-elevated)', border: '1.5px solid var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--forest)', fontWeight: 900, fontSize: '0.9rem', flexShrink: 0 }}>
                  {r.customer?.name?.[0] || r.avatar || 'U'}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--forest)' }}>{r.customer?.name || r.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--earth)', fontWeight: 700 }}>{r.customer?.city || r.society}</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>{r.city || 'Noida'}</div>
                </div>
              </div>
            </div>
          ))}
        </ScrollMarquee>
      </div>
    </section>
  );
}

const BEFORE_AFTER = [
  { before: '/img-1.jpeg', after: '/img-2.jpeg', label: 'Organic Recovery', desc: 'Revitalized a dying terrace garden using specialized organic nutrition and root cleaning.' },
  { before: '/img-3.jpeg', after: '/img-4.jpeg', label: 'Pest Treatment', desc: 'A paid pest treatment cleared a severe mealybug infestation and restored leaf shine for 20+ pots.' },
  { before: '/img-5.jpeg', after: '/img-6.jpeg', label: 'Balcony Makeover', desc: 'Corrected overwatering damage and rearranged species for optimal sunlight exposure.' },
  { before: '/img-7.jpeg', after: '/img-8.jpeg', label: 'Expert Pruning', desc: 'Precise shaping and dead foliage removal to encourage lush new growth and symmetry.' },
  { before: '/img-9.jpeg', after: '/img-10.jpeg', label: 'Soil Health', desc: 'Deep root analysis and custom organic fertilizer application for thriving plants.' },
  { before: '/img-11.jpeg', after: '/img-12.jpeg', label: 'Digital Report', desc: 'A visit report after every visit, with plant health notes and before/after photos.' },
];

const MAKEOVER_SLIDES = [
  { img: '/balcony.jpeg', label: 'Balcony', tag: 'Balcony Paradise' },
  { img: '/indoor.jpeg', label: 'Indoor', tag: 'Indoor Sanctuary' },
  { img: '/terrace.jpeg', label: 'Terrace', tag: 'Terrace Garden' },
];

/* ── GREEN MAKEOVER AUTO SLIDER ── */
const GreenMakeoverSlider = () => {
  const [activeSlide, setActiveSlide] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inView = useInView(boxRef);

  useEffect(() => {
    if (!inView) return;
    const t = setInterval(() => {
      setActiveSlide(p => (p + 1) % MAKEOVER_SLIDES.length);
    }, 4000);
    return () => clearInterval(t);
  }, [inView]);

  return (
    <div ref={boxRef} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
      {/* Main image area */}
      <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
        {MAKEOVER_SLIDES.map((slide, i) => (
          <img
            key={slide.img}
            src={slide.img}
            alt={`GharKaMali ${slide.label} green makeover`}
            draggable={false}
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%', objectFit: 'cover',
              opacity: i === activeSlide ? 1 : 0,
              transition: 'opacity 1s ease',
            }}
          />
        ))}
        {/* Slide badge */}
        <div style={{ position: 'absolute', top: 20, left: 20, background: 'rgba(237,207,135,0.96)', color: 'var(--forest)', padding: '6px 16px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', zIndex: 20 }}>
          {MAKEOVER_SLIDES[activeSlide].tag}
        </div>
        {/* Dot indicators */}
        <div style={{ position: 'absolute', bottom: 16, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 7, zIndex: 20 }}>
          {MAKEOVER_SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveSlide(i)}
              aria-label={`Show slide ${i + 1}`}
              style={{
                width: i === activeSlide ? 22 : 7, height: 7,
                borderRadius: 99, border: 'none', padding: 0, cursor: 'pointer',
                background: i === activeSlide ? 'var(--gold)' : 'rgba(255,255,255,0.45)',
                transition: 'width 0.35s ease, background 0.35s ease',
                boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
              }}
            />
          ))}
        </div>
      </div>
      {/* Thumbnail strip */}
      <div style={{ display: 'flex', height: 72 }}>
        {MAKEOVER_SLIDES.map((slide, i) => (
          <button
            key={i}
            onClick={() => setActiveSlide(i)}
            style={{ flex: 1, position: 'relative', cursor: 'pointer', background: 'transparent', border: 'none', padding: 0, overflow: 'hidden', borderBottom: i === activeSlide ? '3px solid var(--gold)' : '3px solid rgba(255,255,255,0.1)', transition: 'all 0.3s ease', outline: 'none' }}
          >
            <img src={slide.img} alt={`${slide.label} thumbnail`} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: i === activeSlide ? 'brightness(1)' : 'brightness(0.4)' }} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 8 }}>
              <span style={{ color: '#fff', fontSize: '0.6rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>{slide.label}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ── INTERACTIVE SERVICES ACCORDION & MOBILE ── */
const ServicesAccordion = () => {
  const [active, setActive] = useState(0);

  return (
    <>
      <div className="desktop-only" style={{ display: 'flex', height: '540px', gap: '20px', width: '100%' }}>
        {SERVICE_ITEMS.map((s, i) => {
          const isActive = active === i;
          const transformation = BEFORE_AFTER[i] || BEFORE_AFTER[0];
          return (
            <div
              key={i}
              onMouseEnter={() => setActive(i)}
              style={{
                flex: isActive ? 6 : 1,
                position: 'relative',
                borderRadius: '32px',
                overflow: 'hidden',
                transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
                cursor: 'pointer',
                boxShadow: isActive ? '0 20px 60px rgba(3,65,26,0.2)' : '0 4px 10px rgba(3,65,26,0.05)'
              }}
            >
              {/* Background Image */}
              <img
                src={transformation.after}
                alt={s.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0, filter: isActive ? 'none' : 'grayscale(30%) brightness(0.8)' }}
              />

              {/* Gradient Overlay */}
              <div style={{ position: 'absolute', inset: 0, background: isActive ? 'linear-gradient(to top, rgba(3,65,26,0.95) 0%, rgba(3,65,26,0.4) 40%, transparent 100%)' : 'rgba(3,65,26,0.6)', transition: 'background 0.6s' }} />

              {/* Icon Overlay for inactive tabs */}
              <div style={{
                position: 'absolute',
                bottom: 40,
                left: '50%',
                transform: 'translateX(-50%)',
                transition: 'all 0.6s ease',
                display: isActive ? 'none' : 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12
              }}>
                <div style={{ color: '#fff', width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <s.Icon />
                </div>
              </div>

              {/* Active Content */}
              <div style={{
                position: 'absolute',
                bottom: 0, left: 0, right: 0,
                padding: '40px',
                color: '#fff',
                opacity: isActive ? 1 : 0,
                transform: isActive ? 'translateY(0)' : 'translateY(20px)',
                transition: 'all 0.5s ease 0.2s',
                pointerEvents: isActive ? 'auto' : 'none'
              }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.2)', padding: '6px 14px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 16, backdropFilter: 'blur(8px)' }}>
                  {transformation.label}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                  <div style={{ color: '#fff', width: 64, height: 64, flexShrink: 0, borderRadius: '20px', background: 'var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(237,207,135,0.3)' }}>
                    <s.Icon />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.5rem', fontWeight: 900, margin: '0 0 8px 0', textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>{s.title}</h3>
                    <p style={{ fontSize: '0.88rem', fontWeight: 500, margin: 0, opacity: 0.9, maxWidth: 500, lineHeight: 1.6 }}>{s.desc}</p>
                  </div>
                </div>
              </div>

            </div>
          );
        })}
      </div>

      {/* MOBILE LIST */}
      <div className="mobile-only" style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 60 }}>
        {SERVICE_ITEMS.map((s, i) => {
          const transformation = BEFORE_AFTER[i] || BEFORE_AFTER[0];
          return (
            <div key={i} style={{ borderRadius: 28, overflow: 'hidden', position: 'relative', boxShadow: 'var(--sh-md)', background: '#fff' }}>
              <div style={{ height: 220, position: 'relative' }}>
                <img src={transformation.after} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(3,65,26,0.9) 0%, transparent 100%)' }} />
                <div style={{ position: 'absolute', bottom: 20, left: 20, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.2)', padding: '6px 14px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#fff', backdropFilter: 'blur(8px)' }}>
                  {transformation.label}
                </div>
              </div>
              <div style={{ padding: 24, display: 'flex', gap: 16 }}>
                <div style={{ color: '#fff', width: 50, height: 50, flexShrink: 0, borderRadius: '16px', background: 'var(--forest)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <s.Icon />
                </div>
                <div>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--forest)', margin: '0 0 6px 0' }}>{s.title}</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-2)', margin: 0, lineHeight: 1.6 }}>{s.desc}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </>
  );
};

const HOW_STEPS = [
  { step: '01', Icon: IcMap, title: 'Select your location', desc: 'Choose your city and share your address to find available experts in your area.' },
  { step: '02', Icon: IcCalendar, title: 'Choose your time slot', desc: 'Pick a date and time that works best for you. We arrive on time, every time.' },
  { step: '03', Icon: IcLeaf, title: 'Relax while our expert takes care of your plants', desc: 'Sit back and let our trained mali handle watering, pruning, pest check, and more.' },
];

const WA_URL = 'https://wa.me/919643701701?text=Hi%20GharKaMali!%20I%20want%20to%20book%20a%20gardener%20visit%20for%20my%20home.';

/* ── HERO SLIDESHOW ── */
const DEFAULT_HERO = ['/bg-1.jpg', '/bg-2.jpg', '/bg-3.webp'];
// `banners` come from the admin panel and replace the stock photos; null while
// they load. The page owns the slide, because the hero button follows it.
const HeroSlideshow = ({ banners, idx, setIdx, held }: { banners: Banner[] | null; idx: number; setIdx: (i: number) => void; held: boolean }) => {
  const images = banners && !banners.length ? DEFAULT_HERO : [];
  const count = banners?.length || images.length;
  const boxRef = useRef<HTMLDivElement>(null);
  const inView = useInView(boxRef);

  useEffect(() => {
    if (!inView || held || count < 2) return;
    const t = setTimeout(() => setIdx((idx + 1) % count), 5000);
    return () => clearTimeout(t);
  }, [idx, setIdx, count, inView, held]);

  return (
    <>
      <div ref={boxRef} data-story="hero-media" style={{ position: 'absolute', inset: banners?.length ? 0 : '-6% 0 -12%', zIndex: 0, overflow: 'hidden', background: banners?.length ? 'var(--ink)' : '#000' }}>
        {banners?.map((b, i) => (
          <picture key={b.id} className="hero-banner" style={{ opacity: i === idx ? 0.7 : 0 }}>
            <source media="(max-aspect-ratio: 1/1)" srcSet={b.mobile_image_url || b.web_image_url || b.image_url} />
            <img src={b.web_image_url || b.image_url} alt="" loading={i ? 'lazy' : undefined} />
          </picture>
        ))}
        {images.map((img, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${img})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: i === idx ? 0.7 : 0,
              transition: 'opacity 1.5s ease-in-out, transform 6s ease-in-out',
              transform: i === idx ? 'scale(1.06)' : 'scale(1)',
            }}
          />
        ))}
      </div>

      {/* Verdant tint + futuristic depth layers */}
      <div className="fx-hero-tint" />
      <div className="fx-grid-floor" aria-hidden />
      <div className="fx-orbit" data-story="hero-orbit" aria-hidden><i /><i /></div>
      <div className="fx-spores" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></div>
    </>
  );
};

/* ── MARQUEE ── */
const Marquee = () => {
  const cityItems = SERVICEABLE_CITIES.map(city => ({
    text: city.active ? `Serving: ${city.name}` : `🚀 Coming Soon: ${city.name}`,
    Icon: IcMap,
  }));
  const items = [
    { text: '1200+ Homes Served', Icon: IcShield },
    { text: 'Verified Experts', Icon: IcShield },
    { text: '4.9 ⭐ Rating', Icon: IcStar },
    ...cityItems,
  ];
  return (
    <div className="v-pod" style={{ padding: '18px 0', overflow: 'hidden', borderRadius: 0, border: 'none', boxShadow: 'none' }}>
      <div className="marquee-container" style={{ maskImage: 'none', gap: '40px' }}>
        <div className="marquee-scroller" style={{ gap: '60px', animationDuration: '30s' }}>
          {[...items, ...items, ...items].map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--lime)', display: 'inline-flex' }}><item.Icon /></span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{item.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const SERVICEABLE_CITIES = [
  { name: 'Noida', active: true },
  { name: 'Greater Noida West', active: true },
  { name: 'Greater Noida', active: true },
  { name: 'Ghaziabad', active: true },
  { name: 'Gurgaon', active: true },
  { name: 'Delhi', active: true },
  { name: 'Faridabad', active: false, label: 'Coming Soon' },
];

const CityMarquee = () => {
  const services = SERVICE_ITEMS.map((item) => ({ title: item.title, Icon: item.Icon }));
  return (
    <div style={{ background: 'var(--mint)', borderBottom: '1px solid var(--border)', padding: '14px 0', overflow: 'hidden' }}>
      <div className="marquee-container" style={{ gap: '60px' }}>
        <div className="marquee-scroller" style={{ animationDuration: '30s', gap: '80px' }}>
          {[...Array(4)].map((_, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '80px' }}>
              {services.map((service, zi) => (
                <div key={zi} style={{ display: 'flex', alignItems: 'center', gap: '12px', whiteSpace: 'nowrap' }}>
                  <span style={{ color: 'var(--leaf)', display: 'inline-flex' }}><service.Icon /></span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--forest)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                    {service.title}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};


/* BASlider removed — images now change via GSAP scroll */

export default function HomePage() {
  const { zone: userZone } = useLocation();
  useGSAPAnimations();
  const { data: plansRaw } = useQuery({ queryKey: ['plans'], queryFn: getPlans });
  const { data: blogsRaw } = useQuery({ queryKey: ['blogs-home'], queryFn: () => getBlogs({ limit: 4 }) });
  const { data: shopRaw } = useQuery({ queryKey: ['shop-preview'], queryFn: () => getShopProducts({ limit: 12 }) });
  const { data: taglinesRaw } = useQuery({ queryKey: ['taglines'], queryFn: getTaglines });
  const { data: bannersRaw, isPending: bannersPending } = useQuery({ queryKey: ['banners'], queryFn: getBanners });
  const banners: Banner[] | null = bannersPending ? null : Array.isArray(bannersRaw) ? bannersRaw : [];
  const [slide, setSlide] = useState(0);
  const [ctaHeld, setCtaHeld] = useState(false); // the slide waits while someone is on the buttons
  const { data: zonesRaw } = useQuery({ queryKey: ['zones'], queryFn: () => fetch('https://gkm.gobt.in/api/zones').then(r => r.json()).then(j => j.data ?? j) });
  const { data: reviewsRaw } = useQuery({ queryKey: ['public-reviews'], queryFn: () => getPublicReviews({ limit: 12 }) });

  const plans: any[] = (plansRaw as any[]) ?? [];
  const blogs: any[] = (blogsRaw as any)?.items ?? (Array.isArray(blogsRaw) ? blogsRaw : []);
  const shopProducts: any[] = (shopRaw as any) ?? [];
  const zones: any[] = (zonesRaw as any[]) ?? [];
  const publicReviews: any[] = reviewsRaw?.reviews || (Array.isArray(reviewsRaw) ? reviewsRaw : []);
  const activeReviews = publicReviews.length > 0 ? publicReviews : REVIEWS;
  useStoryScroll([plans.length, blogs.length]);

  const taglineItems = (taglinesRaw as any[]) ?? [];
  const dynamicWords = taglineItems.length > 0
    ? taglineItems.map(t => t.text || t.tagline || (typeof t === 'string' ? t : 'care?'))
    : [
      'Plants ki tension? GharKaMali hai na.',
      'Plants ki bimari? GharKaMali hai na.',
      'Plants ki growth? GharKaMali hai na.',
      'Plants ki care? GharKaMali hai na.'
    ];

  // ── Before/After scroll tracking ──
  const [activeBA, setActiveBA] = useState(0);
  const [sliderPos, setSliderPos] = useState(50); // Slider position (0-100)
  const isDragging = useRef(false);
  const baCardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const handleSliderMove = (e: React.MouseEvent | React.TouchEvent) => {
    const container = document.querySelector('.ba-slider-container');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const pos = ((x - rect.left) / rect.width) * 100;
    setSliderPos(Math.max(0, Math.min(100, pos)));
  };

  useEffect(() => {
    const observers = baCardRefs.current.map((el, i) => {
      if (!el) return null;
      const obs = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) setActiveBA(i); },
        { threshold: 0.35, rootMargin: '-15% 0px -15% 0px' }
      );
      obs.observe(el);
      return obs;
    });
    return () => observers.forEach(o => o?.disconnect());
  }, []);

  // ── Steps section scroll-reveal ──
  const [stepsVisible, setStepsVisible] = useState(false);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!stepsRef.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setStepsVisible(true); },
      { threshold: 0.15 }
    );
    obs.observe(stepsRef.current);
    return () => obs.disconnect();
  }, []);

  const bookLabel = maliVisitLabel(userZone);
  const cta = bannerCta(banners?.[slide], bookLabel) ?? { href: '/book', label: bookLabel };

  const ctaTarget = cta.href.startsWith('https://') ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  return (
    <SmoothScrollProvider>
      <PageLoader />
      <Navbar transparent />

      {/* ═══ HERO ═══ */}
      <section className="section hero fx-hero" id="hero" data-story="hero" style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)' }}>
        <HeroSlideshow banners={banners} idx={slide} setIdx={setSlide} held={ctaHeld} />

        <div className="container" style={{ position: 'relative', zIndex: 5 }}>
          <div className="hero-split-layout">

            <div className="hero-left-col" data-story="hero-copy">
              <div className="hero-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: 'rgba(16,42,28,0.55)', backdropFilter: 'blur(10px)', border: '1px solid rgba(143,217,174,0.3)', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', borderRadius: 99, padding: '8px 20px', marginBottom: 32, fontSize: '0.78rem', fontWeight: 700, color: '#fff', letterSpacing: '0.04em' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--lime)', boxShadow: '0 0 10px var(--lime)', animation: 'pulse 2s ease infinite', display: 'inline-block' }} />
                <span>Professional gardening made simple</span>
              </div>

              {/* Hero title structure */}
              <h1 style={{ marginBottom: 28, display: 'flex', flexDirection: 'column', gap: 12, fontFamily: 'inherit', margin: '0 0 28px' }}>
                {/* Row 1: Typewriter */}
                <div style={{ fontSize: 'clamp(1.1rem, 2.2vw, 1.5rem)', fontWeight: 600, color: 'var(--gold)', letterSpacing: '0.05em' }}>
                  <TypeWriter words={dynamicWords} />
                </div>

                {/* Row 2: Brand + Tag — inline so "hai na!" never wraps alone */}
                <div style={{ display: 'block', lineHeight: 1.05 }}>
                  <span className="fx-glow-text fx-serif" style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: 'clamp(3rem, 9vw, 6rem)',
                    fontWeight: 700,
                    letterSpacing: '-0.04em',
                    color: '#fff',
                    textShadow: '0 8px 32px rgba(0,0,0,0.45)',
                  }}>
                    GharKaMali
                  </span>
                  <div style={{
                    fontSize: 'clamp(1rem, 2.5vw, 1.6rem)',
                    color: 'rgba(255,255,255,0.85)',
                    fontWeight: 600,
                    letterSpacing: '0.12em',
                    fontStyle: 'italic',
                    marginTop: -4,
                    marginLeft: 4,
                    textTransform: 'lowercase'
                  }}>
                    hai na!
                  </div>
                </div>
              </h1>

              <p className="hero-subtitle" style={{ maxWidth: 640, marginBottom: 28, fontWeight: 500, color: 'rgba(255,255,255,0.82)', textShadow: '0 2px 8px rgba(0,0,0,0.3)', fontSize: 'clamp(0.9rem, 1.8vw, 1rem)', lineHeight: 1.7 }}>
                Professional plant care services across Noida, Greater Noida, Greater Noida West, and Ghaziabad. We take care of watering, pruning, pest checks, and plant health—so your plants always stay green.
              </p>

              <div className="hero-cta-row" onMouseEnter={() => setCtaHeld(true)} onMouseLeave={() => setCtaHeld(false)} onFocus={() => setCtaHeld(true)} onBlur={() => setCtaHeld(false)} style={{ display: 'flex', gap: 14, justifyContent: 'flex-start', flexWrap: 'wrap', position: 'relative' }}>
                <Link href={cta.href} {...ctaTarget} className="btn btn-primary btn-md btn-3d-plant" style={{ position: 'relative', overflow: 'visible', padding: '11px 24px' }}>
                  {cta.label} <IcArrow />
                </Link>
                <a
                  href="#subscription-experience"
                  className="btn btn-outline btn-md"
                  style={{ borderColor: 'rgba(255,255,255,0.4)', color: '#fff', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', padding: '11px 22px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  onClick={e => { e.preventDefault(); document.getElementById('subscription-experience')?.scrollIntoView({ behavior: 'smooth' }); }}
                >
                  <IcLeaf /> Check Our Services
                </a>
              </div>

              {banners && banners.length > 1 && (
                <div className="hero-dots">
                  {banners.map((b, i) => (
                    <button key={b.id} type="button" aria-label={`Show slide ${i + 1} of ${banners.length}`} aria-current={i === slide} onClick={() => setSlide(i)}><i /></button>
                  ))}
                </div>
              )}

              {/* Value Add */}
              <div style={{ display: 'flex', gap: 20, marginTop: 24, flexWrap: 'wrap' }}>
                {['Up to 10 plants serviced', 'Consultation included', '40-50 minutes visit'].map((item, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.9)', fontSize: '0.88rem', fontWeight: 600 }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, background: 'var(--lime)', color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 900 }}>✓</span>
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="hero-right-col" data-story="hero-stats" style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px',
              width: '100%',
              maxWidth: '340px',
              perspective: '800px',
            }}>
              {[
                {
                  value: '4.9★',
                  label: 'Rating',
                  icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="#edcf87" stroke="#edcf87" strokeWidth="0.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
                  accent: 'rgba(237,207,135,0.25)',
                },
                {
                  value: <Counter end={1200} suffix="+" />,
                  label: 'Homes Served',
                  icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="1.8" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>,
                  accent: 'rgba(255,255,255,0.12)',
                },
                {
                  value: '✓',
                  label: 'Verified Experts',
                  icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="1.8" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>,
                  accent: 'rgba(255,255,255,0.12)',
                },
                {
                  value: <Counter end={55} suffix="+" />,
                  label: 'Societies',
                  icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="1.8" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>,
                  accent: 'rgba(255,255,255,0.12)',
                },
              ].map((s, i) => (
                <div
                  key={i}
                  className="hero-stat-3d"
                  style={{
                    background: 'rgba(255,255,255,0.10)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    borderRadius: '20px',
                    padding: '18px 12px 14px',
                    textAlign: 'center',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.25), inset 0 -1px 0 rgba(0,0,0,0.15)',
                    transformStyle: 'preserve-3d',
                    position: 'relative',
                    overflow: 'hidden',
                    cursor: 'default',
                    transition: 'transform 0.25s ease, box-shadow 0.25s ease',
                  }}
                  onMouseEnter={e => {
                    const el = e.currentTarget;
                    el.style.transform = 'translateY(-6px) rotateX(8deg) rotateY(-4deg) scale(1.04)';
                    el.style.boxShadow = '0 20px 48px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.2)';
                  }}
                  onMouseLeave={e => {
                    const el = e.currentTarget;
                    el.style.transform = '';
                    el.style.boxShadow = '0 8px 32px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.25), inset 0 -1px 0 rgba(0,0,0,0.15)';
                  }}
                >
                  {/* Accent glow blob */}
                  <div style={{ position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)', width: 60, height: 60, borderRadius: '50%', background: s.accent, filter: 'blur(14px)', pointerEvents: 'none' }} />
                  {/* Top highlight edge (3D bevel) */}
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)', borderRadius: '20px 20px 0 0', pointerEvents: 'none' }} />

                  {/* Icon */}
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8, position: 'relative', zIndex: 1 }}>
                    {s.icon}
                  </div>

                  {/* Number */}
                  <div style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: 'clamp(1.5rem, 2.4vw, 2.2rem)',
                    fontWeight: 600,
                    color: '#fff',
                    lineHeight: 1,
                    marginBottom: 6,
                    textShadow: '0 2px 8px rgba(0,0,0,0.4)',
                    position: 'relative',
                    zIndex: 1,
                  }}>
                    {s.value}
                  </div>

                  {/* Label */}
                  <div style={{
                    fontSize: '0.58rem',
                    color: 'rgba(255,255,255,0.65)',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em',
                    position: 'relative',
                    zIndex: 1,
                  }}>{s.label}</div>
                </div>
              ))}
            </div>

            <style jsx>{`
              .hero-stat-3d {
                animation: stat3dIn 0.6s cubic-bezier(0.22,1,0.36,1) backwards;
              }
              .hero-stat-3d:nth-child(1) { animation-delay: 0.1s; }
              .hero-stat-3d:nth-child(2) { animation-delay: 0.2s; }
              .hero-stat-3d:nth-child(3) { animation-delay: 0.3s; }
              .hero-stat-3d:nth-child(4) { animation-delay: 0.4s; }
              @keyframes stat3dIn {
                from { opacity: 0; transform: translateY(20px) rotateX(20deg); }
                to   { opacity: 1; transform: translateY(0) rotateX(0); }
              }
            `}</style>

          </div>
        </div>

        <div className="fx-scroll-cue" aria-hidden />
      </section>

      {/* Trust + services bands — outside the hero so its scroll animation never clips them */}
      <div className="hero-marquees">
        <Marquee />
        <CityMarquee />
      </div>



      {/* ═══ SERVICE AREA ═══ */}
      <section className="section section-half fx-contours-dark" data-no-reveal style={{ background: 'transparent', overflow: 'hidden' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <div className="section-divider-line" data-story-rule />
            <span className="overline overline-dot">Coverage</span>
            <h2 className="display-2" data-story="title" style={{ color: 'var(--ink)', marginTop: 12 }}><Words text="Serving Across NCR" /></h2>
            <p style={{ color: 'var(--text-2)', fontSize: '0.88rem', maxWidth: 520, margin: '14px auto 0', lineHeight: 1.7, fontWeight: 500 }}>
              We are currently providing expert gardening services in:
            </p>
          </div>

          <div className="city-pills-grid" style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 28 }}>
            {['Noida', 'Greater Noida West', 'Greater Noida', 'Ghaziabad', 'Gurgaon', 'Delhi'].map((city, i) => (
              <div key={i} className="city-pill v-chip" data-story="city">
                <span className="v-orb v-orb-sm"><IcMap /></span>
                {city}
              </div>
            ))}
            <div className="city-pill v-chip v-chip-dark" data-story="city">
              🚀 Faridabad — Coming Soon
            </div>
          </div>

        </div>
      </section>

      {/* ═══ PROFESSIONAL GARDENING MADE SIMPLE ═══ */}
      <section className="section section-overflow" data-no-reveal style={{ background: 'linear-gradient(180deg, transparent, rgba(255,255,255,0.7) 30%, rgba(255,255,255,0.7) 70%, transparent)', paddingBottom: 60 }}>
        <div className="container">
          <div className="prof-gardening-grid">
            <div className="prof-gardening-content">
              <span className="overline" style={{ color: 'var(--earth)' }}>Service Excellence</span>
              <h2 className="display-1 heading-two-tone" data-story="title" style={{ marginTop: 12, textAlign: 'left', width: 'auto', lineHeight: 1.15 }}><Words text="Why Choose" /> <span><Words text="GharKaMali?" /></span></h2>
              <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', marginTop: 24, lineHeight: 1.8, maxWidth: 500, fontWeight: 500 }}>
                We solve all of this with expert home gardening services at your doorstep.
              </p>

              <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 16 }}>
                {[
                  'No time to take care of your plants?',
                  'Plants drying or turning yellow?',
                  'Not sure what your plants need?'
                ].map((item, i) => (
                  <div key={i} data-story="problem" className="v-glass-row">
                    <div className="v-orb v-orb-sm v-orb-lime">✓</div>
                    {item}
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 44 }}>
                <Link href="/book" className="btn btn-primary btn-lg">Book Your First Visit</Link>
              </div>
            </div>

            <div className="prof-gardening-visual" style={{ position: 'relative' }}>
              <div data-story="photo" style={{ position: 'relative' }}>
              <div style={{ position: 'relative', maxWidth: 380, margin: '0 auto', borderRadius: 32, overflow: 'hidden', boxShadow: 'var(--sh-xl)', border: '8px solid #fff', transform: 'rotate(1.5deg)' }}>
                <ImageFadeSlider
                  images={['/marketting-1.jpeg', '/marketting-2.jpeg', '/marketting-3.jpeg', '/marketting-4.jpeg', '/marketting-5.jpeg']}
                  alt="GharKaMali expert caring for plants"
                  height="clamp(380px, 50vw, 480px)"
                  objectFit="cover"
                />
              </div>

              {/* Floating Badge */}
              <div className="v-pod" style={{ position: 'absolute', bottom: -30, right: -10, color: '#fff', padding: '24px', borderRadius: '40px 40px 0 40px', boxShadow: 'var(--sh-lg)', textAlign: 'center', width: 150, height: 150, display: 'flex', flexDirection: 'column', justifyContent: 'center', zIndex: 10, transform: 'rotate(-4deg)' }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', fontWeight: 600, color: 'var(--lime)' }}>4.9/5</div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, opacity: 0.9, textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 4 }}>User Satisfaction</div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Certification Ticker — Seamless Bridge */}
      <div className="v-pod" style={{ padding: '22px 0', position: 'relative', zIndex: 12, overflow: 'hidden' }}>
        <div className="marquee-container" data-story="ticker" style={{ maskImage: 'none' }}>
          <div className="marquee-scroller" style={{ animationDuration: '25s', gap: '80px' }}>
            {[...Array(6)].map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '40px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.22em', whiteSpace: 'nowrap' }}>Photo Report After Every Visit</span>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--lime)', boxShadow: '0 0 10px var(--lime)' }} />
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.22em', whiteSpace: 'nowrap' }}>Background Verified Experts</span>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--lime)', boxShadow: '0 0 10px var(--lime)' }} />
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.22em', whiteSpace: 'nowrap' }}>Eco-friendly Solutions</span>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--lime)', boxShadow: '0 0 10px var(--lime)' }} />
              </div>
            ))}
          </div>
        </div>
      </div>


      {/* ═══ PLANT UTILITIES ═══ */}
      <section className="section section-half" data-no-reveal style={{ background: 'transparent', paddingBottom: 60 }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 34 }}>
            <div className="section-divider-line" data-story-rule />
            <span className="overline overline-dot">Included in Every Visit</span>
            <h2 className="display-2" data-story="title" style={{ color: 'var(--ink)', marginTop: 18 }}><Words text="What You Get in ₹349 Visit" /></h2>
            <p style={{ color: 'var(--text-2)', fontSize: '0.88rem', maxWidth: 480, margin: '8px auto 0', lineHeight: 1.6, fontWeight: 500 }}>
              Everything your plants need, covered in a single expert visit.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '20px',
            maxWidth: '1200px',
            margin: '0 auto',
          }}>
            {[
              { title: 'Complete plant check-up', desc: 'Inspection for health, pest signs, and growth issues.', Icon: IcLeaf },
              { title: 'Watering & cleaning', desc: 'Right amount of water per plant type, plus leaf cleaning.', Icon: IcDroplet },
              { title: 'Pruning & trimming', desc: 'Removing dead growth to keep plants fresh and healthy.', Icon: IcScissors },
              { title: 'Pest inspection', desc: 'Every visit checks for pests at no extra charge. Treatment, if needed, is a paid add-on.', Icon: IcShield },
              { title: 'Soil health check', desc: 'Improving soil condition for stronger roots and nutrition.', Icon: IcMap },
            ].map((item, i) => (
              <div
                key={i}
                className="utility-card v-glass"
                data-story="utility"
                style={{
                  gridColumn: 'auto',
                  padding: '24px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  borderRadius: 26,
                  cursor: 'pointer',
                }}
              >
                <div className="v-orb" style={{ marginBottom: 14 }}>
                  <item.Icon />
                </div>
                <h3 style={{ fontSize: '0.92rem', color: 'var(--ink)', fontWeight: 600, marginBottom: 6, lineHeight: 1.3 }}>{item.title}</h3>
                <p style={{ color: 'var(--fog)', fontSize: '0.78rem', lineHeight: 1.5, fontWeight: 500, margin: 0 }}>{item.desc}</p>
              </div>
            ))}
          </div>

          <style jsx>{`
          .utility-card:hover {
            box-shadow: 0 24px 50px -12px rgba(18, 56, 36, 0.22), 0 0 0 1px rgba(143, 217, 174, 0.5) !important;
          }
          @media (min-width: 1025px) {
            div { grid-template-columns: repeat(5, 1fr) !important; }
            .utility-card { grid-column: auto; }
          }
          @media (max-width: 1024px) {
            div { grid-template-columns: repeat(2, 1fr) !important; padding: 10px !important; }
            .utility-card { grid-column: span 1 !important; padding: 30px 20px !important; }
          }
          @media (max-width: 768px) {
            div { grid-template-columns: 1fr !important; }
          }
        `}</style>
        </div>
      </section>


      {/* ═══ HOW IT WORKS — horizontal GSAP-style stack-expand ═══ */}
      <section className="section section-overflow steps-story" data-no-reveal style={{ position: 'relative', zIndex: 11, paddingTop: 0 }}>
        {/* Subtle radial blob decorations */}
        <div style={{ position: 'absolute', top: -80, right: -80, width: 420, height: 420, borderRadius: '50%', background: 'radial-gradient(circle, rgba(201,168,76,0.07) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -60, left: -60, width: 320, height: 320, borderRadius: '50%', background: 'radial-gradient(circle, rgba(3,65,26,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="container">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 'clamp(40px,6vw,80px)' }}>
            <div className="section-divider-line" data-story-rule />
            <span className="overline overline-dot">Streamlined System</span>
            <h2 className="display-2" data-story="title" style={{ color: 'var(--ink)', marginTop: 12 }}><Words text="Book in 3 Simple Steps" /></h2>
          </div>

          {/* Desktop: horizontal row with GSAP-style expand from stack */}
          <div
            ref={stepsRef}
            className="steps-row desktop-only"
            data-story="steps"
            style={{ position: 'relative', justifyContent: 'center' }}
          >
            {/* Connector line behind cards — draws itself on scroll */}
            <div data-story="step-line" style={{ position: 'absolute', top: '50%', left: '8%', right: '8%', height: 2, background: 'linear-gradient(90deg, var(--leaf), var(--lime), var(--leaf))', boxShadow: '0 0 12px rgba(217,242,122,0.6)', opacity: 0.8, zIndex: 0, marginTop: -1, transformOrigin: '0 50%', pointerEvents: 'none' }} />

            {HOW_STEPS.map((s, i) => (
              <div
                key={i}
                className="step-card-wrap"
                data-story="step"
                style={{
                  flex: '1 1 0',
                  padding: '0 clamp(8px,1.5vw,20px)',
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <div className={i === 1 ? 'v-pod' : 'v-glass'} style={{
                  borderRadius: 'clamp(24px,3vw,40px)',
                  padding: 'clamp(28px,3.5vw,52px) clamp(20px,2.5vw,36px)',
                  textAlign: 'center',
                  boxShadow: i === 1 ? '0 24px 80px rgba(3,65,26,0.35), 0 8px 32px rgba(3,65,26,0.2)' : '0 4px 24px rgba(3,65,26,0.06), 0 1px 4px rgba(3,65,26,0.04)',
                  height: '100%',
                  position: 'relative',
                  overflow: 'hidden',
                  transform: i === 1 ? 'translateY(-18px)' : 'none',
                  transition: 'all 0.4s cubic-bezier(0.22,1,0.36,1)',
                }}>
                  {/* Subtle glow for center card */}
                  {i === 1 && <div style={{ position: 'absolute', top: -30, right: -30, width: 150, height: 150, borderRadius: '50%', background: 'rgba(201,168,76,0.15)', filter: 'blur(40px)', pointerEvents: 'none' }} />}
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: i === 1 ? 'var(--lime)' : 'var(--ink)', color: i === 1 ? 'var(--ink)' : '#fff', borderRadius: 99, padding: '5px 16px', fontSize: '0.62rem', fontWeight: 900, letterSpacing: '0.16em', textTransform: 'uppercase', marginBottom: 28, position: 'relative', zIndex: 1 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: i === 1 ? 'var(--ink)' : 'var(--lime)', flexShrink: 0 }} />
                    Step {s.step}
                  </div>
                  <div className={`v-orb v-orb-lg ${i === 1 ? 'v-orb-dark' : ''}`} style={{ margin: '0 auto 24px', position: 'relative', zIndex: 1 }}>
                    <s.Icon />
                  </div>
                  <h3 style={{ color: i === 1 ? '#fff' : 'var(--ink)', fontFamily: 'var(--font-serif)', fontSize: 'clamp(1.2rem,2vw,1.6rem)', fontWeight: 600, marginBottom: 14, position: 'relative', zIndex: 1 }}>{s.title}</h3>
                  <p style={{ color: i === 1 ? 'rgba(255,255,255,0.78)' : 'var(--text-2)', lineHeight: 1.8, fontSize: 'clamp(0.85rem,1.1vw,0.98rem)', fontWeight: 500, margin: 0, position: 'relative', zIndex: 1 }}>{s.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Mobile: vertical stack */}
          <div className="mobile-only mobile-steps-flex" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {HOW_STEPS.map((s, i) => (
              <div key={i} data-reveal className={i === 1 ? 'v-pod' : 'v-glass'} style={{ borderRadius: 22, padding: '22px 18px', display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <div className={`v-orb ${i === 1 ? 'v-orb-dark' : ''}`} style={{ flexShrink: 0 }}>
                  <s.Icon />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 900, color: i === 1 ? 'rgba(255,255,255,0.7)' : 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 6 }}>Step {s.step}</div>
                  <h3 style={{ color: i === 1 ? '#fff' : 'var(--forest)', fontSize: '1.15rem', fontWeight: 900, marginBottom: 8 }}>{s.title}</h3>
                  <p style={{ color: i === 1 ? 'rgba(255,255,255,0.88)' : 'var(--text-2)', fontSize: '0.92rem', lineHeight: 1.65, margin: 0, fontWeight: 700 }}>{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ GREEN MAKEOVER TEASER ═══ */}
      <section className="section gm-home-section v-pod" id="green-makeover" data-story="makeover" data-no-reveal style={{ overflow: 'hidden', padding: 0 }}>
        <div className="gm-home-inner">
          {/* LEFT: Transformation Slider */}
          <div className="gm-home-left">
            <GreenMakeoverSlider />
          </div>

          {/* RIGHT: Minimal premium content */}
          <div className="gm-home-right">

            <div className="gm-home-headline">
              <span className="gm-hl-white">Real</span>
              <span className="gm-hl-gold">Transformations</span>
            </div>

            <div className="gm-home-rule" />

            <p className="gm-home-sub">
              See how we bring plants back to life in homes across NCR — balconies, terraces, and interiors transformed.
            </p>

            <div className="gm-adjustable-badge">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>
              ₹399 Visit — 100% Adjustable
            </div>

            <Link href="/green-makeover" className="gm-home-cta">
              Explore Green Makeover
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
            </Link>
          </div>
        </div>
      </section>

      {/* ═══ PRIVÉ ═══ */}
      <PriveHomeSection />

      {/* ═══ BRAND STORY ═══ */}
      <section className="section section-overflow brand-story-section fx-contours-dark" id="brand-story" data-no-reveal style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(228,241,232,0.7) 60%, rgba(228,241,232,0.9) 100%)' }}>
        {/* Decorative blobs */}
        <div style={{ position: 'absolute', top: -40, left: '10%', width: 280, height: 280, borderRadius: '50%', background: 'radial-gradient(circle, rgba(3,65,26,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -40, right: '8%', width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle, rgba(201,168,76,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="container" style={{ position: 'relative' }}>
          <div className="brand-story-inner">
            {/* Left side: Vision Content */}
            <div style={{ textAlign: 'left' }}>
              <div className="section-divider-line" data-story-rule style={{ margin: '0 0 16px', transformOrigin: '0 50%' }} />
              <span className="overline overline-dot" style={{ justifyContent: 'flex-start' }}>Our Brand Story</span>
              <h2 className="display-2" data-story="fill" style={{ color: 'var(--ink)', marginTop: 12, textAlign: 'left', width: 'auto' }}><Words text="Professional gardening made simple" /></h2>

              <div style={{ marginTop: 40 }}>
                <h3 style={{ color: 'var(--forest)', fontSize: '1.5rem', fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="v-orb v-orb-sm"><IcSun /></span> Our Vision
                </h3>
                <p data-story="fill" style={{ color: 'var(--text-2)', lineHeight: 1.9, fontSize: 'clamp(0.95rem, 1.3vw, 1.08rem)', fontWeight: 500 }}>
                  <Words text="At GharKaMali, our vision is to make plant care simple, reliable, and accessible for every home. In today's busy lifestyle, many people love plants but struggle to maintain them due to lack of time or proper guidance. We aim to become a trusted platform for professional plant care services that help homes and communities keep their plants healthy, green, and thriving." />
                </p>
              </div>
            </div>

            {/* Right side: 2x2 Values Grid */}
            <div className="brand-values-grid">
              {[
                { title: 'Trust', desc: 'Providing reliable and honest services that customers can depend on.', Icon: IcShield },
                { title: 'Care', desc: 'Treating every plant with attention, responsibility, and genuine care.', Icon: IcLeaf },
                { title: 'Quality', desc: 'Delivering professional gardening solutions that actually work.', Icon: IcStar },
                { title: 'Sustainability', desc: 'Encouraging greener homes and healthier living spaces.', Icon: IcSun }
              ].map((v, i) => (
                <div key={i} className="value-card v-glass" data-story="value" style={{
                  textAlign: 'left',
                  padding: '32px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                  borderRadius: 26,
                }}>
                  <div className="v-orb">
                    <v.Icon />
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, color: 'var(--ink)', marginBottom: 8, fontSize: '1.25rem' }}>{v.title}</div>
                    <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', lineHeight: 1.6, margin: 0, fontWeight: 500 }}>{v.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══ SHOP PREVIEW ═══ (disabled while SHOP_ENABLED is false) */}
      {SHOP_ENABLED && shopProducts?.length > 0 && (
        <section className="section marketplace-section" style={{ background: 'transparent' }}>
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 20 }}>
              <div style={{ maxWidth: 540, textAlign: 'left' }}>
                <div className="section-divider-line" style={{ margin: '0 0 16px' }} />
                <span className="overline overline-dot" style={{ justifyContent: 'flex-start' }}>GharKaMali Market</span>
                <h2 className="display" style={{ color: 'var(--forest)', marginTop: 10, textAlign: 'left' }}>Premium Plant Utilities</h2>
                <p className="lead" style={{ textAlign: 'left', marginLeft: 0 }}>Curated organic fertilizers, elite tools, and exotic species.</p>
              </div>
              <Link href="/shop" className="btn btn-outline btn-3d-plant" style={{ background: '#fff', fontWeight: 700, borderColor: 'var(--forest)', color: 'var(--forest)', position: 'relative', overflow: 'visible' }}>
                Explore Marketplace
              </Link>
            </div>
            <ScrollMarquee id="shop-track" speed={0.55} gap={24}>
              {[...shopProducts, ...shopProducts].map((p: any, i: number) => (
                <ProductCard
                  key={`${p._id || p.id}-${i}`}
                  product={p}
                  index={i}
                  style={{ width: 300, flexShrink: 0, padding: 0 }}
                />
              ))}
            </ScrollMarquee>
          </div>
        </section>
      )}
      {/* ═══ FINAL CTA ═══ */}
      <section className="section final-cta" id="cta" data-no-reveal>
        {/* Light gardening video background */}
        <video autoPlay loop muted playsInline data-parallax="0.25" style={{ position: 'absolute', inset: '-15% 0', width: '100%', height: '130%', objectFit: 'cover', zIndex: 0, opacity: 0.22 }}>
          <source src="/bg.mp4" type="video/mp4" />
        </video>
        <div style={{ position: 'absolute', inset: 0, zIndex: 1, background: 'linear-gradient(145deg, rgba(245,249,244,0.92) 0%, rgba(228,241,232,0.88) 50%, rgba(245,249,244,0.92) 100%)', pointerEvents: 'none' }} />
        <div className="container" style={{ textAlign: 'center', position: 'relative', zIndex: 2 }}>
          <div className="final-cta-box v-glass" data-story="cta" style={{ padding: 'clamp(36px,6vw,80px) clamp(20px,5vw,60px)', borderRadius: 'clamp(28px,5vw,52px)', boxShadow: '0 20px 80px rgba(3,65,26,0.10), 0 4px 20px rgba(3,65,26,0.07)', position: 'relative', overflow: 'hidden' }}>
            {/* Soft radial glows */}
            <div style={{ position: 'absolute', right: -60, top: -60, width: 340, height: 340, borderRadius: '50%', background: 'radial-gradient(circle, rgba(237,207,135,0.15) 0%, transparent 70%)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', left: -40, bottom: -40, width: 240, height: 240, borderRadius: '50%', background: 'radial-gradient(circle, rgba(3,65,26,0.07) 0%, transparent 70%)', pointerEvents: 'none' }} />

            <h2 className="heading-two-tone" style={{ fontWeight: 700, marginBottom: 16, lineHeight: 1.15, position: 'relative', fontStyle: 'normal' }}>
              Give Your Plants the<br />
              <span>Care They Deserve</span>
            </h2>
            <p style={{ color: 'var(--text-2)', fontSize: 'clamp(0.88rem, 1.4vw, 1rem)', maxWidth: 640, margin: '0 auto 32px', lineHeight: 1.75, fontWeight: 500 }}>
              Book your first visit today and experience professional plant care at home.
            </p>
            <div className="final-cta-actions" style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href="/book" className="btn btn-primary btn-xl btn-3d-plant" style={{ position: 'relative', overflow: 'visible' }}>
                Book Now @ ₹349 <IcArrow />
              </Link>
              <a href={WA_URL} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-xl btn-3d-plant" style={{ position: 'relative', overflow: 'visible' }}>
                <IcWhatsApp /> Chat with Us
              </a>
            </div>
          </div>
        </div>
      </section>
      {/* ═══ TESTIMONIALS ═══ */}
      <TestimonialsSection reviews={activeReviews} />

      {/* ═══ SERVICES CTA BANNER ═══ */}
      <section className="section" style={{ padding: 'clamp(40px,6vw,80px) 0', position: 'relative', zIndex: 11 }}>
        <div className="container">
          <div
            className="v-pod"
            data-story="rise"
            style={{
              position: 'relative',
              borderRadius: 'clamp(24px, 4vw, 36px)',
              border: '1px solid rgba(143, 217, 174, 0.22)',
              boxShadow: '0 24px 80px rgba(2, 26, 9, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.1)',
              overflow: 'hidden',
              padding: 'clamp(32px, 5vw, 64px) clamp(24px, 4vw, 56px)',
            }}
          >
            {/* Background Glow Orbs */}
            <div style={{ position: 'absolute', top: '-20%', right: '-10%', width: 450, height: 450, borderRadius: '50%', background: 'radial-gradient(circle, rgba(217, 242, 122, 0.12) 0%, transparent 70%)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', bottom: '-20%', left: '-5%', width: 350, height: 350, borderRadius: '50%', background: 'radial-gradient(circle, rgba(201, 168, 76, 0.1) 0%, transparent 70%)', pointerEvents: 'none' }} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 'clamp(24px, 4vw, 48px)', alignItems: 'center', position: 'relative', zIndex: 2 }}>

              {/* Left Column: Heading & Info */}
              <div style={{ textAlign: 'left' }}>

                <h2 style={{ fontSize: 'clamp(1.8rem, 3.5vw, 2.8rem)', fontWeight: 600, color: '#ffffff', margin: '0 0 16px', letterSpacing: '-0.02em', lineHeight: 1.18 }}>
                  Not sure which service <br className="hidden-mobile" />
                  <span style={{ color: 'var(--lime)' }}>is right for your space?</span>
                </h2>

                <p style={{ color: 'rgba(255, 255, 255, 0.75)', fontSize: 'clamp(0.92rem, 1.4vw, 1.05rem)', lineHeight: 1.7, margin: 0, maxWidth: 500, fontWeight: 400 }}>
                  Browse our full service catalog — see detailed checklists of what's included, transparent pricing, and instant FAQs before booking.
                </p>
              </div>

              {/* Right Column: Interactive Highlights & CTAs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

                {/* 3 Featured Badges */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    { title: 'One-Time Plant Care', sub: 'Complete health visit & basic planting', tag: 'Popular' },
                    { title: 'Monthly Plant Care', sub: 'Build your own plan — your plants, visits & days', tag: 'From ₹1,199/mo' },
                    { title: 'Garden Setup & Design', sub: 'Custom balconies, terraces & indoor setups', tag: 'Custom' },
                  ].map((item, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '12px 16px',
                        borderRadius: 14,
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        backdropFilter: 'blur(10px)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--lime)', flexShrink: 0, boxShadow: '0 0 8px var(--lime)' }} />
                        <div>
                          <div style={{ color: '#ffffff', fontSize: '0.92rem', fontWeight: 700, lineHeight: 1.2 }}>{item.title}</div>
                          <div style={{ color: 'rgba(255, 255, 255, 0.55)', fontSize: '0.76rem', marginTop: 2 }}>{item.sub}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.65rem', fontWeight: 800, background: 'rgba(217, 242, 122, 0.15)', color: 'var(--lime)', borderRadius: 99, padding: '3px 10px', textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0 }}>
                        {item.tag}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
                  <Link
                    href="/services"
                    style={{
                      flex: '1 1 180px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: 'var(--lime)',
                      color: 'var(--ink)',
                      padding: '14px 24px',
                      borderRadius: 99,
                      fontWeight: 700,
                      textDecoration: 'none',
                      fontSize: '0.92rem',
                      boxShadow: '0 6px 20px rgba(217, 242, 122, 0.3)',
                      transition: 'all 0.25s ease',
                    }}
                  >
                    Browse All 15 Services <IcArrow />
                  </Link>
                  <Link
                    href="/book"
                    style={{
                      flex: '1 1 130px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: 'rgba(255, 255, 255, 0.08)',
                      color: '#ffffff',
                      padding: '14px 20px',
                      borderRadius: 99,
                      fontWeight: 700,
                      textDecoration: 'none',
                      fontSize: '0.92rem',
                      border: '1.5px solid rgba(255, 255, 255, 0.2)',
                      transition: 'all 0.25s ease',
                    }}
                  >
                    Book Visit
                  </Link>
                </div>

              </div>

            </div>
          </div>
        </div>
      </section>

      {/* ═══ BLOG JOURNAL ═══ */}
      {blogs?.length > 0 && (
        <section className="section" data-no-reveal style={{ position: 'relative', zIndex: 11 }}>
          <div className="container">
            <div style={{ textAlign: 'center', marginBottom: 32 }}>
              <div className="section-divider-line" data-story-rule />
              <span className="overline overline-dot">Botanical Journal</span>
              <h2 className="display-2" data-story="title" style={{ color: 'var(--ink)', marginTop: 12 }}><Words text="Learn Realistic Plant Care" /></h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 32 }}>
              {blogs?.length > 0 ? blogs.slice(0, 3).map((b: any, bi: number) => (
                <Link key={b._id} href={`/blogs/${b.slug}`} className={`-d${bi + 1}`} style={{ display: 'flex', flexDirection: 'column', gap: 18, textDecoration: 'none' }}>
                  <div className="blog-img-zoom" data-story="wipe" style={{ position: 'relative', aspectRatio: '16/10' }}>
                    <img src={b.thumbnail || '/img-2.jpeg'} alt={b.title || 'GharKaMali plant care blog'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <div style={{ position: 'absolute', top: 16, left: 16, background: 'rgba(255,255,255,0.92)', padding: '6px 16px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, color: 'var(--forest)', backdropFilter: 'blur(8px)' }}>{b.category?.name || 'Expert Tips'}</div>
                  </div>
                  <div style={{ padding: '0 8px' }}>
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', color: 'var(--ink)', fontWeight: 600, marginBottom: 8, lineHeight: 1.3 }}>{b.title}</h3>
                    <p style={{ color: 'var(--text-2)', fontSize: '0.95rem', lineHeight: 1.7, opacity: 0.8 }}>Expert insights on modern plant care and garden health...</p>
                  </div>
                </Link>
              )) : null}
            </div>
            <div style={{ textAlign: 'center', marginTop: 48 }}>
              <Link href="/blogs" className="btn btn-forest btn-lg btn-3d-plant" style={{ position: 'relative', overflow: 'visible' }}>View All Articles</Link>
            </div>
          </div>
        </section>
      )}

      {/* ═══ PLANS PREVIEW ═══ */}
      {plans.length > 0 && (
        <section id="subscription-experience" className="section" data-no-reveal style={{ zIndex: 11 }}>
          <div className="container">
            <div style={{ textAlign: 'center', marginBottom: 32 }}>
              <div className="section-divider-line" data-story-rule />
              <span className="overline overline-dot">Subscription Experience</span>
              <h2 className="display-2" data-story="title" style={{ color: 'var(--ink)', marginTop: 12, letterSpacing: '-0.02em' }}><Words text="Book a Visit or" /> <span style={{ color: 'var(--leaf)', fontStyle: 'normal' }}><Words text="Build Your Monthly Plan" /></span></h2>
            </div>

            <div data-story="rise" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'center', marginBottom: 32 }}>
              {(plans.filter((p: any) => p.is_featured === 1).length > 0
                ? plans.filter((p: any) => p.is_featured === 1)
                : plans.slice(0, 3)
              ).map((plan: any, i: number) => {
                const isDark = plan.plan_type === 'subscription';
                const coverage = planCoverageText(plan);
                const prefix = pricePrefix(plan);
                return (
                  <div key={plan._id || i} className={`plan-home-card ${isDark ? 'v-pod' : 'v-glass'}`} data-tilt style={{
                    flex: '1 1 min(360px, calc(100vw - 40px))',
                    maxWidth: 420,
                    borderRadius: 'clamp(24px,4vw,32px)',
                    padding: '32px 28px',
                    position: 'relative',
                    boxShadow: isDark ? 'var(--sh-xl)' : 'var(--sh-md)',
                    transition: 'all 0.4s var(--ease)',
                  }}>
                    {!!plan.is_best_value && <div style={{ position: 'absolute', top: 20, left: '50%', transform: 'translateX(-50%)', background: 'var(--gold)', color: 'var(--forest)', padding: '4px 16px', borderRadius: 99, fontSize: '0.65rem', fontWeight: 900, whiteSpace: 'nowrap', boxShadow: '0 4px 12px rgba(201,168,76,0.3)', zIndex: 5 }}>BEST VALUE</div>}

                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: isDark ? 'rgba(255,255,255,0.6)' : 'var(--sage)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>{plan.plan_type === 'subscription' ? 'Monthly' : plan.plan_type === 'ondemand' ? 'One-time' : plan.plan_type}</div>
                    <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.7rem', fontWeight: 600, color: isDark ? '#fff' : 'var(--ink)', marginBottom: 10, letterSpacing: '-0.02em' }}>{plan.name}</h3>
                    <p style={{ color: isDark ? 'rgba(255,255,255,0.7)' : 'var(--text-2)', fontSize: '0.92rem', marginBottom: coverage ? 12 : 32, lineHeight: 1.6 }}>{plan.tagline || cleanPlanDescription(plan.description) || 'Elevate your living space with our premium botanical maintenance plans.'}</p>
                    {plan.plan_type === 'subscription' && coverage && (
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: isDark ? 'var(--gold)' : 'var(--forest)', marginBottom: 32 }}>🌿 {coverage}</div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 36, flexWrap: 'wrap', maxWidth: '100%', overflow: 'hidden' }}>
                      {prefix && <span style={{ fontSize: '0.95rem', color: isDark ? 'rgba(255,255,255,0.75)' : 'var(--sage)', fontWeight: 700, flexShrink: 0 }}>{prefix.trim()}</span>}
                      <span style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', fontWeight: 600, color: isDark ? 'var(--lime)' : 'var(--ink)', letterSpacing: '-0.01em', wordBreak: 'break-word' }}>₹{getPlanPrice(plan)}</span>
                      <span style={{ fontSize: '0.88rem', color: isDark ? 'rgba(255,255,255,0.4)' : 'var(--sage)', fontWeight: 600, flexShrink: 0 }}>{priceSuffix(plan)}</span>
                    </div>

                    <Link href={planHref(plan, planSlug(plan))} className={`btn ${isDark ? 'btn-gold' : 'btn-forest'} btn-lg`} style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: '0.88rem' }}>
                      {planButtonText(plan)} →
                    </Link>
                  </div>
                );
              })}
            </div>

            <div style={{ textAlign: 'center' }}>
              <div style={{ height: 1.5, background: 'linear-gradient(90deg, transparent, var(--border-gold), transparent)', marginBottom: 28, maxWidth: 400, margin: '0 auto 48px' }} />
              <Link href="/book/monthly" className="btn btn-outline btn-lg" style={{ padding: '16px 52px', fontSize: '0.88rem', fontWeight: 700 }}>
                Start Monthly Care
              </Link>
            </div>
          </div>
        </section>
      )}

      <GrowthVine />
      <Footer />

      <AppDownloadPopup />
    </SmoothScrollProvider>
  );
}
