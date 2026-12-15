import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/react';
import { ShieldCheck, Save } from 'lucide-react';
import { fetchAdminRoles, updateAdminRole, type OfficerRoleRow } from '../lib/api';
import type { PublicConfig } from '../lib/types';

interface RolesPageProps {
  config: PublicConfig;
  demoOfficerId: string;
}

export function RolesPage({ config, demoOfficerId }: RolesPageProps) {
  const { getToken } = useAuth();
  const [officers, setOfficers] = useState<OfficerRoleRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { lguId: string; departmentId: string; role: string }>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetchAdminRoles(token, demoOfficerId || undefined);
      setOfficers(res.officers);
      const nextDrafts: Record<string, { lguId: string; departmentId: string; role: string }> = {};
      for (const o of res.officers) {
        nextDrafts[o.id] = {
          lguId: o.lgu_id,
          departmentId: o.department_id || '',
          role: o.role,
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user roles.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [demoOfficerId]);

  async function handleSave(officerId: string) {
    const draft = drafts[officerId];
    if (!draft) return;
    setSavingId(officerId);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      if (!token) return;
      const res = await updateAdminRole(
        token,
        officerId,
        {
          lguId: draft.lguId,
          departmentId: draft.departmentId || null,
          role: draft.role,
        },
        demoOfficerId || undefined
      );
      setOfficers(res.officers);
      setNotice('Role updated and synced.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h1 className="section-title" style={{ fontSize: '1.25rem', marginBottom: '0.25rem' }}>
          <ShieldCheck size={20} color="#0A44BD" />
          Manage LGU User Roles
        </h1>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-3)' }}>
          Assign LGU, department scope, and role permissions for registered accounts.
        </p>
      </div>

      {error && <div className="alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}
      {notice && (
        <div style={{ background: '#DCFCE7', color: '#15803D', padding: '0.65rem 0.9rem', borderRadius: '6px', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
          {notice}
        </div>
      )}

      {loading ? (
        <div className="card">Loading registered users…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {officers.map((o) => {
            const draft = drafts[o.id] || { lguId: o.lgu_id, departmentId: o.department_id || '', role: o.role };
            const depts = config.departments.filter((d) => d.lgu_id === draft.lguId);
            return (
              <div key={o.id} className="card" style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{o.name}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>{o.email}</div>
                  </div>
                  <span className="status-pill" style={{ background: o.clerk_user_id ? '#DCFCE7' : '#F1F5F9', color: o.clerk_user_id ? '#15803D' : '#475569' }}>
                    {o.clerk_user_id ? 'Clerk Linked' : 'Pending Sign-In'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem', alignItems: 'end' }}>
                  <div>
                    <label className="field-label">LGU</label>
                    <select
                      className="select"
                      value={draft.lguId}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [o.id]: { ...draft, lguId: e.target.value, departmentId: '' },
                        }))
                      }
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
                      value={draft.departmentId}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [o.id]: { ...draft, departmentId: e.target.value },
                        }))
                      }
                    >
                      <option value="">City-Wide (No Dept)</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="field-label">Role</label>
                    <select
                      className="select"
                      value={draft.role}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [o.id]: { ...draft, role: e.target.value },
                        }))
                      }
                    >
                      <option value="officer">Officer</option>
                      <option value="dept_head">Department Head</option>
                      <option value="mayor">Mayor / City Admin</option>
                      <option value="superadmin">Superadmin</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={savingId === o.id}
                    onClick={() => handleSave(o.id)}
                  >
                    <Save size={15} />
                    {savingId === o.id ? 'Saving…' : 'Save Role'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
