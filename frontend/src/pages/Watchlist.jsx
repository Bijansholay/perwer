import React, { useMemo, useState } from 'react';
import RiskBadge from '../components/RiskBadge.jsx';
import UploadBox from '../components/UploadBox.jsx';
import { Search, AlertTriangle, Activity, ArrowUpRight, Download, Trash2, Check } from 'lucide-react';

function Stat({ label, value, level, meta }) {
  const color = (meta?.levels || []).find((item) => item.level === level)?.color;
  return (
    <div 
      className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between space-y-2 relative overflow-hidden min-w-0"
      style={color ? { borderLeft: `4px solid ${color}` } : undefined}
    >
      <span className="text-xs uppercase tracking-wider text-gray-400 font-semibold truncate">{label}</span>
      <strong className="text-2xl font-heading font-black text-[#111111] truncate">{value ?? '—'}</strong>
    </div>
  );
}

export default function Watchlist({ meta, run, runs = [], busy, onUpload, onSelect, onOpenRun, onDeleteRun, rateLimited = false }) {
  const [riskFilter, setRiskFilter] = useState('All');
  const [unusualFilter, setUnusualFilter] = useState('All');
  const [query, setQuery] = useState('');
  
  const summary = run?.summary;

  function exportRun(item) {
    const columns = ['Site', 'Date', 'Risk', 'Score (%)', 'Percentile', 'Activity', 'Main issue', 'Top factors'];
    const rows = (item?.sites || []).map((site) => [site.site, site.as_of, site.risk_level, site.risk_score_pct, site.percentile, site.unusual, site.main_area, (site.top_drivers || []).join('; ')]);
    const csv = [columns, ...rows].map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(item.filename || 'perwer-readings').replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-')}-results.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Filter visible sites based on search query, risk level, and unusual behavior
  const visibleSites = useMemo(() => (run?.sites || []).filter((site) =>
    (riskFilter === 'All' || site.risk_level === riskFilter) &&
    (unusualFilter === 'All' || site.unusual === unusualFilter) &&
    site.site.toLowerCase().includes(query.trim().toLowerCase())
  ), [run, riskFilter, unusualFilter, query]);

  return (
    <div className="space-y-8 animate-in duration-300 max-w-7xl mx-auto pb-12 w-full max-w-full overflow-x-hidden box-border">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0">
        <div className="space-y-1 min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-heading font-black text-[#111111] tracking-tight truncate">
            Watchlist
          </h1>
          <p className="text-sm text-gray-500 font-body">
            Your sites ranked by outage risk, so you know where to go first.
          </p>
        </div>
        <span className="self-start sm:self-center inline-flex items-center space-x-1.5 bg-[#E5CF00]/20 text-[#111111] px-3.5 py-1.5 rounded-full text-xs font-bold flex-shrink-0">
          <Activity className="w-3.5 h-3.5 text-[#5E7C0A]" />
          <span>{meta?.horizon_days ?? 1}-day outlook</span>
        </span>
      </div>

      {/* Upload Box Container with strict viewport containment */}
      <div className="w-full bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm overflow-hidden min-w-0 box-border">
        <UploadBox onUpload={onUpload} busy={busy} rateLimited={rateLimited} />
      </div>

      {/* Summary Statistics & Main Watchlist Table */}
      {summary && (
        <>
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full min-w-0">
            <Stat label="High risk" value={summary.high} level="High" meta={meta} />
            <Stat label="Elevated risk" value={summary.elevated} level="Elevated" meta={meta} />
            <Stat label="Unusual activity" value={summary.unusual} />
            <Stat label="Total sites" value={summary.sites} />
          </div>

          {/* Ranked Sites Panel */}
          <section className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 overflow-hidden min-w-0 box-border">
            
            {/* Panel Heading */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-4 min-w-0">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold truncate">
                  Data as of {summary.as_of_min === summary.as_of_max ? summary.as_of_max : `${summary.as_of_min} – ${summary.as_of_max}`}
                </p>
                <h2 className="text-xl font-heading font-bold text-[#111111]">Sites by risk</h2>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E7C0A] bg-[#5E7C0A]/10 px-3 py-1.5 rounded-xl"><Check className="w-3.5 h-3.5" />Saved</span>
                <button type="button" onClick={() => exportRun(run)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white px-3 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50"><Download className="w-3.5 h-3.5" />Export CSV</button>
                <button type="button" onClick={() => onDeleteRun?.(run.run_id)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-white px-3 py-1.5 rounded-xl border border-red-200 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" />Delete</button>
                <span className="text-xs font-semibold text-gray-500 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-200/60">{visibleSites.length} of {run.sites?.length || 0} sites</span>
              </div>
            </div>

            {/* Input Warnings Banner */}
            {run.warnings?.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start space-x-3 text-amber-900 min-w-0">
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0 flex-1">
                  <strong>Please check your data</strong>
                  <ul className="list-disc list-inside text-xs space-y-1 text-amber-800 break-words">
                    {run.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </div>
              </div>
            )}

            {/* Filter Controls Bar */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 min-w-0">
              
              {/* Search input */}
              <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                <span>Search</span>
                <div className="relative min-w-0">
                  <Search className="absolute inset-y-0 left-3 my-auto w-4 h-4 text-gray-400" />
                  <input 
                    value={query} 
                    onChange={(event) => setQuery(event.target.value)} 
                    placeholder="Site name…" 
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                  />
                </div>
              </label>

              {/* Risk Level Filter */}
              <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                <span>Risk</span>
                <select 
                  value={riskFilter} 
                  onChange={(event) => setRiskFilter(event.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                >
                  <option>All</option>
                  {(meta?.levels || []).map(({ level }) => <option key={level}>{level}</option>)}
                </select>
              </label>

              {/* Unusual Behavior Filter */}
              <label className="flex flex-col space-y-1 text-xs font-semibold text-gray-700 uppercase tracking-wider min-w-0">
                <span>Activity</span>
                <select 
                  value={unusualFilter} 
                  onChange={(event) => setUnusualFilter(event.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A]"
                >
                  <option>All</option>
                  <option>Very unusual</option>
                  <option>Unusual</option>
                  <option>Typical</option>
                </select>
              </label>

            </div>

            {/* Sites Table Wrapper */}
            <div className="w-full overflow-x-auto rounded-2xl border border-gray-100 min-w-0">
              <table className="w-full text-left border-collapse text-xs sm:text-sm whitespace-nowrap">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                    <th className="p-3.5">Site</th>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Risk</th>
                    <th className="p-3.5">Score</th>
                    <th className="p-3.5">Percentile</th>
                    <th className="p-3.5">Activity</th>
                    <th className="p-3.5">Main issue</th>
                    <th className="p-3.5">Top factors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-body">
                  {visibleSites.map((site) => (
                    <tr 
                      key={site.site} 
                      className="hover:bg-gray-50/50 transition-colors cursor-pointer" 
                      onClick={() => onSelect(site)}
                    >
                      <td className="p-3.5 font-semibold text-[#111111]">
                        <button 
                          className="text-[#5E7C0A] hover:underline flex items-center space-x-1 font-bold" 
                          onClick={(event) => { event.stopPropagation(); onSelect(site); }}
                        >
                          <span>{site.site}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      <td className="p-3.5 text-gray-600">{site.as_of}</td>
                      <td className="p-3.5"><RiskBadge level={site.risk_level} meta={meta} /></td>
                      <td className="p-3.5 font-mono font-bold text-[#111111]">{Number(site.risk_score_pct).toFixed(1)}%</td>
                      <td className="p-3.5 text-gray-600">{site.percentile}%</td>
                      <td className="p-3.5 text-gray-600">{site.unusual}</td>
                      <td className="p-3.5 text-gray-600">{site.main_area}</td>
                      <td className="p-3.5 text-gray-500 truncate max-w-xs">{site.top_drivers?.join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visibleSites.length && (
                <div className="py-12 text-center text-gray-400 space-y-1">
                  <p className="text-sm font-medium">No matching sites.</p>
                  <p className="text-xs">Try a different search or filter.</p>
                </div>
              )}
            </div>

          </section>
        </>
      )}

      {/* Saved Run History Panel */}
      <section className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-4 min-w-0 box-border">
        <div className="border-b border-gray-100 pb-3 min-w-0">
          <h2 className="text-xl font-heading font-bold text-[#111111]">Past uploads</h2>
        </div>

        {runs.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 min-w-0">
            {runs.map((item) => (
              <div
                key={item.run_id} 
                className="flex items-center gap-2 p-3 bg-gray-50 border border-gray-200/60 rounded-2xl min-w-0"
              >
                <button type="button" className="space-y-1 truncate pr-2 min-w-0 flex-1 text-left group" onClick={() => onOpenRun(item.run_id)}>
                  <p className="text-sm font-bold text-[#111111] truncate group-hover:text-[#5E7C0A] transition-colors">
                    {item.filename || 'Manual entry'}
                  </p>
                  <p className="text-xs text-gray-400 truncate">{item.created_at} · {item.sites} sites</p>
                </button>
                <div className="text-right flex-shrink-0">
                  <span className="inline-block bg-white border border-gray-200 px-2.5 py-1 rounded-xl text-xs font-semibold text-gray-700 shadow-sm">
                    {item.high} high · {item.elevated} elevated
                  </span>
                </div>
                <button type="button" aria-label={`Export ${item.filename || 'run'} as CSV`} onClick={async () => exportRun(await onOpenRun(item.run_id))} className="p-2 text-gray-600 hover:bg-white rounded-lg" title="Export CSV"><Download className="w-4 h-4" /></button>
                <button type="button" aria-label={`Delete ${item.filename || 'run'}`} onClick={() => onDeleteRun?.(item.run_id)} className="p-2 text-red-700 hover:bg-red-50 rounded-lg" title="Delete"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-gray-400 text-xs italic">
            No uploads yet. Upload a file above to get started.
          </div>
        )}
      </section>

    </div>
  );
}
