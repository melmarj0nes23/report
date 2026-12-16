import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Copy,
  Crosshair,
  Film,
  MapPin,
  Send,
  Trash2,
} from 'lucide-react';
import {
  CATEGORIES,
  type PublicConfig,
  type TicketCategory,
} from '../lib/types';
import {
  compressImageToWebP,
  formatBytes,
  validateVideoClip,
  type CompressedImageResult,
  type ValidatedVideoResult,
} from '../lib/mediaCompress';
import { findNearestBarangay, getCurrentPosition } from '../lib/geo';
import { submitTicket, uploadMediaFile } from '../lib/api';
import { MapPinPicker } from '../components/MapPinPicker';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { ImageLightbox } from '../components/ImageLightbox';

interface ReportPageProps {
  config: PublicConfig;
  onTrackCode: (code: string) => void;
}

export function ReportPage({ config, onTrackCode }: ReportPageProps) {
  const defaultLgu = config.lgus[0];
  const [lguId, setLguId] = useState(defaultLgu?.id || 'qc');
  const lguBarangays = useMemo(
    () => config.barangays.filter((b) => b.lgu_id === lguId),
    [config.barangays, lguId]
  );

  const [barangayId, setBarangayId] = useState(lguBarangays[0]?.id || '');
  const [lat, setLat] = useState(defaultLgu?.center_lat || 14.676);
  const [lng, setLng] = useState(defaultLgu?.center_lng || 121.0437);
  const [addressHint, setAddressHint] = useState('');
  const [category, setCategory] = useState<TicketCategory>('garbage');
  const [description, setDescription] = useState('');
  const [reporterContact, setReporterContact] = useState('');

  const [photos, setPhotos] = useState<CompressedImageResult[]>([]);
  const [video, setVideo] = useState<ValidatedVideoResult | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');

  const [gpsLoading, setGpsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdTicket, setCreatedTicket] = useState<{ ticketCode: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  function handleLguChange(nextLguId: string) {
    setLguId(nextLguId);
    const lgu = config.lgus.find((l) => l.id === nextLguId);
    const firstBrgy = config.barangays.find((b) => b.lgu_id === nextLguId);
    if (firstBrgy) setBarangayId(firstBrgy.id);
    if (lgu) {
      setLat(lgu.center_lat);
      setLng(lgu.center_lng);
    }
  }

  function handleBarangayChange(nextBrgyId: string) {
    setBarangayId(nextBrgyId);
    const brgy = config.barangays.find((b) => b.id === nextBrgyId);
    if (brgy) {
      setLat(brgy.lat);
      setLng(brgy.lng);
    }
  }

  async function handleUseGps() {
    setError('');
    setGpsLoading(true);
    try {
      const pos = await getCurrentPosition();
      setLat(Number(pos.lat.toFixed(6)));
      setLng(Number(pos.lng.toFixed(6)));
      const nearest = findNearestBarangay(pos.lat, pos.lng, config.barangays);
      if (nearest) {
        setLguId(nearest.lgu_id);
        setBarangayId(nearest.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to get GPS location.');
    } finally {
      setGpsLoading(false);
    }
  }

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError('');
    const files = Array.from(e.target.files || []).slice(0, 3 - photos.length);
    e.target.value = '';
    try {
      const compressed = await Promise.all(files.map((f) => compressImageToWebP(f)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    }
  }

  async function handleVideoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const validated = await validateVideoClip(file, 15, 25 * 1024 * 1024);
      if (video) URL.revokeObjectURL(video.previewUrl);
      setVideo(validated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid video clip.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (description.trim().length < 10) {
      setError('Please describe the issue (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedMedia: Array<{
        mediaType: 'image' | 'video';
        r2Key: string;
        publicUrl: string;
        mimeType: string;
        sizeBytes: number;
        durationSeconds?: number;
      }> = [];

      for (const p of photos) {
        const up = await uploadMediaFile({
          blob: p.blob,
          mediaType: 'image',
          mimeType: p.mimeType,
          turnstileToken,
          purpose: 'citizen',
        });
        uploadedMedia.push({
          mediaType: 'image',
          r2Key: up.r2Key,
          publicUrl: up.publicUrl,
          mimeType: p.mimeType,
          sizeBytes: up.sizeBytes,
        });
      }

      if (video) {
        const up = await uploadMediaFile({
          blob: video.file,
          mediaType: 'video',
          mimeType: video.mimeType,
          durationSeconds: video.durationSeconds,
          turnstileToken,
          purpose: 'citizen',
        });
        uploadedMedia.push({
          mediaType: 'video',
          r2Key: up.r2Key,
          publicUrl: up.publicUrl,
          mimeType: video.mimeType,
          sizeBytes: up.sizeBytes,
          durationSeconds: video.durationSeconds,
        });
      }

      const res = await submitTicket({
        lguId,
        barangayId,
        category,
        description: description.trim(),
        lat,
        lng,
        addressHint: addressHint.trim() || undefined,
        reporterContact: reporterContact.trim() || undefined,
        turnstileToken,
        media: uploadedMedia,
      });

      setCreatedTicket({ ticketCode: res.ticketCode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  if (createdTicket) {
    const shareUrl = `${window.location.origin}/track/${createdTicket.ticketCode}`;
    return (
      <div className="container-narrow">
        <div className="card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <CheckCircle2 size={48} color="#16a34a" style={{ margin: '0 auto 0.75rem' }} />
          <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.4rem' }}>Report Submitted!</h1>
          <p style={{ margin: '0 0 1.25rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Your report has been routed to the LGU action team. Save your Ticket ID to track progress and view proof-of-repair photos.
          </p>

          <div
            style={{
              background: '#eff6ff',
              border: '1.5px solid #bfdbfe',
              borderRadius: '10px',
              padding: '0.9rem',
              marginBottom: '1.25rem',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase' }}>
              Ticket ID
            </div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800, letterSpacing: '0.03em', color: '#0f2a54' }}>
              {createdTicket.ticketCode}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onTrackCode(createdTicket.ticketCode)}
            >
              Track Ticket Status
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Copy size={15} />
              {copied ? 'Link Copied' : 'Copy Tracking Link'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setCreatedTicket(null);
                setDescription('');
                setAddressHint('');
                setPhotos([]);
                setVideo(null);
              }}
            >
              Submit Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-narrow">
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          borderLeft: '4px solid var(--brand)',
          background: 'linear-gradient(135deg, #FFFFFF 0%, #EEF3FC 100%)',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.3rem', fontSize: '1.35rem', fontWeight: 800, color: 'var(--ink)' }}>
            Report a Civic Issue in Your Barangay
          </h1>
          <p style={{ margin: 0, color: 'var(--ink-3)', fontSize: '0.88rem', lineHeight: 1.5 }}>
            Snap a photo, pin the exact GPS location, and track your city’s response from assignment to proof-of-repair—no app download required.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '0.5rem',
            marginTop: '0.85rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid rgba(10, 68, 189, 0.14)',
            fontSize: '0.78rem',
            color: 'var(--ink-2)',
            fontWeight: 600,
          }}
        >
          <div><span style={{ color: 'var(--brand)', fontWeight: 800 }}>1.</span> Snap &amp; Pin GPS</div>
          <div><span style={{ color: 'var(--brand)', fontWeight: 800 }}>2.</span> LGU Action Team</div>
          <div><span style={{ color: 'var(--brand)', fontWeight: 800 }}>3.</span> Proof of Repair</div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {/* 1. Evidence Media */}
        <div className="card">
          <h2 className="section-title">
            <Camera size={18} color="#1d4ed8" />
            1. Photo &amp; Short Video Evidence
          </h2>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <label className="btn btn-secondary" style={{ flex: '1 1 180px' }}>
              <Camera size={16} />
              Snap / Upload Photo ({photos.length}/3)
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                hidden
                disabled={photos.length >= 3}
                onChange={handlePhotoSelect}
              />
            </label>
            <label className="btn btn-secondary" style={{ flex: '1 1 180px' }}>
              <Film size={16} />
              {video ? 'Replace Video' : 'Add Video (≤15s / ≤25MB)'}
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                capture="environment"
                hidden
                onChange={handleVideoSelect}
              />
            </label>
          </div>

          {photos.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '0.6rem' }}>
              {photos.map((p, idx) => (
                <div key={p.previewUrl} style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <img
                    src={p.previewUrl}
                    alt={`Evidence ${idx + 1}`}
                    onClick={() => setLightbox({ src: p.previewUrl, caption: `Evidence Photo ${idx + 1}` })}
                    style={{ width: '100%', height: '105px', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
                  />
                  <div style={{ padding: '0.25rem 0.4rem', fontSize: '0.7rem', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span title="Client-side WebP compression">
                      {formatBytes(p.originalBytes)} → <strong>{formatBytes(p.compressedBytes)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#b91c1c', padding: 0 }}
                      aria-label="Remove photo"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {video && (
            <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '0.5rem', background: '#f8fafc' }}>
              <video src={video.previewUrl} controls style={{ width: '100%', maxHeight: '190px', borderRadius: '6px' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.35rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                <span>
                  {video.durationSeconds}s • {formatBytes(video.sizeBytes)} (auto-purged after closure)
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    URL.revokeObjectURL(video.previewUrl);
                    setVideo(null);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Location */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              <MapPin size={18} color="#1d4ed8" />
              2. Location &amp; Barangay
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleUseGps}
              disabled={gpsLoading}
            >
              <Crosshair size={14} />
              {gpsLoading ? 'Locating…' : 'Use My GPS'}
            </button>
          </div>

          <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
            <div>
              <label className="field-label">City / LGU</label>
              <select className="select" value={lguId} onChange={(e) => handleLguChange(e.target.value)}>
                {config.lgus.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Barangay</label>
              <select className="select" value={barangayId} onChange={(e) => handleBarangayChange(e.target.value)}>
                {lguBarangays.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.district ? `(${b.district})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <MapPinPicker
            lat={lat}
            lng={lng}
            zoom={15}
            height={210}
            interactive
            onChange={(nextLat, nextLng) => {
              setLat(nextLat);
              setLng(nextLng);
            }}
          />
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            Tap the map or drag the pin to adjust • GPS: {lat.toFixed(5)}, {lng.toFixed(5)}
          </div>

          <div style={{ marginTop: '0.7rem' }}>
            <label className="field-label">Nearest Landmark / Street (optional)</label>
            <input
              className="input"
              placeholder="e.g., Corner Judge Jimenez St., near Kamuning Market"
              value={addressHint}
              onChange={(e) => setAddressHint(e.target.value)}
            />
          </div>
        </div>

        {/* 3. Issue Details */}
        <div className="card">
          <h2 className="section-title">3. Issue Category &amp; Description</h2>
          <div className="category-grid" style={{ marginBottom: '0.85rem' }}>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`category-chip ${category === cat.id ? 'selected' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                <span>{cat.label}</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 400, color: 'var(--text-muted)' }}>{cat.hint}</span>
              </button>
            ))}
          </div>

          <div style={{ marginBottom: '0.75rem' }}>
            <label className="field-label">Short Description</label>
            <textarea
              className="textarea"
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              placeholder="Describe what needs attention (e.g., pothole size, streetlight pole number, or days uncollected)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: '0.85rem' }}>
            <label className="field-label">Mobile / Email for Status Updates (optional, kept private)</label>
            <input
              className="input"
              placeholder="0917-xxx-xxxx or email@example.com"
              value={reporterContact}
              onChange={(e) => setReporterContact(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: '0.85rem' }}>
            <TurnstileWidget onToken={setTurnstileToken} />
          </div>

          {error && (
            <div className="alert-error" style={{ marginBottom: '0.85rem' }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.8rem' }} disabled={submitting}>
            <Send size={16} />
            {submitting ? 'Submitting Report…' : 'Submit Civic Report'}
          </button>
        </div>
      </form>

      <ImageLightbox
        src={lightbox?.src || null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
