import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/react';
import { BarChart3, HardDrive } from 'lucide-react';
import { fetchLguOverview } from '../lib/api';
import { categoryLabel, type PublicConfig } from '../lib/types';
import { formatBytes } from '../lib/mediaCompress';

interface OverviewPageProps {
  config: PublicConfig;
  demoOfficerId: string;
  onSelectBarangay: (barangayId: string) => void;
}

export function OverviewPage({ config, demoOfficerId, onSelectBarangay }: OverviewPageProps) {
  const { getToken } = useAuth();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchLguOverview>> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError('');
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetchLguOverview(token, demoOfficerId || undefined);
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load overview metrics.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [demoOfficerId]);

  if (error) return <div className="container"><div className="alert-error">{error}</div></div>;
  if (!data) return <div className="container"><div className="card">Loading overview metrics…</div></div>;

  const lguName = config.lgus.find((l) => l.id === data.scope.lguId)?.name || data.scope.lguId.toUpperCase();
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.count));

  return (
    <div className="container">
      <div style={{ marginBottom: '0.9rem' }}>
        <h1 style={{ margin: '0 0 0.2rem', fontSize: '1.3rem', fontWeight: 800 }}>
          {lguName} — Executive Overview
        </h1>
        <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Real-time civic issue volume, SLA compliance, and barangay hotspots.
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Reports</div>
          <div className="kpi-value">{data.summary.total}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Open / Active</div>
          <div className="kpi-value" style={{ color: '#1d4ed8' }}>{data.summary.open_count ?? 0}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Resolved</div>
          <div className="kpi-value" style={{ color: '#15803d' }}>{data.summary.resolved_count ?? 0}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Overdue SLA</div>
          <div className="kpi-value" style={{ color: (data.summary.overdue_count ?? 0) > 0 ? '#b91c1c' : '#15803d' }}>
            {data.summary.overdue_count ?? 0}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 className="section-title">
            <BarChart3 size={18} color="#1d4ed8" />
            Issues by Category
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {data.byCategory.map((row) => (
              <div key={row.category}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                  <span>{categoryLabel(row.category)}</span>
                  <span>
                    {row.count} ({row.open_count} open)
                  </span>
                </div>
                <div style={{ height: '8px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.round((row.count / maxCat) * 100)}%`,
                      height: '100%',
                      background: '#2563eb',
                      borderRadius: '999px',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="section-title">Barangay Hotspots</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {data.byBarangay.map((b) => (
              <button
                key={b.barangay_id}
                type="button"
                className="ticket-row"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', textAlign: 'left' }}
                onClick={() => onSelectBarangay(b.barangay_id)}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{b.barangay_name}</div>
                  {b.district && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{b.district}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{b.count}</div>
                  <div style={{ fontSize: '0.72rem', color: b.open_count > 0 ? '#1d4ed8' : '#15803d', fontWeight: 600 }}>
                    {b.open_count} open
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <HardDrive size={20} color="#1d4ed8" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>R2 Storage &amp; Video Retention Guardrails</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Zero egress fees • Client-side WebP photos • Videos auto-purged 14 days post-closure
            </div>
          </div>
        </div>
        <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
          Active Media: {formatBytes(data.storage.active_storage_bytes)} • Active Videos: {data.storage.active_videos} • Purged: {data.storage.purged_videos}
        </div>
      </div>
    </div>
  );
}
