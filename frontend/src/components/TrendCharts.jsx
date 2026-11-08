const SIGNALS = [
  ['fuel_level_l', 'Fuel level (L)'],
  ['fuel_cover_days', 'Fuel cover (days)'],
  ['battery_share', 'Battery share'],
  ['gen_share', 'Generator share'],
];

export default function TrendCharts({ history }) {
  const dates = history?.dates || [];
  const charts = SIGNALS.map(([key, label]) => ({ key, label, values: history?.series?.[key] }))
    .filter(({ values }) => Array.isArray(values) && values.some((value) => value != null));
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Recent observations</p><h2>Trends</h2></div></div>
    {charts.length ? <div className="trend-grid">{charts.map(({ key, label, values }) => <TrendChart key={key} label={label} dates={dates} values={values} />)}</div> : <p className="muted">No trend history is available.</p>}
  </section>;
}

function TrendChart({ label, dates, values = [] }) {
  const points = values.map((value, index) => value == null ? null : { value: Number(value), index }).filter(Boolean);
  if (!points.length) return null;
  const min = Math.min(...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value));
  const spread = max - min || 1;
  const x = (index) => dates.length <= 1 ? 50 : 8 + (index / (dates.length - 1)) * 84;
  const y = (value) => 88 - ((value - min) / spread) * 76;
  const segments = [];
  let current = [];
  values.forEach((value, index) => {
    if (value == null) { if (current.length) segments.push(current); current = []; }
    else current.push(`${x(index)},${y(Number(value))}`);
  });
  if (current.length) segments.push(current);
  const firstDate = dates[0] || '';
  const lastDate = dates[dates.length - 1] || '';
  return <div className="trend-card"><div className="trend-title"><strong>{label}</strong><span>{min === max ? min : `${min.toFixed(1)}–${max.toFixed(1)}`}</span></div>
    <svg viewBox="0 0 100 100" role="img" aria-label={`${label} over time`} preserveAspectRatio="none">
      <line x1="8" y1="89" x2="92" y2="89" className="chart-axis" />
      {segments.map((segment, index) => <polyline key={index} points={segment.join(' ')} className="trend-line" />)}
      {points.map(({ index, value }) => <circle key={index} cx={x(index)} cy={y(value)} r="1.5"><title>{dates[index]}: {value}</title></circle>)}
    </svg><div className="trend-dates"><span>{firstDate}</span><span>{lastDate}</span></div></div>;
}
