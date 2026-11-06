export default function UnusualReadings({ readings = [] }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div><p className="eyebrow">Anomaly check</p><h2>Unusual readings</h2></div>
      </div>
      {readings.length ? (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Reading</th><th>Current</th><th>Typical</th><th>Deviation</th><th>Area</th></tr></thead>
            <tbody>{readings.map((item) => (
              <tr key={`${item.reading}-${item.area}`}>
                <td>{item.reading}</td><td>{item.value}</td><td>{item.typical}</td><td>{item.deviation} robust z</td><td>{item.area}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="muted">No readings crossed the model's unusual-behaviour threshold.</p>}
    </section>
  );
}
