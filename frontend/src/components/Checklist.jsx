export default function Checklist({ items = [] }) {
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Field checks</p><h2>Suggested checklist</h2></div></div>
    {items.length ? <ul className="checklist">{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">No checklist is mapped to this main area.</p>}
  </section>;
}
