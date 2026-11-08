export default function DriversChart({ drivers = [] }) {
  const max = Math.max(0.01, ...drivers.map((driver) => Math.abs(Number(driver.effect) || 0)));
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Score explanation</p><h2>Top risk drivers</h2></div><span className="driver-legend"><span><i /> Raises risk</span><span><i className="legend-negative" /> Lowers risk</span></span></div>
    <div className="bar-list">{drivers.map((driver) => {
      const value = Number(driver.effect) || 0;
      return <div className="bar-row" key={`${driver.signal}-${driver.area}`}>
        <div className="bar-label"><span>{driver.signal}</span><strong>{value > 0 ? '+' : ''}{value.toFixed(2)}</strong></div>
        <div className="bar-track"><i title={`${driver.signal}: current value ${driver.current_value}`} className={value < 0 ? 'bar-negative' : ''} style={{ width: `${Math.max(3, Math.abs(value) / max * 100)}%` }} /></div>
        <small>{driver.area} · current value: {driver.current_value}</small>
      </div>;
    })}</div>
  </section>;
}
