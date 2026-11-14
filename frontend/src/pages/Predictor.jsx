import { useEffect, useState } from 'react';
import { explainRows, getManualForm, getSite, scoreFile } from '../api/client.js';
import SiteAnalytics from './SiteAnalytics.jsx';

export default function Predictor({ meta, onError, onClearError, onRunCreated }) {
  const [form, setForm] = useState(null);
  const [mode, setMode] = useState('upload');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [run, setRun] = useState(null);
  const [siteId, setSiteId] = useState('');
  const [detail, setDetail] = useState(null);
  const [siteName, setSiteName] = useState('');
  const [topology, setTopology] = useState('');
  const [dayCount, setDayCount] = useState(14);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let active = true;
    getManualForm().then((value) => {
      if (!active) return;
      setForm(value);
      setTopology(value.topologies[0] || '');
    }).catch((error) => onError(error.message));
    return () => { active = false; };
  }, [onError]);

  useEffect(() => {
    if (!form || !topology) return;
    const today = new Date();
    const nextRows = Array.from({ length: dayCount }, (_, index) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (dayCount - index - 1));
      return {
        [form.day_col]: formatDate(day, form.date_format),
        ...Object.fromEntries(form.columns.map((column) => [column, ''])),
      };
    });
    setRows(nextRows);
  }, [form, topology, dayCount]);

  async function scoreUpload() {
    if (!file) return;
    setBusy(true);
    setDetail(null);
    setRun(null);
    setSiteId('');
    onClearError();
    try {
      const result = await scoreFile(file);
      setRun(result);
      setSiteId(result.sites?.[0]?.site || '');
      await onRunCreated?.();
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function openUploadedSite() {
    if (!run?.run_id || !siteId) return;
    setBusy(true);
    setDetail(null);
    onClearError();
    try {
      setDetail(await getSite(run.run_id, siteId));
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function scoreManual(event) {
    event.preventDefault();
    const cleanSiteName = siteName.trim();
    if (!cleanSiteName || !topology || !rows.length) return;
    const hasReadings = rows.some((row) => form.columns.some((column) => row[column] !== '' && row[column] != null));
    if (!hasReadings) {
      onError('Enter at least one site reading before scoring.');
      return;
    }
    setBusy(true);
    setDetail(null);
    onClearError();
    const payload = rows.map((row) => ({
      ...row,
      ...Object.fromEntries(form.columns.map((column) => [
        column,
        row[column] === '' || row[column] == null ? null : Number(row[column]),
      ])),
      [form.site_col]: cleanSiteName,
      [form.topo_col]: topology,
    }));
    try {
      setDetail(await explainRows(payload, cleanSiteName));
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (detail) return <div className="page-stack">
    {detail.warnings?.length > 0 && <div className="warning-list" role="status"><strong>Input warnings</strong><ul>{detail.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
    <SiteAnalytics detail={detail} busy={busy} meta={meta} onBack={() => setDetail(null)} backLabel="Back to predictor" />
  </div>;

  return <div className="page-stack">
    <div className="page-title"><div><p className="eyebrow">One-site assessment</p><h1>Predict for one site</h1><p className="muted">Upload site history or enter daily readings to see this site's score and analytics.</p></div></div>
    <div className="mode-tabs" role="tablist" aria-label="Prediction method">
      <button type="button" role="tab" aria-selected={mode === 'upload'} className={mode === 'upload' ? 'nav-active' : ''} onClick={() => setMode('upload')}>Upload a file</button>
      <button type="button" role="tab" aria-selected={mode === 'manual'} className={mode === 'manual' ? 'nav-active' : ''} onClick={() => setMode('manual')}>Enter readings</button>
    </div>
    {mode === 'upload' ? <section className="panel">
      <div className="panel-heading"><div><p className="eyebrow">Upload mode</p><h2>Choose site history</h2></div></div>
      <p className="muted">Upload a CSV or XLSX file, then choose a site to view its score and analytics.</p>
      <div className="upload-controls"><input type="file" accept=".csv,.xlsx" aria-label="Choose a CSV or XLSX file" onChange={(event) => setFile(event.target.files?.[0] || null)} /><button className="button-primary" disabled={!file || busy} onClick={scoreUpload}>{busy ? 'Scoring…' : 'Score file'}</button></div>
      {run?.warnings?.length > 0 && <div className="warning-list" role="status"><strong>Input warnings</strong><ul>{run.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      {run && <div className="site-picker"><label>Site<select value={siteId} onChange={(event) => setSiteId(event.target.value)}>{run.sites?.map((site) => <option key={site.site} value={site.site}>{site.site} · {site.risk_level} · {Number(site.risk_score_pct).toFixed(1)}%</option>)}</select></label><button className="button-secondary" disabled={!siteId || busy} onClick={openUploadedSite}>Open site analytics</button></div>}
    </section> : <form className="panel manual-form" onSubmit={scoreManual}>
      <div className="panel-heading"><div><p className="eyebrow">Manual mode</p><h2>Enter daily readings</h2></div></div>
      <p className="muted">Enter the recent daily readings for this site. Site analytics appear after scoring.</p>
      {!form ? <p className="loading">Loading entry fields…</p> : <>
        <div className="manual-controls">
          <label>Site name<input required value={siteName} onChange={(event) => setSiteName(event.target.value)} /></label>
          <label>Design topology<select required value={topology} onChange={(event) => setTopology(event.target.value)}>{form.topologies.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label>Number of days<select value={dayCount} onChange={(event) => setDayCount(Number(event.target.value))}>{Array.from({ length: 24 }, (_, index) => index + 7).map((count) => <option key={count} value={count}>{count} days</option>)}</select></label>
        </div>
        <div className="manual-table-wrap"><table className="manual-table"><thead><tr><th>{form.day_col}</th>{form.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>
          {rows.map((row, rowIndex) => <tr key={rowIndex}><th scope="row">{row[form.day_col]}</th>{form.columns.map((column) => <td key={column}><input aria-label={`${column}, ${row[form.day_col]}`} type="number" step="any" value={row[column] ?? ''} onChange={(event) => setRows((previous) => previous.map((item, index) => index === rowIndex ? { ...item, [column]: event.target.value } : item))} /></td>)}</tr>)}
        </tbody></table></div>
        <button className="button-primary" type="submit" disabled={busy || !siteName.trim() || !topology}>{busy ? 'Scoring…' : 'Get site explanation'}</button>
      </>}
    </form>}
    {busy && <p className="loading" role="status">Scoring can take a few seconds…</p>}
  </div>;
}

function formatDate(date, pattern) {
  const parts = {
    '%Y': String(date.getFullYear()),
    '%m': String(date.getMonth() + 1).padStart(2, '0'),
    '%d': String(date.getDate()).padStart(2, '0'),
  };
  return pattern.replace(/%[Ymd]/g, (token) => parts[token] ?? token);
}
