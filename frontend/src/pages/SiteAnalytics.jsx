import Checklist from '../components/Checklist.jsx';
import DriversChart from '../components/DriversChart.jsx';
import RiskBadge from '../components/RiskBadge.jsx';
import SharesChart from '../components/SharesChart.jsx';
import TrendCharts from '../components/TrendCharts.jsx';
import UnusualReadings from '../components/UnusualReadings.jsx';

export default function SiteAnalytics({ detail, busy, onBack, meta, backLabel = 'Back to watchlist' }) {
  if (busy && !detail) return <p className="loading">Loading site explanation…</p>;
  if (!detail) return <section className="panel"><p>No site selected.</p><button className="button-secondary" onClick={onBack}>Back to watchlist</button></section>;
  return <div className="page-stack">
    <button className="back-button" onClick={onBack}>← {backLabel}</button>
    <div className="site-risk-heading site-risk-prominent"><RiskBadge level={detail.risk_level} meta={meta} /><span>{detail.site} · {detail.topo} · {detail.as_of}</span></div>
    <div className="detail-score"><span>Risk prioritisation score</span><strong>{Number(detail.risk_score_pct).toFixed(1)}%</strong><p>{detail.percentile}% percentile in model history</p><p className="score-caption">This score is a prioritisation signal, not a guaranteed outage prediction.</p></div>
    {(detail.notes?.length > 0 || detail.missing_inputs?.length > 0) && <section className="note-box"><strong>Notes for this score</strong>{detail.notes?.length > 0 && <ul>{detail.notes.map((note) => <li key={note}>{note}</li>)}</ul>}{detail.missing_inputs?.length > 0 && <p>Missing inputs: {detail.missing_inputs.join(', ')}</p>}</section>}
    <div className="detail-caption"><p className="eyebrow">Assessment</p><p>{detail.caption}</p></div>
    <DriversChart drivers={detail.drivers} /><SharesChart shares={detail.shares} />
    <UnusualReadings readings={detail.unusual_readings} />
    <TrendCharts history={detail.history} />
    <Checklist items={meta?.checklists?.[detail.main_area] || detail.checklist} />
    <section className="panel action-panel"><div className="panel-heading"><div><p className="eyebrow">Recommended action · {detail.risk_level}</p><h2>{(meta?.levels || []).find((item) => item.level === detail.risk_level)?.action || detail.action}</h2></div></div><p className="muted">{detail.obs_days} observed days</p></section>
    {detail.validation_hit && <section className="panel compact validation-context"><p className="eyebrow">Validation context</p><p>In validation, {detail.validation_hit.level} days were followed by an outage {(detail.validation_hit.outage_rate * 100).toFixed(1)}% of the time, versus {(detail.validation_hit.base_rate_all * 100).toFixed(1)}% for all days.</p></section>}
  </div>;
}
