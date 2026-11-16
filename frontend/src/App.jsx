import { useEffect, useState } from 'react';
import { getCurrentUser, getHealth, getMeta, getModelCard, getRun, getSite, listRuns, logoutUser, scoreFile } from './api/client.js';
import ModelCard from './pages/ModelCard.jsx';
import Predictor from './pages/Predictor.jsx';
import SiteAnalytics from './pages/SiteAnalytics.jsx';
import Watchlist from './pages/Watchlist.jsx';
import Navbar from './components/Navbar.jsx';

import AdminDashboard from './pages/admin/AdminDashboard.jsx';

// Import Auth screens
import Login from './pages/auth/Login.jsx';
import Signup from './pages/auth/Signup.jsx';
import SetPassword from './pages/auth/SetPassword.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx'; // <-- Added ResetPassword import

export default function App() {
  const [meta, setMeta] = useState(null);
  const [card, setCard] = useState(null);
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [siteDetail, setSiteDetail] = useState(null);
  const [page, setPage] = useState('predict'); // Default landing page inside app
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [rateLimitRemaining, setRateLimitRemaining] = useState(0);
  const [apiStatus, setApiStatus] = useState('checking');

  const [user, setUser] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authScreen, setAuthScreen] = useState(() => {
    const path = window.location.pathname.toLowerCase().replace(/\/$/, '');
    if (path.endsWith('/set-password')) return 'set-password';
    if (path.endsWith('/reset-password')) return 'reset';
    if (path.endsWith('/forgot')) return 'forgot';
    if (path.endsWith('/signup')) return 'signup';
    return 'login';
  });

  useEffect(() => {
    let active = true;
    const sessionCheckTimeout = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 1500);
    const onUnauthenticated = (event) => {
      setUser(null);
      setExpiresAt(null);
      setAuthScreen('login');
      setError(event.detail?.message || 'Your session ended. Please sign in again.');
    };
    window.addEventListener('perwer:unauthenticated', onUnauthenticated);
    getCurrentUser().then((session) => {
      if (!active) return;
      window.clearTimeout(sessionCheckTimeout);
      setUser(session.user);
      setExpiresAt(session.expires_at);
      setAuthReady(true);
    }).catch((error) => {
      if (!active) return;
      window.clearTimeout(sessionCheckTimeout);
      if (error.status !== 401) setError(error.message);
      setUser(null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      window.clearTimeout(sessionCheckTimeout);
      window.removeEventListener('perwer:unauthenticated', onUnauthenticated);
    };
  }, []);

  useEffect(() => {
    if (rateLimitRemaining <= 0) return undefined;
    const timer = window.setTimeout(() => setRateLimitRemaining((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [rateLimitRemaining]);

  useEffect(() => {
    const onRateLimited = (event) => setRateLimitRemaining(Math.max(1, event.detail?.retryAfter || 60));
    window.addEventListener('perwer:rate-limited', onRateLimited);
    return () => window.removeEventListener('perwer:rate-limited', onRateLimited);
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.allSettled([getHealth(), getMeta(), getModelCard(), listRuns()]).then(([healthResult, metaResult, cardResult, runsResult]) => {
      if (!active) return;
      setApiStatus(healthResult.status === 'fulfilled' && healthResult.value.artifact_loaded ? 'connected' : 'unavailable');
      if (metaResult.status === 'fulfilled') setMeta(metaResult.value);
      if (cardResult.status === 'fulfilled') setCard(cardResult.value);
      if (runsResult.status === 'fulfilled') setRuns(runsResult.value.runs || []);
      const failed = [metaResult, cardResult, runsResult].find((result) => result.status === 'rejected');
      if (failed) setError(failed.reason.message);
    });
    return () => { active = false; };
  }, [user]);

  async function refreshRuns() {
    try { setRuns((await listRuns()).runs || []); } catch (err) { setError(err.message); }
  }

  async function handleUpload(file) {
    setBusy(true);
    setError('');
    try {
      const nextRun = await scoreFile(file);
      setRun(nextRun);
      setSiteDetail(null);
      setPage('watchlist');
      await refreshRuns();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function selectSite(site) {
    if (!run?.run_id) return;
    setBusy(true);
    setError('');
    try {
      setSiteDetail(await getSite(run.run_id, site.site));
      setPage('site');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    try { await logoutUser(); } catch { /* clear local state even if the server session already expired */ }
    setUser(null);
    setExpiresAt(null);
    setAuthScreen('login');
    setPage('predict');
  }

  // Determine what view to render based on `page` state inside the dashboard
  const renderContent = () => {
    switch (page) {
      case 'model':
        return <ModelCard card={card} meta={meta} />;
      case 'admin':
        return ['admin', 'super_admin'].includes(user?.role) ? <AdminDashboard userRole={user.role} onError={setError} /> : <Predictor meta={meta} onError={setError} onClearError={() => setError('')} rateLimited={rateLimitRemaining > 0} />;
      case 'watchlist':
        return (
          <Watchlist
            run={run}
            runs={runs}
            busy={busy}
            meta={meta}
            rateLimited={rateLimitRemaining > 0}
            onUpload={handleUpload}
            onSelect={selectSite}
            onOpenRun={async (runId) => {
              try {
                const loaded = await getRun(runId);
                setRun(loaded);
                setPage('watchlist');
              } catch (err) { setError(err.message); }
            }}
          />
        );
      case 'site':
        // Detailed single site view
        return <SiteAnalytics detail={siteDetail} busy={busy} meta={meta} onBack={() => setPage('watchlist')} />;
      case 'predict':
      default:
        return (
          <Predictor
            meta={meta}
            onError={setError}
            onClearError={() => setError('')}
            onRunCreated={refreshRuns}
            rateLimited={rateLimitRemaining > 0}
          />
        );
    }
  };

  if (!authReady) return <div className="min-h-screen grid place-items-center text-gray-500">Checking your session…</div>;

  // If user is not signed in, render the appropriate Auth screen
  if (!user) {
    const authError = error && <div className="mx-auto mt-4 max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</div>;
    switch (authScreen) {
      case 'signup':
        return <>{authError}<Signup onSwitchPage={(screen) => { setAuthNotice(''); setAuthScreen(screen); }} /></>;
      case 'set-password':
        return <>{authError}<SetPassword onSwitchPage={(screen, notice) => { setAuthNotice(notice || ''); setAuthScreen(screen); }} /></>;
      case 'forgot':
        return <>{authError}<ForgotPassword onSwitchPage={(screen) => { setAuthNotice(''); setAuthScreen(screen); }} /></>;
      case 'reset':
        return <>{authError}<ResetPassword onSwitchPage={(screen, notice) => { setAuthNotice(notice || ''); setAuthScreen(screen); }} /></>;
      case 'login':
      default:
        return (
          <>
          {authError}
          <Login
            notice={authNotice}
            onSwitchPage={(screen) => { setAuthNotice(''); setAuthScreen(screen); }}
            onLoginSuccess={(nextUser, nextExpiresAt) => { setUser(nextUser); setExpiresAt(nextExpiresAt); setError(''); setPage('watchlist'); }}
          />
          </>
        );
    }
  }

  // Otherwise, render the main protected application shell
  return (
    <div className="app-shell min-h-screen flex flex-col">
      <Navbar 
        page={page} 
        setPage={setPage} 
        apiStatus={apiStatus} 
        userName={user?.email || 'Unknown'}
        userRole={user?.role}
        expiresAt={expiresAt}
        onLogout={handleLogout}
      />

      {error && 
        <div className="max-w-7xl mx-auto w-full px-4 mt-4">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center justify-between" role="alert">
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => setError('')} className="text-xs bg-red-100 hover:bg-red-200 px-2.5 py-1 rounded-lg font-semibold">Dismiss</button>
          </div>
        </div>
      }

      {rateLimitRemaining > 0 && <div className="max-w-7xl mx-auto w-full px-4 mt-4"><p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">Too many requests. Actions are paused for {rateLimitRemaining}s.</p></div>}

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderContent()}
      </main>

      <footer className="py-6 border-t border-gray-200 text-center text-xs text-gray-500">
        {
          (meta?.demo ?? card?.demo) && 
          <div className="max-w-7xl mx-auto px-4 mb-2">
            <div className="inline-block bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1 rounded-full font-medium">
              ⚠️ Model trained on invented data. Not for real decisions.
            </div>
          </div>
        }
      </footer>
    </div>
  );
}
