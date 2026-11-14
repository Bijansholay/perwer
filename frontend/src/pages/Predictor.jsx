import { useEffect, useState } from 'react';
import { explainRows, getManualForm, getSite, scoreFile } from '../api/client.js';
import SiteAnalytics from './SiteAnalytics.jsx';
import { Upload, FileSpreadsheet, Edit3, ArrowRight, Loader2, AlertTriangle, Activity, Database } from 'lucide-react';

export default function Predictor({ meta, onError, onClearError, onRunCreated, rateLimited = false }) {
  const [form, setForm] = useState(null);
  const [mode, setMode] = useState('upload'); // 'upload' | 'manual'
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

  if (detail) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto w-full overflow-x-hidden box-border">
        {detail.warnings?.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start space-x-3 text-amber-900" role="status">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong>Input Warnings Detected</strong>
              <ul className="list-disc list-inside text-xs space-y-1 text-amber-800">
                {detail.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </div>
          </div>
        )}
        <SiteAnalytics detail={detail} busy={busy} meta={meta} onBack={() => setDetail(null)} backLabel="Back to predictor" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto pb-12 w-full max-w-full overflow-x-hidden box-border">
      
      {/* Page Header */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center space-x-2">
            <span className="text-xs uppercase tracking-wider font-semibold bg-[#5E7C0A]/10 text-[#5E7C0A] px-2.5 py-1 rounded-full">
              One-Site Assessment
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black text-[#111111] tracking-tight truncate">
            Predict for One Site
          </h1>
          <p className="text-sm text-gray-500 font-body">
            Upload site history or enter daily readings to see this site's score and deep analytics.
          </p>
        </div>
      </div>

      {/* Mode Selection Tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-200 overflow-x-auto pb-2 min-w-0" role="tablist" aria-label="Prediction method">
        <button 
          type="button" 
          role="tab" 
          aria-selected={mode === 'upload'} 
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-semibold transition-all flex-shrink-0 ${
            mode === 'upload' ? 'bg-[#111111] text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
          }`}
          onClick={() => setMode('upload')}
        >
          <FileSpreadsheet className={`w-4 h-4 ${mode === 'upload' ? 'text-[#E5CF00]' : 'text-gray-400'}`} />
          <span>Upload a File</span>
        </button>

        <button 
          type="button" 
          role="tab" 
          aria-selected={mode === 'manual'} 
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-semibold transition-all flex-shrink-0 ${
            mode === 'manual' ? 'bg-[#111111] text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
          }`}
          onClick={() => setMode('manual')}
        >
          <Edit3 className={`w-4 h-4 ${mode === 'manual' ? 'text-[#E5CF00]' : 'text-gray-400'}`} />
          <span>Enter Readings</span>
        </button>
      </div>

      {/* Mode Content */}
      {mode === 'upload' ? (
        <section className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 min-w-0 overflow-hidden">
          <div className="border-b border-gray-100 pb-4">
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Upload Mode</p>
            <h2 className="text-xl font-heading font-bold text-[#111111]">Choose Site History File</h2>
            <p className="text-xs text-gray-500 pt-1">Upload a CSV or XLSX file, then choose a site to view its score and analytics.</p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 bg-gray-50 p-6 rounded-2xl border border-gray-100 min-w-0">
            <input 
              type="file" 
              accept=".csv,.xlsx" 
              aria-label="Choose a CSV or XLSX file" 
              onChange={(event) => setFile(event.target.files?.[0] || null)} 
              className="text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#111111] file:text-white hover:file:bg-[#5E7C0A] file:transition-colors cursor-pointer min-w-0"
            />
            <button 
              className="px-6 py-3 bg-[#5E7C0A] hover:bg-[#5E7C0A]/90 text-white font-semibold rounded-2xl text-xs transition-all shadow-sm flex items-center justify-center space-x-2 disabled:opacity-50 flex-shrink-0"
              disabled={!file || busy} 
              onClick={scoreUpload}
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
                  <span>Scoring file...</span>
                </>
              ) : (
                <>
                  <span>Score File</span>
                  <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
                </>
              )}
            </button>
          </div>

          {run?.warnings?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start space-x-3 text-amber-900 min-w-0" role="status">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0 flex-1">
                <strong>Input Warnings Detected</strong>
                <ul className="list-disc list-inside text-xs space-y-1 text-amber-800 break-words">
                  {run.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              </div>
            </div>
          )}

          {run && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4 bg-gray-50 p-6 rounded-2xl border border-gray-100 min-w-0">
              <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider flex-1 min-w-0">
                <span>Select Monitored Site</span>
                <select 
                  value={siteId} 
                  onChange={(event) => setSiteId(event.target.value)}
                  className="w-full px-3.5 py-3 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                >
                  {run.sites?.map((site) => (
                    <option key={site.site} value={site.site}>
                      {site.site} · {site.risk_level} · {Number(site.risk_score_pct).toFixed(1)}%
                    </option>
                  ))}
                </select>
              </label>
              <button 
                className="px-6 py-3 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl text-xs transition-all shadow-sm flex items-center justify-center space-x-2 flex-shrink-0 disabled:opacity-50"
                disabled={!siteId || busy} 
                onClick={openUploadedSite}
              >
                <span>Open Site Analytics</span>
                <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
              </button>
            </div>
          )}
        </section>
      ) : (
        <form className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 min-w-0 overflow-hidden" onSubmit={scoreManual}>
          <div className="border-b border-gray-100 pb-4">
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Manual Mode</p>
            <h2 className="text-xl font-heading font-bold text-[#111111]">Enter Daily Readings</h2>
            <p className="text-xs text-gray-500 pt-1">Enter recent daily telemetry readings for this site. Deep analytics appear immediately after scoring.</p>
          </div>

          {!form ? (
            <div className="py-12 text-center text-gray-400 text-xs italic">Loading entry fields...</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 min-w-0">
                <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                  <span>Site Name</span>
                  <input 
                    required 
                    value={siteName} 
                    onChange={(event) => setSiteName(event.target.value)} 
                    placeholder="e.g. SITE_KANO_01"
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                  />
                </label>

                <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                  <span>Design Topology</span>
                  <select 
                    required 
                    value={topology} 
                    onChange={(event) => setTopology(event.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                  >
                    {form.topologies.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>

                <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                  <span>Number of Days</span>
                  <select 
                    value={dayCount} 
                    onChange={(event) => setDayCount(Number(event.target.value))}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                  >
                    {Array.from({ length: 24 }, (_, index) => index + 7).map((count) => (
                      <option key={count} value={count}>{count} days</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Data Table Wrapper */}
              <div className="w-full overflow-x-auto rounded-2xl border border-gray-100 min-w-0">
                <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                      <th className="p-3.5">{form.day_col}</th>
                      {form.columns.map((column) => <th key={column} className="p-3.5">{column}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-body">
                    {rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="hover:bg-gray-50/50 transition-colors">
                        <th scope="row" className="p-3.5 font-semibold text-[#111111] bg-gray-50/30">{row[form.day_col]}</th>
                        {form.columns.map((column) => (
                          <td key={column} className="p-2">
                            <input 
                              aria-label={`${column}, ${row[form.day_col]}`} 
                              type="number" 
                              step="any" 
                              value={row[column] ?? ''} 
                              onChange={(event) => setRows((previous) => previous.map((item, index) => index === rowIndex ? { ...item, [column]: event.target.value } : item))} 
                              className="w-28 px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-mono text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button 
                className="w-full sm:w-auto px-8 py-3.5 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl text-xs transition-all shadow-lg flex items-center justify-center space-x-2 disabled:opacity-50"
                type="submit" 
                disabled={busy || !siteName.trim() || !topology}
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
                    <span>Scoring readings...</span>
                  </>
                ) : (
                  <>
                    <span>Get Site Explanation & Score</span>
                    <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
                  </>
                )}
              </button>
            </>
          )}
        </form>
      )}

      {busy && !detail && (
        <div className="flex items-center justify-center space-x-2 text-xs text-gray-500 py-4" role="status">
          <Loader2 className="w-4 h-4 animate-spin text-[#5E7C0A]" />
          <span>Scoring can take a few seconds...</span>
        </div>
      )}

    </div>
  );
}

function formatDate(date, pattern) {
  const parts = {
    '%Y': String(date.getFullYear()),
    '%m': String(date.getMonth() + 1).padStart(2, '0'),
    '%d': String(date.getDate()).padStart(2, '0'),
  };
  return pattern.replace(/%[Ymd]/g, (token) => parts[token] ?? token);
}