'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getVisitReport, confirmVisit } from '@/lib/api';

// Customer view of the structured visit report (GET /visits/:bookingId/report):
// plant-health summary, checklist, materials & treatments, the pest inspection
// (free on every visit) and any paid treatment, photos, customer requests the
// gardener logged, and the next recommended action. Completed visits can be
// confirmed or disputed (a dispute needs a note).

const STATUS_LABEL: Record<string, string> = {
  scheduled: 'Scheduled', gardener_assigned: 'Gardener assigned', gardener_en_route: 'Gardener on the way',
  gardener_arrived: 'Gardener arrived', visit_started: 'Visit started', checklist_in_progress: 'Visit in progress',
  completed: 'Completed', customer_viewed: 'Completed', follow_up_required: 'Follow-up needed',
  cancelled: 'Cancelled', failed: 'Visit could not be completed',
};
const CHECK_STATUS: Record<string, [string, string]> = {
  done: ['Done', '#16a34a'], not_required: ['Not needed', '#6b7280'], no: ['Not done', '#b91c1c'], recommended: ['Recommended', '#b45309'],
};
const HEALTH_COLOR: Record<string, string> = {
  excellent: '#16a34a', good: '#22c55e', needs_attention: '#d97706', pest_disease_suspected: '#dc2626', critical: '#991b1b', not_assessable: '#6b7280',
};

const card: React.CSSProperties = { background: 'var(--bg-card)', borderRadius: 24, padding: '22px 24px', border: '1px solid var(--border)' };
const sub: React.CSSProperties = { fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.07em' };
const fmtDate = (d?: string | null) => d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function VisitReport({ bookingId, onBookTreatment }: { bookingId: number; onBookTreatment?: () => void }) {
  const qc = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [note, setNote] = useState('');
  const [zoom, setZoom] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery<any>({
    queryKey: ['visit-report', bookingId],
    queryFn: () => getVisitReport(bookingId),
    retry: false,
    staleTime: 30_000,
  });

  const confirmMut = useMutation({
    mutationFn: (action: 'confirm' | 'dispute') => confirmVisit(bookingId, action, action === 'dispute' ? note.trim() : undefined),
    onSuccess: (res: any, action) => {
      toast.success(res?.message || (action === 'confirm' ? 'Thanks for confirming the visit.' : 'Thanks — our team will look into it.'));
      setDisputeOpen(false); setNote('');
      qc.invalidateQueries({ queryKey: ['visit-report', bookingId] });
    },
    onError: (e: any) => toast.error(e?.message || 'Could not save your response'),
  });

  if (isLoading) return <div className="skeleton" style={{ height: 140, borderRadius: 24 }} />;
  if (error || !data) return null;

  const r = data;
  const s = r.summary || {};
  const checklist: any[] = r.checklist?.items || [];
  const materials: any[] = r.materials || [];
  const pc = r.pest_control || null;
  const photos = r.photos || {};
  const allPhotos: { url: string; caption?: string; group: string }[] = [
    ...(photos.before || []).map((p: any) => ({ ...p, group: 'Before' })),
    ...(photos.after || []).map((p: any) => ({ ...p, group: 'After' })),
    ...(photos.other || []).map((p: any) => ({ ...p, group: 'Photo' })),
  ].filter(p => p.url);
  const requests: any[] = Array.isArray(r.customer_requests) ? r.customer_requests : [];
  const healthKey = String(s.plant_health_category || '').toLowerCase();
  const next = r.next_action || (r.checklist?.next_action ? { note: r.checklist.next_action, date: r.checklist.next_action_date } : null);
  const isDone = ['completed', 'customer_viewed', 'follow_up_required'].includes(r.report_status);
  const confirmed = s.customer_confirmation;

  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h3 style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Visit Report</h3>
        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '4px 12px', borderRadius: 99, background: 'rgba(3,65,26,0.07)', color: 'var(--forest)' }}>
          {STATUS_LABEL[r.report_status] || String(r.report_status || '').replace(/_/g, ' ')}
        </span>
      </div>

      {(s.plant_health_label || Number(r.duration_minutes) > 0) && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {s.plant_health_label && (
            <div style={{ padding: '10px 14px', borderRadius: 14, background: 'var(--bg)', flex: '1 1 180px' }}>
              <div style={sub}>Plant health</div>
              <div style={{ fontWeight: 800, color: HEALTH_COLOR[healthKey] || 'var(--forest)' }}>{s.plant_health_label}</div>
              {s.plant_health_note && <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 4, lineHeight: 1.5 }}>{s.plant_health_note}</div>}
            </div>
          )}
          {Number(r.duration_minutes) > 0 && (
            <div style={{ padding: '10px 14px', borderRadius: 14, background: 'var(--bg)' }}>
              <div style={sub}>Time spent</div>
              <div style={{ fontWeight: 800 }}>{r.duration_minutes} min</div>
            </div>
          )}
        </div>
      )}

      {s.follow_up_required && (
        <div style={{ padding: '12px 14px', borderRadius: 12, background: '#fff8e1', border: '1.5px solid #f5c842', color: '#7a5c00', fontSize: '0.84rem', fontWeight: 600, lineHeight: 1.5 }}>
          Follow-up recommended{s.follow_up_date ? ` by ${fmtDate(s.follow_up_date)}` : ''}{s.follow_up_reason ? `: ${s.follow_up_reason}` : '.'}
        </div>
      )}

      {checklist.length > 0 && (
        <div>
          <div style={sub}>Checklist</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {checklist.map((c: any) => {
              const [lbl, col] = CHECK_STATUS[c.status] || [String(c.status || ''), '#6b7280'];
              return (
                <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-2)' }}>{c.label}{c.note ? <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)' }}>{c.note}</span> : null}</span>
                  <span style={{ fontWeight: 700, color: col, whiteSpace: 'nowrap' }}>{lbl}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {pc && (
        <div>
          <div style={sub}>Pest check</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-2)', lineHeight: 1.6 }}>
            {pc.inspection
              ? <>Inspection (included free): <strong>{String(pc.inspection.status || 'done').replace(/_/g, ' ')}</strong>{pc.inspection.note ? ` — ${pc.inspection.note}` : ''}</>
              : 'Pest inspection is part of every visit at no extra charge.'}
            {pc.pests_found && <div>Pests or disease spotted on this visit.</div>}
            {pc.treatment_paid && <div>Paid pest treatment: <strong>{pc.treatment_done ? 'done' : 'booked'}</strong>{pc.treatment?.note ? ` — ${pc.treatment.note}` : ''}</div>}
          </div>
          {pc.recommend_treatment && !pc.treatment_paid && (
            <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 12, background: 'rgba(3,65,26,0.05)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--forest)', marginBottom: 8 }}>Your gardener recommends a pest treatment. Treatment is a paid service.</div>
              {onBookTreatment
                ? <button onClick={onBookTreatment} className="btn btn-forest btn-sm">Book pest treatment</button>
                : <Link href="/book?service=plant-pest-control" className="btn btn-forest btn-sm">Book pest treatment</Link>}
            </div>
          )}
        </div>
      )}

      {materials.length > 0 && (
        <div>
          <div style={sub}>Materials used</div>
          {materials.map((m: any, i: number) => (
            <div key={i} style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 4 }}>
              {m.item}{m.quantity ? ` — ${m.quantity}${m.unit ? ` ${m.unit}` : ''}` : ''}{m.area_treated ? ` (${m.area_treated})` : ''}
              {m.next_due_date && <span style={{ color: 'var(--text-muted)' }}> · next due {fmtDate(m.next_due_date)}</span>}
            </div>
          ))}
        </div>
      )}

      {Array.isArray(r.plant_health) && r.plant_health.some((p: any) => p.remarks || (p.conditions || []).length) && (
        <div>
          <div style={sub}>Plant observations</div>
          {r.plant_health.map((p: any, i: number) => (
            <div key={i} style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 4 }}>
              {(p.conditions || []).join(', ')}{p.remarks ? `${(p.conditions || []).length ? ' — ' : ''}${p.remarks}` : ''}
            </div>
          ))}
        </div>
      )}

      {allPhotos.length > 0 && (
        <div>
          <div style={sub}>Photos</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8 }}>
            {allPhotos.map((p, i) => (
              <button key={i} type="button" onClick={() => setZoom(p.url)} style={{ padding: 0, border: 'none', background: 'none', cursor: 'zoom-in', textAlign: 'left' }}>
                <img src={p.url} alt={p.caption || p.group} style={{ width: '100%', aspectRatio: '1/1', objectFit: 'cover', borderRadius: 12 }} />
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>{p.group}{p.caption ? ` · ${p.caption}` : ''}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {(r.gardener_note_text || (r.completed_tasks || []).length > 0) && (
        <div>
          <div style={sub}>Gardener&apos;s notes</div>
          {(r.completed_tasks || []).length > 0 && <div style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 6 }}>Work done: {(r.completed_tasks || []).join(', ')}</div>}
          {r.gardener_note_text && <div style={{ padding: '10px 12px', background: 'var(--bg)', borderRadius: 12, fontSize: '0.85rem', color: 'var(--text-2)', lineHeight: 1.6, whiteSpace: 'pre-line' }}>{r.gardener_note_text}</div>}
        </div>
      )}

      {requests.length > 0 && (
        <div>
          <div style={sub}>Your requests</div>
          {requests.map((q: any, i: number) => (
            <div key={q.id ?? i} style={{ fontSize: '0.84rem', color: 'var(--text-2)', marginBottom: 4 }}>
              {typeof q === 'string' ? q : `${String(q.category || '').replace(/_/g, ' ')}${q.details ? ` — ${q.details}` : ''}${q.status ? ` (${q.status})` : ''}`}
            </div>
          ))}
          <Link href="/requests" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--forest)' }}>See all requests →</Link>
        </div>
      )}

      {next && (next.note || next.date) && (
        <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(3,65,26,0.05)', fontSize: '0.85rem', color: 'var(--forest)', fontWeight: 600 }}>
          Next recommended: {next.note || 'next visit'}{next.date ? ` (${fmtDate(next.date)})` : ''}
        </div>
      )}

      {isDone && (
        confirmed ? (
          <div style={{ fontSize: '0.82rem', color: confirmed === 'dispute' || confirmed === 'disputed' ? '#b91c1c' : '#16a34a', fontWeight: 700 }}>
            {confirmed === 'dispute' || confirmed === 'disputed' ? 'You reported a problem with this visit. Our team will get back to you.' : 'You confirmed this visit. Thank you!'}
          </div>
        ) : disputeOpen ? (
          <div>
            <textarea className="form-input" rows={3} value={note} onChange={e => setNote(e.target.value.slice(0, 1000))} placeholder="What went wrong? (required)" style={{ resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button onClick={() => setDisputeOpen(false)} className="btn btn-outline btn-sm">Back</button>
              <button onClick={() => confirmMut.mutate('dispute')} disabled={!note.trim() || confirmMut.isPending} className="btn btn-primary btn-sm">Send</button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => confirmMut.mutate('confirm')} disabled={confirmMut.isPending} className="btn btn-forest btn-sm">Confirm visit was done</button>
            <button onClick={() => setDisputeOpen(true)} className="btn btn-outline btn-sm">Report a problem</button>
          </div>
        )
      )}

      {zoom && (
        <div className="modal-bg" onClick={() => setZoom(null)}>
          <img src={zoom} alt="" style={{ maxWidth: '92vw', maxHeight: '86vh', borderRadius: 16 }} />
        </div>
      )}
    </div>
  );
}
