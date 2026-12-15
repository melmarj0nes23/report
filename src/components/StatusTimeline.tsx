import { CheckCircle2, Clock, Wrench, Send } from 'lucide-react';
import type { TicketEvent, TicketStatus } from '../lib/types';

const STEPS: Array<{ id: TicketStatus; label: string; icon: typeof Send }> = [
  { id: 'submitted', label: 'Submitted', icon: Send },
  { id: 'assigned', label: 'Assigned', icon: Clock },
  { id: 'in_progress', label: 'In Progress', icon: Wrench },
  { id: 'resolved', label: 'Resolved', icon: CheckCircle2 },
];

export function StatusTimeline({ status, events }: { status: TicketStatus; events: TicketEvent[] }) {
  const activeIdx = STEPS.findIndex((s) => s.id === status);

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '0.5rem',
          marginBottom: '1rem',
        }}
      >
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const done = idx <= activeIdx;
          return (
            <div
              key={step.id}
              style={{
                padding: '0.55rem 0.4rem',
                borderRadius: '8px',
                textAlign: 'center',
                background: done ? (step.id === 'resolved' ? '#dcfce7' : '#eff6ff') : '#f8fafc',
                border: `1.5px solid ${done ? (step.id === 'resolved' ? '#16a34a' : '#2563eb') : '#e2e8f0'}`,
                color: done ? (step.id === 'resolved' ? '#15803d' : '#1e40af') : '#94a3b8',
              }}
            >
              <Icon size={16} style={{ margin: '0 auto 0.2rem', display: 'block' }} />
              <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>{step.label}</div>
            </div>
          );
        })}
      </div>

      {events.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            Activity Log
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  fontSize: '0.84rem',
                  paddingLeft: '0.65rem',
                  borderLeft: '2px solid #cbd5e1',
                }}
              >
                <div style={{ fontWeight: 600 }}>{ev.note}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {ev.actor_name} • {new Date(ev.created_at.replace(' ', 'T') + 'Z').toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
