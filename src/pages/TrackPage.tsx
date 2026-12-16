import { useEffect, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { trackTicket } from '../lib/api';
import {
  categoryLabel,
  statusLabel,
  type TicketEvent,
  type TicketMedia,
  type TicketRecord,
} from '../lib/types';
import { StatusTimeline } from '../components/StatusTimeline';
import { MapPinPicker } from '../components/MapPinPicker';
import { ImageLightbox } from '../components/ImageLightbox';

export function TrackPage({ initialCode }: { initialCode?: string }) {
  const [query, setQuery] = useState(initialCode || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);
  const [data, setData] = useState<{
    ticket: TicketRecord;
    media: TicketMedia[];
    events: TicketEvent[];
  } | null>(null);

  async function loadTicket(code: string) {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    try {
      const res = await trackTicket(trimmed);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Ticket not found.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialCode) {
      loadTicket(initialCode);
    }
  }, [initialCode]);

  const evidenceMedia = data?.media.filter((m) => m.role === 'citizen_evidence') ?? [];
  const proofMedia = data?.media.filter((m) => m.role === 'resolution_proof') ?? [];

  return (
    <div className="container-narrow">
      <div className="card">
        <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.25rem', fontWeight: 800 }}>
          Track Ticket Status
        </h1>
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          Enter a Ticket ID to see real-time LGU progress and proof-of-repair photos.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadTicket(query);
          }}
          style={{ display: 'flex', gap: '0.5rem' }}
        >
          <input
            className="input"
            placeholder="e.g. QC-2026-0104 or BAG-2026-0204"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={16} />
            Track
          </button>
        </form>
      </div>

      {error && <div className="alert-error" style={{ marginTop: '1rem' }}>{error}</div>}

      {data && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                {data.ticket.lgu_name} • Brgy. {data.ticket.barangay_name}
              </div>
              <h2 style={{ margin: '0.15rem 0', fontSize: '1.3rem', fontWeight: 800 }}>
                {data.ticket.ticket_code}
              </h2>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--brand-accent)' }}>
                {categoryLabel(data.ticket.category)} • {data.ticket.department_name}
              </div>
            </div>
            <span className={`status-pill status-${data.ticket.status}`}>
              {statusLabel(data.ticket.status)}
            </span>
          </div>

          <p style={{ margin: '0 0 0.85rem', fontSize: '0.92rem', lineHeight: 1.5 }}>
            {data.ticket.description}
          </p>

          {data.ticket.address_hint && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.85rem' }}>
              <MapPin size={14} />
              {data.ticket.address_hint}
            </div>
          )}

          <StatusTimeline status={data.ticket.status} events={data.events} />

          {(evidenceMedia.length > 0 || proofMedia.length > 0) && (
            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border)', paddingTop: '0.9rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.6rem' }}>
                {proofMedia.length > 0 ? 'Before & After Proof of Repair' : 'Submitted Evidence'}
              </div>
              <div className="grid-2">
                {evidenceMedia.map((m) => (
                  <div key={m.id} style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                    {m.media_type === 'video' ? (
                      m.purged_at ? (
                        <div style={{ padding: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          Video archived after post-closure retention window.
                        </div>
                      ) : (
                        <video src={m.public_url} controls style={{ width: '100%', maxHeight: '220px', display: 'block' }} />
                      )
                    ) : (
                      <img
                        src={m.public_url}
                        alt="Citizen evidence"
                        onClick={() => setLightbox({ src: m.public_url, caption: 'Citizen Evidence' })}
                        style={{ width: '100%', height: '190px', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                      />
                    )}
                    <div style={{ padding: '0.35rem 0.5rem', fontSize: '0.74rem', fontWeight: 600, background: '#f8fafc' }}>
                      Citizen Evidence
                    </div>
                  </div>
                ))}
                {proofMedia.map((m) => (
                  <div key={m.id} style={{ border: '1.5px solid #16a34a', borderRadius: '8px', overflow: 'hidden' }}>
                    <img
                      src={m.public_url}
                      alt="Resolution proof"
                      onClick={() => setLightbox({ src: m.public_url, caption: 'LGU Proof of Repair' })}
                      style={{ width: '100%', height: '190px', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                    />
                    <div style={{ padding: '0.35rem 0.5rem', fontSize: '0.74rem', fontWeight: 700, background: '#dcfce7', color: '#15803d' }}>
                      LGU Proof of Repair
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: '1rem' }}>
            <MapPinPicker lat={data.ticket.lat} lng={data.ticket.lng} zoom={15} height={180} interactive={false} />
          </div>
        </div>
      )}

      <ImageLightbox
        src={lightbox?.src || null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
