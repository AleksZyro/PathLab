import { describe, expect, it } from 'vitest';
import { runAStar, runBfs, runDfs, runDijkstra } from '../src/algorithms/pathfinding.js';
import { createGrid, setCellType } from '../src/utils/grid.js';

const start = { row: 2, col: 1 };
const target = { row: 2, col: 5 };

function applyCells(grid, cells, type) {
  return cells.reduce((nextGrid, node) => setCellType(nextGrid, node, type), grid);
}

describe('pathfinding behavior', () => {
  it('keeps BFS shortest by steps while weighted search chooses cheaper terrain', () => {
    let grid = createGrid(start, target);
    grid = applyCells(grid, [
      { row: 2, col: 2 },
      { row: 2, col: 3 },
      { row: 2, col: 4 }
    ], 'water');

    const breadthFirst = runBfs(grid, start, target);
    const dijkstra = runDijkstra(grid, start, target);
    expect(breadthFirst.pathLength).toBe(4);
    expect(breadthFirst.pathCost).toBe(16);
    expect(dijkstra.pathLength).toBeGreaterThan(breadthFirst.pathLength);
    expect(dijkstra.pathCost).toBeLessThan(breadthFirst.pathCost);
  });

  it('returns legal paths for DFS without promising a shortest route', () => {
    const grid = createGrid(start, target);
    const result = runDfs(grid, start, target);
    const route = [start, ...result.path, target];
    expect(result.found).toBe(true);
    expect(route.length).toBe(result.pathLength + 1);
    for (let index = 1; index < route.length; index += 1) {
      expect(Math.abs(route[index].row - route[index - 1].row)
        + Math.abs(route[index].col - route[index - 1].col)).toBe(1);
      expect(grid[route[index].row][route[index].col].type).not.toBe('wall');
    }
  });

  it.each([runBfs, runDfs])('reports an isolated target and coincident endpoints consistently (%#)', (run) => {
    const isolatedGrid = createGrid(start, target);
    for (const row of isolatedGrid) {
      for (const cell of row) {
        if (cell.type !== 'start' && cell.type !== 'target') cell.type = 'wall';
      }
    }
    const unreachable = run(isolatedGrid, start, target);
    expect(unreachable).toMatchObject({ found: false, path: [], pathLength: 0, pathCost: 0 });

    expect(run(createGrid(start, start), start, start)).toMatchObject({
      found: true,
      path: [],
      pathLength: 0,
      pathCost: 0
    });
  });

  it('finds a reproducible weighted route without using blocked cells', () => {
    let grid = createGrid(start, target);
    grid = applyCells(grid, [{ row: 2, col: 3 }, { row: 1, col: 3 }], 'wall');
    grid = applyCells(grid, [{ row: 2, col: 2 }, { row: 3, col: 3 }], 'water');
    grid = applyCells(grid, [{ row: 3, col: 2 }], 'mud');

    const dijkstra = runDijkstra(grid, start, target);
    const astar = runAStar(grid, start, target);

    expect(dijkstra.found).toBe(true);
    expect(astar.found).toBe(true);
    expect(astar.pathCost).toBe(dijkstra.pathCost);
    expect(dijkstra.path).not.toContainEqual({ row: 2, col: 3 });
    expect(dijkstra.path).not.toContainEqual({ row: 1, col: 3 });
    expect(runDijkstra(grid, start, target).path).toEqual(dijkstra.path);
  });
});
