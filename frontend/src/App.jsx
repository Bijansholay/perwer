import { useEffect, useState } from 'react';
import { getHealth, getMeta, getModelCard, getRun, getSite, listRuns, scoreFile } from './api/client.js';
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
  const [apiStatus, setApiStatus] = useState('checking');

  // Authentication State
  const [user, setUser] = useState(null); 
  const [authScreen, setAuthScreen] = useState('login'); // 'login' | 'signup' | 'set-password' | 'forgot' | 'reset'

  useEffect(() => {
    // Check if URL has a token fragment for setting or resetting password (e.g., #token=XXXX)
    if (window.location.hash.includes('token=')) {
      // You can differentiate if needed, or route token fragments to set-password / reset-password
      setAuthScreen('set-password');
    }

    Promise.allSettled([getHealth(), getMeta(), getModelCard(), listRuns()]).then(([healthResult, metaResult, cardResult, runsResult]) => {
      setApiStatus(healthResult.status === 'fulfilled' && healthResult.value.artifact_loaded ? 'connected' : 'unavailable');
      if (metaResult.status === 'fulfilled') setMeta(metaResult.value);
      if (cardResult.status === 'fulfilled') setCard(cardResult.value);
      if (runsResult.status === 'fulfilled') setRuns(runsResult.value.runs || []);
      const failed = [metaResult, cardResult, runsResult].find((result) => result.status === 'rejected');
      if (failed) setError(failed.reason.message);
    });
  }, []);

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

  // Determine what view to render based on `page` state inside the dashboard
  const renderContent = () => {
    switch (page) {
      case 'model':
        return <ModelCard card={card} meta={meta} />;
      case 'admin':
        return <AdminDashboard />;
      case 'watchlist':
        return (
          <Watchlist
            run={run}
            runs={runs}
            busy={busy}
            meta={meta}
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
          />
        );
    }
  };

  // If user is not signed in, render the appropriate Auth screen
  if (!user) {
    switch (authScreen) {
      case 'signup':
        return <Signup onSwitchPage={(screen) => setAuthScreen(screen)} />;
      case 'set-password':
        return <SetPassword onSwitchPage={(screen) => setAuthScreen(screen)} />;
      case 'forgot':
        return <ForgotPassword onSwitchPage={(screen) => setAuthScreen(screen)} />;
      case 'reset':
        return <ResetPassword onSwitchPage={(screen) => setAuthScreen(screen)} />;
      case 'login':
      default:
        return (
          <Login 
            onSwitchPage={(screen) => setAuthScreen(screen)} 
            onLoginSuccess={() => setUser({ email: 'Javed@3reeinnovations.com', role: 'user' })} 
          />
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
        userName={user?.email ? user.email.split('@')[0] : 'Unknown'} 
        userRole={user?.role}
      />

      {error && 
        <div className="max-w-7xl mx-auto w-full px-4 mt-4">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center justify-between" role="alert">
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => setError('')} className="text-xs bg-red-100 hover:bg-red-200 px-2.5 py-1 rounded-lg font-semibold">Dismiss</button>
          </div>
        </div>
      }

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