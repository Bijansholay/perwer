export default function SharesChart({ shares = [] }) {
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Positive contribution</p><h2>Risk by subsystem</h2></div></div>
    {shares.length ? <div className="bar-list">{shares.map((share) => <div className="bar-row" key={share.area}>
      <div className="bar-label"><span>{share.area}</span><strong>{share.percent}%</strong></div>
      <div className="bar-track"><i style={{ width: `${Math.max(2, Number(share.percent) || 0)}%` }} /></div>
    </div>)}</div> : <p className="muted">No positive feature contributions were recorded.</p>}
  </section>;
}
