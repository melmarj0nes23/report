import { useEffect, useState } from 'react';
import { Show, SignInButton, UserButton, useAuth } from '@clerk/react';
import { BarChart3, ClipboardList, FilePlus2, Search, ShieldCheck, Users } from 'lucide-react';
import { fetchLguMe, fetchPublicConfig } from './lib/api';
import type { PublicConfig } from './lib/types';
import { ReportPage } from './pages/ReportPage';
import { TrackPage } from './pages/TrackPage';
import { WorklistPage } from './pages/WorklistPage';
import { OverviewPage } from './pages/OverviewPage';
import { RolesPage } from './pages/RolesPage';
import { UsersPage } from './pages/UsersPage';
import { Footer } from './components/Footer';

type RouteState =
  | { page: 'report' }
  | { page: 'track'; code?: string }
  | { page: 'worklist'; barangayId?: string }
  | { page: 'overview' }
  | { page: 'roles' }
  | { page: 'users' };

function parseRoute(pathname: string): RouteState {
  if (pathname.startsWith('/track/')) {
    return { page: 'track', code: decodeURIComponent(pathname.slice('/track/'.length)) };
  }
  if (pathname === '/track') return { page: 'track' };
  if (pathname === '/worklist') return { page: 'worklist' };
  if (pathname === '/overview') return { page: 'overview' };
  if (pathname === '/roles') return { page: 'roles' };
  if (pathname === '/users') return { page: 'users' };
  return { page: 'report' };
}

export function App() {
  const { isSignedIn, getToken } = useAuth();
  const [route, setRoute] = useState<RouteState>(() => parseRoute(window.location.pathname));
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState('');
  const [demoOfficerId, setDemoOfficerId] = useState('off-qc-mayor');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    fetchPublicConfig()
      .then(setConfig)
      .catch((err) => setConfigError(err instanceof Error ? err.message : 'Failed to load configuration.'));
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const me = await fetchLguMe(token, demoOfficerId || undefined);
        if (!cancelled) setIsAdmin(me.isAdmin);
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, demoOfficerId]);

  function navigate(path: string, nextRoute: RouteState) {
    window.history.pushState({}, '', path);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <button
            type="button"
            className="site-brand"
            onClick={() => navigate('/', { page: 'report' })}
            aria-label="CivicTech Service Home"
          >
            <img
              src="/branding/civictech-service-light.svg"
              alt="CivicTech Service"
              className="site-brand-logo"
            />
          </button>

          <nav className={`site-nav ${!isSignedIn ? 'site-nav--guest' : ''}`} aria-label="Main navigation">
            <button
              type="button"
              className={`site-nav-link ${route.page === 'report' ? 'active' : ''}`}
              onClick={() => navigate('/', { page: 'report' })}
            >
              <FilePlus2 size={15} /> Report Issue
            </button>
            <button
              type="button"
              className={`site-nav-link ${route.page === 'track' ? 'active' : ''}`}
              onClick={() => navigate('/track', { page: 'track' })}
            >
              <Search size={15} /> Track Ticket
            </button>

            <Show when="signed-in">
              <button
                type="button"
                className={`site-nav-link ${route.page === 'worklist' ? 'active' : ''}`}
                onClick={() => navigate('/worklist', { page: 'worklist' })}
              >
                <ClipboardList size={15} /> LGU Worklist
              </button>
              <button
                type="button"
                className={`site-nav-link ${route.page === 'overview' ? 'active' : ''}`}
                onClick={() => navigate('/overview', { page: 'overview' })}
              >
                <BarChart3 size={15} /> Overview
              </button>
            </Show>
          </nav>

          <div className="site-header-auth">
            <Show when="signed-in">
              <UserButton>
                {isAdmin && (
                  <UserButton.MenuItems>
                    <UserButton.Action
                      label="Manage Roles"
                      labelIcon={<ShieldCheck size={14} />}
                      onClick={() => navigate('/roles', { page: 'roles' })}
                    />
                    <UserButton.Action
                      label="Allowlist Users"
                      labelIcon={<Users size={14} />}
                      onClick={() => navigate('/users', { page: 'users' })}
                    />
                  </UserButton.MenuItems>
                )}
              </UserButton>
            </Show>
            <Show when="signed-out">
              <SignInButton mode="modal">
                <button type="button" className="site-auth-btn">
                  LGU Sign In
                </button>
              </SignInButton>
            </Show>
          </div>
        </div>
      </header>

      {/* LGU / Department Scope Switcher */}
      {(route.page === 'worklist' || route.page === 'overview') && config?.pitchMode && config.demoOfficers.length > 0 && (
        <Show when="signed-in">
          <div style={{ background: '#EEF3FC', borderBottom: '1px solid #C7D7F7', padding: '0.45rem 1rem' }}>
            <div style={{ maxWidth: '1380px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
              <span style={{ fontWeight: 700, color: '#0A44BD' }}>
                Active LGU / Department Scope:
              </span>
              <select
                className="select scope-select"
                value={demoOfficerId}
                onChange={(e) => setDemoOfficerId(e.target.value)}
              >
                {config.demoOfficers.map((o) => (
                  <option key={o.id} value={o.id}>
                    [{o.lgu_id.toUpperCase()}] {o.name} ({o.role})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Show>
      )}

      <main className="app-main">
        {configError && (
          <div className="container-narrow">
            <div className="alert-error">{configError}</div>
          </div>
        )}

        {!config && !configError && (
          <div className="container-narrow">
            <div className="card">Loading report.civictech.ph…</div>
          </div>
        )}

        {config && route.page === 'report' && (
          <ReportPage
            config={config}
            onTrackCode={(code) => navigate(`/track/${code}`, { page: 'track', code })}
          />
        )}

        {config && route.page === 'track' && <TrackPage initialCode={route.code} />}

        {config && (route.page === 'worklist' || route.page === 'overview' || route.page === 'roles' || route.page === 'users') && (
          <>
            <Show when="signed-out">
              <div className="container-narrow">
                <div className="card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
                  <h2 style={{ margin: '0 0 0.4rem' }}>LGU Action Officer Sign-In Required</h2>
                  <p style={{ margin: '0 0 1rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Sign in with your LGU account to access the scoped ticket worklist, assign teams, and publish proof-of-repair photos.
                  </p>
                  <SignInButton mode="modal">
                    <button type="button" className="btn btn-primary">
                      Sign In to LGU Dashboard
                    </button>
                  </SignInButton>
                </div>
              </div>
            </Show>
            <Show when="signed-in">
              {route.page === 'worklist' && (
                <WorklistPage
                  config={config}
                  demoOfficerId={demoOfficerId}
                  initialBarangayFilter={route.barangayId}
                />
              )}
              {route.page === 'overview' && (
                <OverviewPage
                  config={config}
                  demoOfficerId={demoOfficerId}
                  onSelectBarangay={(barangayId) =>
                    navigate('/worklist', { page: 'worklist', barangayId })
                  }
                />
              )}
              {(route.page === 'roles' || route.page === 'users') && !isAdmin && (
                <div className="container-narrow">
                  <div className="alert-error">Admin access required to manage roles or user allowlist.</div>
                </div>
              )}
              {route.page === 'roles' && isAdmin && (
                <RolesPage config={config} demoOfficerId={demoOfficerId} />
              )}
              {route.page === 'users' && isAdmin && (
                <UsersPage config={config} demoOfficerId={demoOfficerId} />
              )}
            </Show>
          </>
        )}
      </main>

      <Footer
        onNavigateReport={() => navigate('/', { page: 'report' })}
        onNavigateTrack={() => navigate('/track', { page: 'track' })}
      />
    </div>
  );
}
