import Checklist from '../components/Checklist.jsx';
import DriversChart from '../components/DriversChart.jsx';
import RiskBadge from '../components/RiskBadge.jsx';
import SharesChart from '../components/SharesChart.jsx';
import TrendCharts from '../components/TrendCharts.jsx';
import UnusualReadings from '../components/UnusualReadings.jsx';

export default function SingleSite({ detail, busy, onBack }) {
  if (busy && !detail) return <p className="loading">Loading site explanation…</p>;
  if (!detail) return <section className="panel"><p>No site selected.</p><button className="button-secondary" onClick={onBack}>Back to watchlist</button></section>;
  return <div className="page-stack">
    <button className="back-button" onClick={onBack}>← Back to watchlist</button>
    <div className="page-title"><div><p className="eyebrow">{detail.topo} · {detail.as_of}</p><h1>{detail.site}</h1><p className="muted">{detail.caption}</p></div><RiskBadge level={detail.risk_level} /></div>
    <div className="detail-stats"><div className="detail-score"><span>Estimated outage chance</span><strong>{detail.risk_score_pct}%</strong><p>{detail.percentile}% validation-history percentile</p></div>
      <div className="panel compact"><p className="eyebrow">Recommended action</p><p>{detail.action}</p><small>{detail.obs_days} observed days</small></div>
      {detail.validation_hit && <div className="panel compact"><p className="eyebrow">Validation context</p><strong>{(detail.validation_hit.outage_rate * 100).toFixed(1)}% observed outage rate</strong><p>{detail.validation_hit.days} validation days · {(detail.validation_hit.base_rate_all * 100).toFixed(1)}% overall rate</p></div>}
    </div>
    {detail.notes?.length > 0 && <section className="note-box"><strong>Interpret with care</strong><ul>{detail.notes.map((note) => <li key={note}>{note}</li>)}</ul></section>}
    {detail.missing_inputs?.length > 0 && <p className="muted">Missing inputs: {detail.missing_inputs.join(', ')}</p>}
    <div className="two-column"><DriversChart drivers={detail.drivers} /><SharesChart shares={detail.shares} /></div>
    <UnusualReadings readings={detail.unusual_readings} />
    <TrendCharts history={detail.history} />
    <Checklist items={detail.checklist} />
  </div>;
}
