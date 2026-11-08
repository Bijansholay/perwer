import { useMemo, useState } from 'react';
import RiskBadge from '../components/RiskBadge.jsx';
import UploadBox from '../components/UploadBox.jsx';

function Stat({ label, value, level, meta }) {
  const color = (meta?.levels || []).find((item) => item.level === level)?.color;
  return <div className="stat-card" style={color ? { '--stat-color': color } : undefined}><span>{label}</span><strong>{value ?? '—'}</strong></div>;
}

export default function Watchlist({ meta, run, runs = [], busy, onUpload, onSelect, onOpenRun }) {
  const [riskFilter, setRiskFilter] = useState('All');
  const [unusualFilter, setUnusualFilter] = useState('All');
  const [query, setQuery] = useState('');
  const summary = run?.summary;
  const visibleSites = useMemo(() => (run?.sites || []).filter((site) =>
    (riskFilter === 'All' || site.risk_level === riskFilter) &&
    (unusualFilter === 'All' || site.unusual === unusualFilter) &&
    site.site.toLowerCase().includes(query.trim().toLowerCase())), [run, riskFilter, unusualFilter, query]);
  return <div className="page-stack">
    <div className="page-title"><div><p className="eyebrow">Operations overview</p><h1>Site watchlist</h1><p className="muted">Prioritise daily checks using each site's next-day outage risk.</p></div>
      <span className="horizon-pill">{meta?.horizon_days ?? 1}-day horizon</span></div>
    <UploadBox onUpload={onUpload} busy={busy} />
    {summary && <><div className="stats-grid">
      <Stat label="High" value={summary.high} level="High" meta={meta} /><Stat label="Elevated" value={summary.elevated} level="Elevated" meta={meta} />
      <Stat label="Unusual" value={summary.unusual} /><Stat label="Total sites" value={summary.sites} />
    </div>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Latest run · {summary.as_of_min === summary.as_of_max ? summary.as_of_max : `${summary.as_of_min} – ${summary.as_of_max}`}</p><h2>Ranked sites</h2></div><span className="muted">{visibleSites.length} of {run.sites?.length || 0} sites · {run.latency_ms} ms</span></div>
      {run.warnings?.length > 0 && <div className="warning-list"><strong>Input warnings</strong><ul>{run.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      <div className="filters"><label>Search sites<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a site" /></label><label>Risk level<select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}><option>All</option>{(meta?.levels || []).map(({ level }) => <option key={level}>{level}</option>)}</select></label><label>Unusual behaviour<select value={unusualFilter} onChange={(event) => setUnusualFilter(event.target.value)}><option>All</option><option>Very unusual</option><option>Unusual</option><option>Typical</option></select></label></div>
      <div className="table-scroll"><table><thead><tr><th>Site</th><th>As of</th><th>Risk level</th><th>Risk score</th><th>Percentile</th><th>Unusual behaviour</th><th>Main area</th><th>Top drivers</th></tr></thead>
        <tbody>{visibleSites.map((site) => <tr key={site.site} className="clickable-row" onClick={() => onSelect(site)}>
          <td><button className="table-link" onClick={(event) => { event.stopPropagation(); onSelect(site); }}>{site.site}</button></td><td>{site.as_of}</td>
          <td><RiskBadge level={site.risk_level} meta={meta} /></td><td><strong>{Number(site.risk_score_pct).toFixed(1)}%</strong></td><td>{site.percentile}%</td><td>{site.unusual}</td><td>{site.main_area}</td><td>{site.top_drivers?.join(', ') || '—'}</td>
        </tr>)}</tbody></table>{!visibleSites.length && <p className="muted empty-state">No sites match these filters.</p>}</div>
    </section></>}
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Saved history</p><h2>Previous runs</h2></div></div>
      {runs.length ? <div className="run-list">{runs.map((item) => <button key={item.run_id} className="run-item" onClick={() => onOpenRun(item.run_id)}>
        <span><strong>{item.filename || 'JSON input'}</strong><small>{item.created_at} · {item.sites} sites</small></span><span>{item.high} high · {item.elevated} elevated</span>
      </button>)}</div> : <p className="muted">No saved runs yet. Upload a file to create the first watchlist.</p>}
    </section>
  </div>;
}
