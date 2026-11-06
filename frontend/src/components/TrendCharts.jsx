export default function TrendCharts({ history }) {
  const series = Object.entries(history?.series || {});
  return <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Recent observations</p><h2>30-day feature history</h2></div></div>
    {!history?.dates?.length ? <p className="muted">No history is available.</p> : <div className="table-scroll"><table><thead><tr><th>Date</th>{series.map(([name]) => <th key={name}>{name.replaceAll('_', ' ')}</th>)}</tr></thead>
      <tbody>{history.dates.map((day, index) => <tr key={day}><td>{day}</td>{series.map(([name, values]) => <td key={name}>{values[index] == null ? '—' : Number(values[index]).toFixed(2)}</td>)}</tr>)}</tbody>
    </table></div>}
  </section>;
}
