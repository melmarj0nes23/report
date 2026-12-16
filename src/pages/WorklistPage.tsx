import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { ArrowLeft, CheckCircle2, Camera, MapPin, MessageSquarePlus, Search } from 'lucide-react';
import {
  CATEGORIES,
  categoryLabel,
  computeSlaState,
  statusLabel,
  type PublicConfig,
  type TicketEvent,
  type TicketMedia,
  type TicketRecord,
  type TicketStatus,
} from '../lib/types';
import {
  fetchLguTicketDetail,
  fetchLguWorklist,
  resolveLguTicket,
  updateLguTicket,
  uploadMediaFile,
} from '../lib/api';
import { compressImageToWebP, formatBytes, type CompressedImageResult } from '../lib/mediaCompress';
import { MapPinPicker } from '../components/MapPinPicker';
import { StatusTimeline } from '../components/StatusTimeline';
import { ImageLightbox } from '../components/ImageLightbox';

interface WorklistPageProps {
  config: PublicConfig;
  demoOfficerId: string;
  initialBarangayFilter?: string;
}

export function WorklistPage({ config, demoOfficerId, initialBarangayFilter }: WorklistPageProps) {
  const { getToken } = useAuth();
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [barangayId, setBarangayId] = useState(initialBarangayFilter || 'all');
  const [sla, setSla] = useState('all');
  const [search, setSearch] = useState('');

  const [scope, setScope] = useState<{ lguId: string; departmentId: string | null; role: string; name: string } | null>(null);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [officers, setOfficers] = useState<Array<{ id: string; name: string; department_id: string | null; role: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [detail, setDetail] = useState<{ ticket: TicketRecord; media: TicketMedia[]; events: TicketEvent[] } | null>(null);
  const [remark, setRemark] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [proofPhoto, setProofPhoto] = useState<CompressedImageResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const scopedBarangays = useMemo(
    () => config.barangays.filter((b) => !scope || b.lgu_id === scope.lguId),
    [config.barangays, scope]
  );

  async function loadWorklist() {
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) throw new Error('Missing authentication token.');
      const res = await fetchLguWorklist(
        token,
        { status, category, barangayId, sla, q: search },
        demoOfficerId || undefined
      );
      setScope(res.scope);
      setTickets(res.tickets);
      setOfficers(res.officers);
      if (res.tickets.length > 0 && (!selectedId || !res.tickets.some((t) => t.id === selectedId))) {
        setSelectedId(res.tickets[0].id);
      } else if (res.tickets.length === 0) {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load worklist.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorklist();
  }, [status, category, barangayId, sla, demoOfficerId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetchLguTicketDetail(token, selectedId, demoOfficerId || undefined);
        if (!cancelled) setDetail(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load ticket detail.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, demoOfficerId]);

  async function handleQuickUpdate(patch: { status?: TicketStatus; assignedOfficerId?: string | null; remark?: string }) {
    if (!detail) return;
    setSaving(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) return;
      const updated = await updateLguTicket(token, detail.ticket.id, patch, demoOfficerId || undefined);
      setDetail(updated);
      setRemark('');
      await loadWorklist();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSaving(false);
    }
  }

  async function handleProofSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToWebP(file);
      if (proofPhoto) URL.revokeObjectURL(proofPhoto.previewUrl);
      setProofPhoto(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process proof photo.');
    }
  }

  async function handleResolveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !proofPhoto || !resolutionNote.trim()) {
      setError('Please upload a proof-of-repair photo and enter a resolution note.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) return;
      const uploaded = await uploadMediaFile({
        blob: proofPhoto.blob,
        mediaType: 'image',
        mimeType: proofPhoto.mimeType,
        purpose: 'proof',
      });
      const updated = await resolveLguTicket(
        token,
        detail.ticket.id,
        {
          resolutionNote: resolutionNote.trim(),
          proofMedia: {
            r2Key: uploaded.r2Key,
            publicUrl: uploaded.publicUrl,
            mimeType: proofPhoto.mimeType,
            sizeBytes: uploaded.sizeBytes,
          },
        },
        demoOfficerId || undefined
      );
      setDetail(updated);
      setResolutionNote('');
      setProofPhoto(null);
      await loadWorklist();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve ticket.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="container">
      {/* Scope Banner & Filters */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>LGU Action Worklist</h1>
            {scope && (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Signed in as <strong>{scope.name}</strong> • Scope:{' '}
                <strong>{config.lgus.find((l) => l.id === scope.lguId)?.name || scope.lguId.toUpperCase()}</strong>
                {scope.departmentId ? ` / ${config.departments.find((d) => d.id === scope.departmentId)?.code || scope.departmentId}` : ' (City-Wide)'}
              </div>
            )}
          </div>
          <form
            className="worklist-search-form"
            onSubmit={(e) => {
              e.preventDefault();
              loadWorklist();
            }}
          >
            <input
              className="input worklist-search-input"
              placeholder="Search ticket ID or keyword…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary btn-sm">
              <Search size={14} />
            </button>
          </form>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.55rem' }}>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>

          <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select className="select" value={barangayId} onChange={(e) => setBarangayId(e.target.value)}>
            <option value="all">All Barangays</option>
            {scopedBarangays.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select className="select" value={sla} onChange={(e) => setSla(e.target.value)}>
            <option value="all">All SLA States</option>
            <option value="overdue">Overdue SLA</option>
            <option value="due_soon">Due &le; 24h</option>
            <option value="on_track">On Track</option>
          </select>
        </div>
      </div>

      {error && <div className="alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      <div className="worklist-layout">
        {/* Left: Ticket List */}
        <div
          className={mobileShowDetail ? 'worklist-hidden-mobile' : ''}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}
        >
          {loading ? (
            <div className="card">Loading tickets…</div>
          ) : tickets.length === 0 ? (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              No tickets match the current filters.
            </div>
          ) : (
            tickets.map((t) => {
              const slaState = computeSlaState(t);
              return (
                <div
                  key={t.id}
                  className={`ticket-row ${selectedId === t.id ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedId(t.id);
                    setMobileShowDetail(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--brand)' }}>
                      {t.ticket_code}
                    </span>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                      {slaState.code !== 'closed' && (
                        <span className={`status-pill sla-${slaState.code}`}>{slaState.label}</span>
                      )}
                      <span className={`status-pill status-${t.status}`}>{statusLabel(t.status)}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                    {categoryLabel(t.category)} • Brgy. {t.barangay_name}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {t.description}
                  </div>
                  <div style={{ marginTop: '0.4rem', fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{t.department_code || t.department_name}</span>
                    <span>{t.assigned_officer_name ? `Assigned: ${t.assigned_officer_name}` : 'Unassigned'}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Ticket Detail & Workflow Actions */}
        <div className={!mobileShowDetail ? 'worklist-hidden-mobile' : ''}>
          <button
            type="button"
            className="btn btn-secondary btn-sm worklist-mobile-back"
            onClick={() => setMobileShowDetail(false)}
          >
            <ArrowLeft size={15} />
            Back to Worklist
          </button>
          {detail ? (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    {detail.ticket.lgu_name} • Brgy. {detail.ticket.barangay_name}
                  </div>
                  <h2 style={{ margin: '0.1rem 0', fontSize: '1.25rem', fontWeight: 800 }}>
                    {detail.ticket.ticket_code}
                  </h2>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--brand-accent)' }}>
                    {categoryLabel(detail.ticket.category)}
                  </div>
                </div>
                <span className={`status-pill status-${detail.ticket.status}`}>
                  {statusLabel(detail.ticket.status)}
                </span>
              </div>

              <p style={{ margin: '0 0 0.6rem', fontSize: '0.9rem', lineHeight: 1.5 }}>{detail.ticket.description}</p>
              {detail.ticket.address_hint && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.75rem' }}>
                  <MapPin size={14} /> {detail.ticket.address_hint}
                </div>
              )}

              {/* Inline Media Viewer */}
              {detail.media.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  {detail.media.map((m) => (
                    <div key={m.id} style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                      {m.media_type === 'video' ? (
                        <video src={m.public_url} controls style={{ width: '100%', maxHeight: '180px', display: 'block' }} />
                      ) : (
                        <img
                          src={m.public_url}
                          alt={m.role}
                          onClick={() =>
                            setLightbox({
                              src: m.public_url,
                              caption: m.role === 'resolution_proof' ? 'Resolution Proof' : 'Citizen Evidence',
                            })
                          }
                          style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                        />
                      )}
                      <div style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem', fontWeight: 700, background: m.role === 'resolution_proof' ? '#dcfce7' : '#f8fafc', color: m.role === 'resolution_proof' ? '#15803d' : 'var(--text-muted)' }}>
                        {m.role === 'resolution_proof' ? 'Resolution Proof' : 'Citizen Evidence'}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginBottom: '0.9rem' }}>
                <MapPinPicker lat={detail.ticket.lat} lng={detail.ticket.lng} zoom={15} height={160} interactive={false} />
              </div>

              {/* Assignment & Status Controls */}
              <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
                <div>
                  <label className="field-label">Assign Officer / Team</label>
                  <select
                    className="select"
                    disabled={saving}
                    value={detail.ticket.assigned_officer_id || ''}
                    onChange={(e) => handleQuickUpdate({ assignedOfficerId: e.target.value || null })}
                  >
                    <option value="">— Unassigned —</option>
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Workflow Status</label>
                  <select
                    className="select"
                    disabled={saving || detail.ticket.status === 'resolved'}
                    value={detail.ticket.status}
                    onChange={(e) => handleQuickUpdate({ status: e.target.value as TicketStatus })}
                  >
                    <option value="submitted">Submitted</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved" disabled>
                      Resolved (use Proof Form below)
                    </option>
                  </select>
                </div>
              </div>

              {/* Log Remark */}
              <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.9rem' }}>
                <input
                  className="input"
                  placeholder="Add an internal or citizen-visible remark…"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={saving || !remark.trim()}
                  onClick={() => handleQuickUpdate({ remark })}
                >
                  <MessageSquarePlus size={15} />
                  Log
                </button>
              </div>

              {/* Resolve with Proof-of-Repair Photo */}
              {detail.ticket.status !== 'resolved' && (
                <form
                  onSubmit={handleResolveSubmit}
                  style={{
                    border: '1.5px dashed #16a34a',
                    background: '#f0fdf4',
                    borderRadius: '10px',
                    padding: '0.85rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#15803d', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CheckCircle2 size={16} />
                    Close Ticket with Proof-of-Repair Photo
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <label className="btn btn-secondary btn-sm">
                      <Camera size={14} />
                      {proofPhoto ? 'Change Proof Photo' : 'Upload Proof Photo'}
                      <input type="file" accept="image/*" capture="environment" hidden onChange={handleProofSelect} />
                    </label>
                    {proofPhoto && (
                      <span style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 600 }}>
                        Compressed WebP: {formatBytes(proofPhoto.compressedBytes)}
                      </span>
                    )}
                  </div>
                  {proofPhoto && (
                    <img
                      src={proofPhoto.previewUrl}
                      alt="Proof preview"
                      style={{ width: '100%', maxHeight: '140px', objectFit: 'cover', borderRadius: '8px', marginBottom: '0.5rem' }}
                    />
                  )}
                  <input
                    className="input"
                    style={{ marginBottom: '0.55rem' }}
                    placeholder="Resolution summary (e.g., Replaced LED driver & verified)…"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                  />
                  <button type="submit" className="btn btn-success btn-sm" disabled={saving || !proofPhoto || !resolutionNote.trim()}>
                    <CheckCircle2 size={15} />
                    {saving ? 'Closing Ticket…' : 'Mark Resolved & Publish Proof'}
                  </button>
                </form>
              )}

              <StatusTimeline status={detail.ticket.status} events={detail.events} />
            </div>
          ) : (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              Select a ticket from the worklist to inspect evidence and take action.
            </div>
          )}
        </div>
      </div>
      <ImageLightbox
        src={lightbox?.src || null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
