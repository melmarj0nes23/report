import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { Trash2, UserPlus, Users } from 'lucide-react';
import {
  addAllowlistUser,
  deleteAllowlistUser,
  fetchAllowlistUsers,
  type AllowlistUserRow,
} from '../lib/api';
import type { PublicConfig } from '../lib/types';

interface UsersPageProps {
  config: PublicConfig;
  demoOfficerId: string;
}

export function UsersPage({ config, demoOfficerId }: UsersPageProps) {
  const { getToken } = useAuth();
  const [users, setUsers] = useState<AllowlistUserRow[]>([]);
  const [email, setEmail] = useState('');
  const [lguId, setLguId] = useState(config.lgus[0]?.id || 'qc');
  const [departmentId, setDepartmentId] = useState('');
  const [defaultRole, setDefaultRole] = useState('officer');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const depts = useMemo(
    () => config.departments.filter((d) => d.lgu_id === lguId),
    [config.departments, lguId]
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetchAllowlistUsers(token, demoOfficerId || undefined);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load allowlist.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [demoOfficerId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await addAllowlistUser(
        token,
        {
          email: email.trim(),
          lguId,
          departmentId: departmentId || null,
          defaultRole,
        },
        demoOfficerId || undefined
      );
      setUsers(res.users);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add email.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(targetEmail: string) {
    setError('');
    try {
      const token = await getToken();
      if (!token) return;
      const res = await deleteAllowlistUser(token, targetEmail, demoOfficerId || undefined);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove email.');
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h1 className="section-title" style={{ fontSize: '1.25rem', marginBottom: '0.25rem' }}>
          <Users size={20} color="#0A44BD" />
          Allowlisted LGU Emails
        </h1>
        <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: 'var(--ink-3)' }}>
          Only email addresses on this allowlist can activate an LGU account and access the worklist.
        </p>

        <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem', alignItems: 'end' }}>
          <div>
            <label className="field-label">Email Address</label>
            <input
              className="input"
              type="email"
              required
              placeholder="officer@quezoncity.gov.ph"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">LGU</label>
            <select
              className="select"
              value={lguId}
              onChange={(e) => {
                setLguId(e.target.value);
                setDepartmentId('');
              }}
            >
              {config.lgus.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Department</label>
            <select
              className="select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">City-Wide (No Dept)</option>
              {depts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Default Role</label>
            <select
              className="select"
              value={defaultRole}
              onChange={(e) => setDefaultRole(e.target.value)}
            >
              <option value="officer">Officer</option>
              <option value="dept_head">Department Head</option>
              <option value="mayor">Mayor / City Admin</option>
              <option value="superadmin">Superadmin</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <UserPlus size={15} />
            {submitting ? 'Adding…' : 'Add to Allowlist'}
          </button>
        </form>
      </div>

      {error && <div className="alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      <div className="card">
        <h2 className="section-title">Approved Emails ({users.length})</h2>
        {loading ? (
          <div>Loading allowlist…</div>
        ) : users.length === 0 ? (
          <div style={{ color: 'var(--ink-3)' }}>No emails on the allowlist yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {users.map((u) => (
              <div
                key={u.email}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  padding: '0.7rem 0.85rem',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', overflowWrap: 'anywhere' }}>{u.email}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
                    {u.lgu_name || u.lgu_id} • {u.department_name || 'City-Wide'} • Role: <strong>{u.default_role}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ color: '#B91C1C' }}
                  onClick={() => handleRemove(u.email)}
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
