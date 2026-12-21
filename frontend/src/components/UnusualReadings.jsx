export default function UnusualReadings({ readings = [] }) {
  if (!readings.length) return null;
  return (
    <section className="panel">
      {readings.length ? (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Reading</th><th>Now</th><th>Normal</th><th>How unusual</th><th>Area</th></tr></thead>
            <tbody>{readings.map((item) => (
              <tr key={`${item.reading}-${item.area}`}>
                <td>{item.reading}</td><td>{item.value}</td><td>{item.typical}</td><td>{item.deviation}</td><td>{item.area}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
