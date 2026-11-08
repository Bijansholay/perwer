import { useState } from 'react';

export default function Checklist({ items = [] }) {
  const [checked, setChecked] = useState({});
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Field checks</p><h2>Suggested checklist</h2></div></div>
    {items.length ? <ul className="checklist">{items.map((item, index) => <li key={item}><label><input type="checkbox" checked={Boolean(checked[index])} onChange={(event) => setChecked((previous) => ({ ...previous, [index]: event.target.checked }))} />{item}</label></li>)}</ul> : <p className="muted">No checklist is mapped to this main area.</p>}
  </section>;
}
