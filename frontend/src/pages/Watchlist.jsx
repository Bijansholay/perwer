import RiskBadge from '../components/RiskBadge.jsx';
import UploadBox from '../components/UploadBox.jsx';

function Stat({ label, value, tone = '' }) {
  return <div className={`stat-card ${tone}`}><span>{label}</span><strong>{value ?? '—'}</strong></div>;
}

export default function Watchlist({ meta, run, runs = [], busy, onUpload, onSelect, onOpenRun }) {
  const summary = run?.summary;
  return <div className="page-stack">
    <div className="page-title"><div><p className="eyebrow">Operations overview</p><h1>Site watchlist</h1><p className="muted">Prioritise daily checks using each site's next-day outage risk.</p></div>
      <span className="horizon-pill">{meta?.horizon_days ?? 1}-day horizon</span></div>
    <UploadBox onUpload={onUpload} busy={busy} />
    {summary && <><div className="stats-grid">
      <Stat label="Sites scored" value={summary.sites} /><Stat label="High risk" value={summary.high} tone="stat-high" />
      <Stat label="Elevated" value={summary.elevated} tone="stat-elevated" /><Stat label="Unusual behaviour" value={summary.unusual} />
    </div>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Latest run · {summary.as_of_max}</p><h2>Ranked sites</h2></div><span className="muted">{run.sites?.length || 0} sites · {run.latency_ms} ms</span></div>
      {run.warnings?.length > 0 && <div className="warning-list"><strong>Input warnings</strong><ul>{run.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      <div className="table-scroll"><table><thead><tr><th>Site</th><th>Risk</th><th>Chance</th><th>History percentile</th><th>Behaviour</th><th>Main area</th><th>Top driver</th></tr></thead>
        <tbody>{run.sites.map((site) => <tr key={site.site} className="clickable-row" onClick={() => onSelect(site)}>
          <td><button className="table-link" onClick={(event) => { event.stopPropagation(); onSelect(site); }}>{site.site}</button><small>{site.as_of}</small></td>
          <td><RiskBadge level={site.risk_level} /></td><td><strong>{site.risk_score_pct}%</strong></td><td>{site.percentile}%</td><td>{site.unusual}</td><td>{site.main_area}</td><td>{site.top_drivers?.[0] || '—'}</td>
        </tr>)}</tbody></table></div>
    </section></>}
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Saved history</p><h2>Previous runs</h2></div></div>
      {runs.length ? <div className="run-list">{runs.map((item) => <button key={item.run_id} className="run-item" onClick={() => onOpenRun(item.run_id)}>
        <span><strong>{item.filename || 'JSON input'}</strong><small>{item.created_at} · {item.sites} sites</small></span><span>{item.high} high · {item.elevated} elevated</span>
      </button>)}</div> : <p className="muted">No saved runs yet. Upload a file to create the first watchlist.</p>}
    </section>
  </div>;
}
