import { useEffect, useState } from 'react';
import { getHealth, getMeta, getModelCard, getRun, getSite, listRuns, scoreFile } from './api/client.js';
import ModelCard from './pages/ModelCard.jsx';
import SingleSite from './pages/SingleSite.jsx';
import Watchlist from './pages/Watchlist.jsx';

export default function App() {
  const [meta, setMeta] = useState(null);
  const [card, setCard] = useState(null);
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [siteDetail, setSiteDetail] = useState(null);
  const [page, setPage] = useState('watchlist');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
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

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#watchlist" onClick={() => setPage('watchlist')}>
          <span className="brand-mark">M</span>
          <span><strong>Mast Power</strong><small>Early-warning watchlist</small></span>
        </a>
        <nav aria-label="Main navigation">
          <button className={page !== 'model' ? 'nav-active' : ''} onClick={() => setPage('watchlist')}>Watchlist</button>
          <button className={page === 'model' ? 'nav-active' : ''} onClick={() => setPage('model')}>Model card</button>
        </nav>
        <span className={`status-pill status-${apiStatus}`}><i /> API {apiStatus}</span>
      </header>

      {(meta?.demo ?? card?.demo) && <div className="demo-banner">Model trained on invented data. Not for real decisions.</div>}
      {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => setError('')}>Dismiss</button></div>}

      <main>
        {page === 'model' ? <ModelCard card={card} meta={meta} /> : page === 'site' ? (
          <SingleSite detail={siteDetail} busy={busy} meta={meta} onBack={() => setPage('watchlist')} />
        ) : (
          <Watchlist
            meta={meta}
            run={run}
            runs={runs}
            busy={busy}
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
        )}
      </main>
      <footer>Daily operational data · next-day outage risk · API v1</footer>
    </div>
  );
}
