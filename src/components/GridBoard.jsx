import { memo, useRef, useState } from 'react';
import { COLS, makeKey } from '../utils/grid.js';

const legendKeys = ['start', 'target', 'wall', 'water', 'mud', 'frontier', 'visited', 'path', 'empty'];
const brushTools = ['wall', 'water', 'mud', 'erase'];
const mergedCellTypes = new Set(['wall', 'water', 'mud', 'frontier', 'visited', 'path']);

const arrowOffsets = {
  ArrowUp: [-1, 0],
  ArrowRight: [0, 1],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1]
};

const GridCell = memo(function GridCell({ cell, mergedClasses, label, disabled, tabIndex }) {
  return (
    <button
      data-grid-cell="true"
      data-row={cell.row}
      data-col={cell.col}
      className={`cell ${cell.type} ${mergedClasses}`.trim()}
      aria-label={label}
      tabIndex={tabIndex}
      disabled={disabled}
    />
  );
});

function getMergedCellClasses(grid, cell) {
  if (!mergedCellTypes.has(cell.type)) return '';

  const sameType = (row, col) => grid[row]?.[col]?.type === cell.type;
  return [
    'merged-cell',
    sameType(cell.row - 1, cell.col) && 'merge-up',
    sameType(cell.row + 1, cell.col) && 'merge-down',
    sameType(cell.row, cell.col - 1) && 'merge-left',
    sameType(cell.row, cell.col + 1) && 'merge-right'
  ].filter(Boolean).join(' ');
}

export default function GridBoard({ dictionary, grid, isRunning, tool, terrainCost, onCellAction, onHoverCell, onLeaveGrid }) {
  const activeStroke = useRef(null);
  const [focusKey, setFocusKey] = useState(null);
  const isBrushTool = brushTools.includes(tool);

  const paintStrokeCell = (stroke, cell) => {
    const key = makeKey(cell.row, cell.col);
    if (stroke.lastKey === key) return;
    stroke.lastKey = key;
    if (onCellAction(cell.row, cell.col, { commitHistory: !stroke.changed })) {
      stroke.changed = true;
    }
  };

  const getCell = (element, boardElement) => {
    const button = element?.closest?.('[data-grid-cell="true"]');
    if (!button || !boardElement.contains(button)) return null;
    return grid[Number(button.dataset.row)]?.[Number(button.dataset.col)] ?? null;
  };

  const handlePointerDown = (event) => {
    const cell = getCell(event.target, event.currentTarget);
    if (!cell) return;
    if (activeStroke.current || isRunning || !event.isPrimary || event.button !== 0) return;
    event.target.closest('[data-grid-cell="true"]')?.focus();
    event.preventDefault();

    if (!isBrushTool) {
      onCellAction(cell.row, cell.col, { commitHistory: true });
      return;
    }
    const stroke = { pointerId: event.pointerId, lastKey: null, changed: false };
    activeStroke.current = stroke;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    paintStrokeCell(stroke, cell);
  };

  const handlePointerMove = (event) => {
    const stroke = activeStroke.current;
    if (stroke && event.pointerId !== stroke.pointerId) return;
    const target = stroke ? document.elementFromPoint(event.clientX, event.clientY) : event.target;
    const cell = getCell(target, event.currentTarget);
    if (!cell) return;
    onHoverCell(cell);
    if (stroke && isBrushTool && !isRunning) paintStrokeCell(stroke, cell);
  };

  const stopPainting = (event) => {
    if (activeStroke.current?.pointerId === event.pointerId) activeStroke.current = null;
  };

  const handleCellKeyDown = (event) => {
    const cell = getCell(event.target, event.currentTarget);
    if (!cell || isRunning) return;
    const movement = arrowOffsets[event.key];

    if (movement) {
      event.preventDefault();
      const row = Math.max(0, Math.min(grid.length - 1, cell.row + movement[0]));
      const col = Math.max(0, Math.min(grid[0].length - 1, cell.col + movement[1]));
      event.currentTarget.querySelector(`[data-row="${row}"][data-col="${col}"]`)?.focus();
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const towardsEnd = event.key === 'End';
      const entireGrid = event.ctrlKey || event.metaKey;
      const row = entireGrid ? (towardsEnd ? grid.length - 1 : 0) : cell.row;
      const col = towardsEnd ? grid[row].length - 1 : 0;
      event.currentTarget.querySelector(`[data-row="${row}"][data-col="${col}"]`)?.focus();
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCellAction(cell.row, cell.col, { commitHistory: true });
    }
  };

  const getCellLabel = (cell) => dictionary.grid.cellLabel
    .replace('{{type}}', dictionary.legend[cell.type] ?? cell.type)
    .replace('{{row}}', String(cell.row + 1))
    .replace('{{column}}', String(cell.col + 1));

  return (
    <section className="board-card" aria-labelledby="grid-title" onPointerLeave={onLeaveGrid} onPointerUp={stopPainting} onPointerCancel={stopPainting}>
      <div className="board-header">
        <h2 id="grid-title" className="sr-only">{dictionary.grid.title}</h2>
        <div className="legend">
          {legendKeys.map((key) => (
            <span key={key}><i className={`legend-dot ${key}`} /> {dictionary.legend[key]}</span>
          ))}
        </div>
        <div className="board-cost-pill">{dictionary.cost.shortLabel}: <strong>{terrainCost}</strong></div>
      </div>

      <p id="grid-instructions" className="sr-only">{dictionary.grid.instructions}</p>
      <div className="grid-viewport">
        <div
          className="grid"
          role="group"
          aria-label={dictionary.grid.title}
          aria-describedby="grid-instructions"
          style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
          onFocus={(event) => {
            const cell = getCell(event.target, event.currentTarget);
            if (cell) {
              setFocusKey(makeKey(cell.row, cell.col));
              onHoverCell(cell);
            }
          }}
          onKeyDown={handleCellKeyDown}
          onClick={(event) => {
            if (isRunning || event.detail !== 0) return;
            const cell = getCell(event.target, event.currentTarget);
            if (cell) onCellAction(cell.row, cell.col, { commitHistory: true });
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onLostPointerCapture={stopPainting}
        >
          {grid.map((gridRow) => gridRow.map((cell) => (
            <GridCell
              key={makeKey(cell.row, cell.col)}
              cell={cell}
              mergedClasses={getMergedCellClasses(grid, cell)}
              label={getCellLabel(cell)}
              disabled={isRunning}
              tabIndex={(focusKey === null ? cell.type === 'start' : focusKey === makeKey(cell.row, cell.col)) ? 0 : -1}
            />
          )))}
        </div>
      </div>
    </section>
  );
}
