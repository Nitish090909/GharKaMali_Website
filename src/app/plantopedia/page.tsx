'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/store/auth';
import { diagnosePlant, getDiagnoseCrops, getPlantHistory, type DiagnosisResult } from '@/lib/api';

const IcCamera = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>;
const IcImage = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>;
const IcLeaf = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>;
const IcClock = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;

const TIPS = ['One leaf, filling most of the frame', 'Daylight, no flash, not blurry', 'Show the spots or damage clearly'];

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  healthy: { bg: 'rgba(16,185,129,0.12)', fg: '#047857', label: 'Healthy' },
  diseased: { bg: 'rgba(220,38,38,0.10)', fg: '#b91c1c', label: 'Needs care' },
  uncertain: { bg: 'rgba(107,114,128,0.12)', fg: '#4b5563', label: 'Not sure' },
  not_a_leaf: { bg: 'rgba(107,114,128,0.12)', fg: '#4b5563', label: 'No leaf found' },
};

// Phone photos are 3–8 MB; the model only needs 224 px. Shrinking to 1024 px
// makes the upload fast on mobile data and applies the camera's rotation.
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej()), 'image/jpeg', 0.9));
  } catch {
    return file;
  }
}

function statusKey(r: { status: string; is_healthy?: boolean }) {
  if (r.status === 'not_a_leaf' || r.status === 'uncertain') return r.status;
  return r.is_healthy ? 'healthy' : 'diseased';
}

function List({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--earth)', marginBottom: 8 }}>{title}</div>
      <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: '0.9rem', lineHeight: 1.7 }}>
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
    </div>
  );
}

function ResultCard({ r, onReset }: { r: DiagnosisResult; onReset: () => void }) {
  const st = STATUS_STYLE[statusKey(r)];
  const heading = r.status === 'not_a_leaf' ? 'No leaf found'
    : r.status === 'uncertain' ? 'We are not sure'
    : r.is_healthy ? 'Looks healthy' : (r.disease || r.title);
  const needsDoctor = r.status === 'uncertain' || (!r.is_healthy && r.status !== 'not_a_leaf');

  return (
    <div style={{ marginTop: 28, padding: 'clamp(20px,4vw,28px)', background: '#fff', border: '1.5px solid var(--border-gold)', borderRadius: 24, animation: 'fade-up 0.4s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <span style={{ background: st.bg, color: st.fg, padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{st.label}</span>
        {r.type && r.type !== 'None' && r.status !== 'uncertain' && <span style={{ fontSize: '0.75rem', color: 'var(--sage)', fontWeight: 700 }}>{r.type}</span>}
      </div>
      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.3rem,4vw,1.7rem)', fontWeight: 900, color: 'var(--forest)', margin: '0 0 4px' }}>{heading}</h3>
      {r.crop && <p style={{ margin: 0, color: 'var(--earth)', fontWeight: 700, fontSize: '0.9rem' }}>{r.crop.name} · {r.crop.local}</p>}

      {r.status !== 'not_a_leaf' && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
            <span>Confidence</span><span>{r.confidence}%</span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
            <div style={{ width: `${r.confidence}%`, height: '100%', background: r.confidence >= 75 ? 'var(--forest)' : 'var(--gold)' }} />
          </div>
        </div>
      )}

      {(r.symptoms || r.message) && <p style={{ marginTop: 16, color: 'var(--text-2)', lineHeight: 1.7, fontSize: '0.92rem' }}>{r.symptoms || r.message}</p>}
      {r.status === 'symptom' && !r.is_healthy && !r.crop && (
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: -6 }}>This plant isn&apos;t one our scanner knows by name, so we&apos;re showing the type of problem we can see.</p>
      )}
      {r.note && <p style={{ marginTop: 10, padding: '10px 14px', background: 'rgba(201,168,76,0.1)', borderRadius: 12, fontSize: '0.85rem', color: 'var(--earth)', fontWeight: 600 }}>{r.note}</p>}

      <List title="Organic treatment" items={r.treatment?.organic} />
      <List title="Chemical treatment (follow the product label)" items={r.treatment?.chemical} />
      <List title={r.is_healthy ? 'Keep it healthy' : 'Prevention'} items={r.prevention} />

      {!!r.top?.length && r.status !== 'diagnosed' && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--earth)', marginBottom: 8 }}>Closest matches</div>
          {r.top.map(t => (
            <div key={t.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-2)', padding: '4px 0' }}>
              <span>{t.crop} — {t.disease}</span><span style={{ fontWeight: 700 }}>{t.confidence}%</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
        <button onClick={onReset} className="btn" style={{ flex: 1, minWidth: 140, padding: '12px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 14, fontWeight: 700, color: 'var(--forest)', cursor: 'pointer' }}>Scan another leaf</button>
        {needsDoctor && (
          <Link href="/services/plant-doctor" className="btn btn-primary" style={{ flex: 1, minWidth: 140, padding: '12px', borderRadius: 14, fontWeight: 800, textAlign: 'center' }}>Book a Plant Doctor visit</Link>
        )}
      </div>
      <p style={{ marginTop: 14, fontSize: '0.72rem', color: 'var(--text-faint)', lineHeight: 1.6 }}>AI suggestion from a leaf photo — not a lab test. For valuable plants or fast-spreading problems, get a gardener to check.</p>
    </div>
  );
}

export default function PlantopediaPage() {
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [crop, setCrop] = useState('');
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [drag, setDrag] = useState(false);

  const { data: crops = [] } = useQuery({ queryKey: ['diagnose-crops'], queryFn: getDiagnoseCrops, staleTime: Infinity });
  const { data: histRaw } = useQuery({ queryKey: ['plant-history', 'diagnose'], queryFn: () => getPlantHistory('diagnose'), enabled: isAuthenticated });
  const history: any[] = Array.isArray(histRaw) ? histRaw : [];

  const onFile = (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { toast.error('Please choose a photo'); return; }
    setFile(f); setResult(null);
    setPreview(URL.createObjectURL(f));
  };

  const reset = () => { setFile(null); setPreview(null); setResult(null); };

  const scan = async () => {
    if (!file) return;
    if (!isAuthenticated) { toast.error('Please log in to scan a leaf'); return; }
    setLoading(true);
    try {
      const form = new FormData();
      form.append('image', await shrink(file), 'leaf.jpg');
      if (crop) form.append('crop', crop);
      const gid = useAuth.getState().user?.geofence_id;
      if (gid) form.append('geofence_id', String(gid));
      setResult(await diagnosePlant(form));
      qc.invalidateQueries({ queryKey: ['plant-history', 'diagnose'] });
    } catch (e: any) {
      toast.error(e?.message || 'Scan failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const chip = (key: string, label: string) => (
    <button key={key} onClick={() => setCrop(key)} type="button"
      style={{ padding: '8px 14px', borderRadius: 99, border: `1.5px solid ${crop === key ? 'var(--forest)' : 'var(--border)'}`, background: crop === key ? 'var(--forest)' : '#fff', color: crop === key ? '#fff' : 'var(--forest)', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
      {label}
    </button>
  );

  return (
    <>
      <Navbar />
      <div style={{ background: 'var(--bg)', paddingTop: 'var(--nav-h)', minHeight: '100svh' }}>
        <div className="container" style={{ textAlign: 'center', padding: 'clamp(40px,8vw,72px) 0 32px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: 99, padding: '6px 18px', marginBottom: 20 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.16em' }}>AI Plant Doctor</span>
          </div>
          <h1 className="display-1" style={{ color: 'var(--forest)', marginBottom: 14, letterSpacing: '-0.03em' }}>Scan a leaf, <span style={{ color: 'var(--earth)' }}>find the problem</span></h1>
          <p style={{ fontSize: 'clamp(0.95rem,1.5vw,1.1rem)', color: 'var(--text-2)', maxWidth: 520, margin: '0 auto', lineHeight: 1.7 }}>
            Take a photo of a sick leaf. Our AI spots the disease and tells you how to treat it — organic and chemical options.
          </p>
        </div>

        <div className="container" style={{ paddingBottom: 80 }}>
          <div style={{ maxWidth: 680, margin: '0 auto 56px', background: '#fff', border: '2px solid var(--border-gold)', borderRadius: 32, padding: 'clamp(20px,5vw,44px)', boxShadow: 'var(--sh-lg)' }}>
            <div style={{ fontWeight: 800, color: 'var(--forest)', marginBottom: 10, fontSize: '0.95rem' }}>1. Which plant is it? <span style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.8rem' }}>(optional — improves accuracy)</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 26 }}>
              {chip('', 'Not sure')}
              {crops.map(c => chip(c.key, c.name))}
              {chip('other', 'Other / flowering / indoor plant')}
            </div>

            <div style={{ fontWeight: 800, color: 'var(--forest)', marginBottom: 10, fontSize: '0.95rem' }}>2. Photo of the leaf</div>
            <div
              onClick={() => !preview && galleryRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
              style={{ border: `2px dashed ${drag ? 'var(--forest)' : 'var(--border-mid)'}`, borderRadius: 22, padding: preview ? 12 : '32px 20px', textAlign: 'center', cursor: preview ? 'default' : 'pointer', background: drag ? 'rgba(3,65,26,0.03)' : 'var(--bg-elevated)' }}
            >
              {preview ? (
                <img src={preview} alt="Leaf to scan" style={{ maxHeight: 320, maxWidth: '100%', borderRadius: 14, objectFit: 'contain' }} />
              ) : (
                <>
                  <div style={{ color: 'var(--forest)', opacity: 0.6, display: 'flex', justifyContent: 'center', marginBottom: 10 }}><IcLeaf /></div>
                  <p style={{ fontWeight: 700, color: 'var(--forest)', margin: '0 0 10px' }}>Take a photo or drop one here</p>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.8 }}>
                    {TIPS.map(t => <li key={t}>✓ {t}</li>)}
                  </ul>
                </>
              )}
            </div>
            {/* capture="environment" opens the back camera on phones */}
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
            <input ref={galleryRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

            {!result && (
              <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
                {!preview ? (
                  <>
                    <button onClick={() => cameraRef.current?.click()} style={btn(true)}><IcCamera /> Take photo</button>
                    <button onClick={() => galleryRef.current?.click()} style={btn(false)}><IcImage /> Upload photo</button>
                  </>
                ) : (
                  <>
                    <button onClick={reset} disabled={loading} style={{ ...btn(false), flex: 1 }}>Change photo</button>
                    <button onClick={scan} disabled={loading} style={{ ...btn(true), flex: 2 }}>
                      {loading ? <><span style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} /> Scanning…</> : <><IcLeaf /> Scan leaf</>}
                    </button>
                  </>
                )}
              </div>
            )}
            {!isAuthenticated && <p style={{ marginTop: 12, fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}><Link href="/login?redirect=/plantopedia" style={{ color: 'var(--forest)', fontWeight: 700 }}>Log in</Link> to scan — it&apos;s free.</p>}

            {result && <ResultCard r={result} onReset={reset} />}
          </div>

          {history.length > 0 && (
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 'clamp(1.3rem,3vw,1.7rem)', color: 'var(--forest)', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <IcClock /> Your scans
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                {history.map((h: any) => {
                  const st = STATUS_STYLE[h.health_status] || STATUS_STYLE.uncertain;
                  return (
                    <div key={h.id} className="card" style={{ padding: 0, borderRadius: 20, overflow: 'hidden', cursor: h.raw_response ? 'pointer' : 'default' }}
                      onClick={() => { if (h.raw_response) { setResult(h.raw_response); setPreview(h.image_url); setFile(null); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}>
                      {h.image_url && <img src={h.image_url} alt={h.disease_name || h.plant_name} style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block' }} />}
                      <div style={{ padding: 14 }}>
                        <span style={{ background: st.bg, color: st.fg, padding: '2px 10px', borderRadius: 99, fontSize: '0.65rem', fontWeight: 800, textTransform: 'uppercase' }}>{st.label}</span>
                        <div style={{ fontWeight: 800, color: 'var(--forest)', marginTop: 8 }}>{h.disease_name || (h.health_status === 'healthy' ? 'Healthy' : 'Leaf scan')}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--sage)', marginTop: 2 }}>{h.plant_name} · {new Date(h.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
      <style jsx global>{`
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes fade-up{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
      `}</style>
    </>
  );
}

function btn(primary: boolean): React.CSSProperties {
  return {
    flex: 1, minWidth: 140, padding: '13px 16px', borderRadius: 14, fontWeight: 800, fontSize: '0.92rem', cursor: 'pointer',
    fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    background: primary ? 'var(--forest)' : 'var(--bg-elevated)', color: primary ? '#fff' : 'var(--forest)',
    border: primary ? 'none' : '1px solid var(--border)',
  };
}
