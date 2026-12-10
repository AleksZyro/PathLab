import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import ComparePanel from '../src/components/ComparePanel.jsx';
import dictionary from '../src/i18n/en.json';

it('marks each comparison column and algorithm row as a table header', () => {
  const html = renderToStaticMarkup(<ComparePanel dictionary={dictionary}
    rows={[{ id: 'bfs', found: true, pathCost: 4, pathLength: 4, visited: 6, calculationMs: 1 }]} />);
  expect(html.match(/scope="col"/g)).toHaveLength(7);
  expect(html).toContain(`<th scope="row">${dictionary.algorithms.bfs.name}</th>`);
});
