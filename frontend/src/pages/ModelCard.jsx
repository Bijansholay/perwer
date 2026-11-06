export default function ModelCard({ card }) {
  if (!card) return <p className="loading">Loading model card…</p>;
  const metrics = card.metrics || {};
  return <div className="page-stack">
    <div className="page-title"><div><p className="eyebrow">Model transparency</p><h1>Model card</h1><p className="muted">Training, validation and readiness information from the serving artifact.</p></div></div>
    {card.demo && <div className="demo-banner inline">This model was trained on invented data.</div>}
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Selected model</p><h2>{card.selected_model}</h2></div><span className="horizon-pill">{card.trained_at || 'Training date unavailable'}</span></div>
      <p>{card.selection_reason}</p><p>{card.outage_definition}</p><p className="muted">{card.sites} sites · {card.site_days} site-days · {card.n_features} features</p>
    </section>
    <div className="stats-grid"><div className="stat-card"><span>PR-AUC</span><strong>{format(metrics.pr_auc_model)}</strong></div><div className="stat-card"><span>ROC-AUC</span><strong>{format(metrics.roc_auc_model)}</strong></div>
      <div className="stat-card"><span>Base outage rate</span><strong>{formatPercent(card.base_rate_all)}</strong></div><div className="stat-card"><span>Validated</span><strong>{card.validated ? 'Yes' : 'No'}</strong></div></div>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Global explanation</p><h2>Feature importance</h2></div></div>
      <div className="bar-list">{(card.importance || []).slice(0, 15).map((item) => <div className="bar-row" key={item.signal}><div className="bar-label"><span>{item.signal}</span><strong>{Number(item.effect).toFixed(3)}</strong></div><div className="bar-track"><i style={{ width: `${Math.max(2, Math.min(100, item.effect * 100))}%` }} /></div></div>)}</div>
    </section>
    <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Runtime contract</p><h2>Training versions</h2></div></div><dl className="version-list">{Object.entries(card.versions || {}).map(([name, version]) => <div key={name}><dt>{name}</dt><dd>{version}</dd></div>)}</dl></section>
  </div>;
}

function format(value) { return value != null && Number.isFinite(Number(value)) ? Number(value).toFixed(3) : '—'; }
function formatPercent(value) { return value != null && Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(1)}%` : '—'; }
