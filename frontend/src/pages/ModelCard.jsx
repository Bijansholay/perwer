export default function ModelCard({ card, meta }) {
  if (!card) return <p className="loading">Loading model card…</p>;
  const metrics = card.metrics || {};
  const leaderboard = Array.isArray(card.leaderboard) ? card.leaderboard : [];
  const levels = Object.entries(card.level_hits || {});
  const readinessSource = card.readiness || card.input_readiness || [];
  const readiness = Array.isArray(readinessSource) ? readinessSource : Object.entries(readinessSource).map(([column, status]) => ({ column, status }));
  const warnings = Array.isArray(card.warnings) ? card.warnings : [];
  return <div className="page-stack">
    <div className="page-title"><div><p className="eyebrow">Model transparency</p><h1>Model card</h1><p className="muted">Training, validation and readiness information from the serving artifact.</p></div></div>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Selected model</p><h2>{card.selected_model || 'Unavailable'}</h2></div><span className="horizon-pill">Trained {card.trained_at || 'date unavailable'}</span></div>
      <p>{card.selection_reason || 'No model selection reason was provided.'}</p><p>{card.outage_definition || 'Outage definition unavailable.'}</p><p className="muted">Data window: {formatWindow(card)} · {card.sites ?? card.n_sites ?? '—'} sites · {card.site_days ?? card.n_site_days ?? '—'} site-days</p>
      {card.data_file && <small className="muted">Training file: {card.data_file}</small>}
    </section>
    {warnings.length > 0 && <div className="warning-list"><strong>Model warnings</strong><ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
    <div className="stats-grid"><div className="stat-card"><span>PR-AUC</span><strong>{format(metrics.pr_auc_model)}</strong></div><div className="stat-card"><span>ROC-AUC</span><strong>{format(metrics.roc_auc_model)}</strong></div>
      <div className="stat-card"><span>Base outage rate</span><strong>{formatPercent(card.base_rate_all)}</strong></div><div className="stat-card"><span>Validated</span><strong>{card.validated ? 'Yes' : 'No'}</strong></div></div>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Comparison</p><h2>Model leaderboard</h2></div></div>{leaderboard.length ? <div className="table-scroll"><table><thead><tr>{Object.keys(leaderboard[0]).map((column) => <th key={column}>{column.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{leaderboard.map((row, index) => <tr key={index}>{Object.keys(leaderboard[0]).map((column) => <td key={column}>{formatCell(row[column])}</td>)}</tr>)}</tbody></table></div> : <p className="muted">Leaderboard data is not provided by this model card.</p>}</section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Validation</p><h2>Level hits</h2></div></div>{levels.length ? <div className="table-scroll"><table><thead><tr><th>Risk level</th><th>Days</th><th>Followed by an outage</th></tr></thead><tbody>{levels.map(([level, item]) => <tr key={level}><td>{level}</td><td>{item.days ?? '—'}</td><td>{item.outage_rate == null ? '—' : `${(item.outage_rate * 100).toFixed(1)}%`}</td></tr>)}</tbody></table></div> : <p className="muted">Risk level validation data is not provided by this model card.</p>}</section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Global explanation</p><h2>Feature importance</h2></div></div>
      <div className="bar-list">{(card.importance || []).slice(0, 15).map((item) => <div className="bar-row" key={item.signal}><div className="bar-label"><span>{item.signal}</span><strong>{format(item.effect)}</strong></div><div className="bar-track"><i style={{ width: `${Math.max(2, Math.min(100, Number(item.effect) * 100))}%` }} /></div></div>)}</div>
    </section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Input readiness</p><h2>Required columns</h2></div></div>{readiness.length ? <div className="table-scroll"><table><thead><tr><th>Input column</th><th>Status</th></tr></thead><tbody>{readiness.map((item, index) => <tr key={item.column || item.name || index}><td>{item.column || item.name || item.input}</td><td>{item.status ?? item.ready ?? '—'}</td></tr>)}</tbody></table></div> : <p className="muted">Input readiness is not provided by this model card.</p>}</section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Runtime contract</p><h2>Training versions</h2></div></div><p className="version-inline">{Object.entries(card.versions || {}).map(([name, version]) => `${name} ${version}`).join(' · ') || 'Version information unavailable'}</p></section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">How to use this model</p><h2>Limits</h2></div></div><ul>{(meta?.limits || []).map((limit) => <li key={limit}>{limit}</li>)}</ul></section>
  </div>;
}

function formatCell(value) { return value == null ? '—' : typeof value === 'number' ? value.toFixed(3) : String(value); }
function formatWindow(card) {
  if (Array.isArray(card.window) && card.window.length >= 2) return `${card.window[0]} to ${card.window[1]}`;
  const window = card.data_window || card.data_range;
  if (typeof window === 'string') return window;
  if (window && typeof window === 'object') return `${window.start || window.min || '—'} to ${window.end || window.max || '—'}`;
  const start = card.data_start || card.data_min || card.training_start;
  const end = card.data_end || card.data_max || card.training_end;
  return start || end ? `${start || '—'} to ${end || '—'}` : 'Unavailable';
}
function format(value) { return value != null && Number.isFinite(Number(value)) ? Number(value).toFixed(3) : '—'; }
function formatPercent(value) { return value != null && Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(1)}%` : '—'; }
