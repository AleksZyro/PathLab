export default function ComparePanel({ dictionary, rows }) {
  if (!rows.length) return null;

  return (
    <section className="compare-card">
      <div>
        <p className="eyebrow">{dictionary.compare.kicker}</p>
        <h2 id="comparison-title">{dictionary.compare.title}</h2>
      </div>
      <div className="compare-table-wrap" role="region" aria-labelledby="comparison-title" tabIndex={0}>
        <table className="compare-table">
          <caption>{dictionary.compare.timingNote}</caption>
          <thead>
            <tr>
              <th scope="col">{dictionary.compare.algorithm}</th>
              <th scope="col">{dictionary.compare.found}</th>
              <th scope="col">{dictionary.compare.cost}</th>
              <th scope="col">{dictionary.compare.length}</th>
              <th scope="col">{dictionary.compare.visited}</th>
              <th scope="col">{dictionary.compare.ms}</th>
              <th scope="col">{dictionary.compare.optimality}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{dictionary.algorithms[row.id].name}</th>
                <td>{row.found ? dictionary.compare.yes : dictionary.compare.no}</td>
                <td>{row.pathCost}</td>
                <td>{row.pathLength}</td>
                <td>{row.visited}</td>
                <td>{row.calculationMs}</td>
                <td>{dictionary.algorithms[row.id].optimality}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
