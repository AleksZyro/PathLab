// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GridBoard from '../src/components/GridBoard.jsx';
import dictionary from '../src/i18n/en.json';
import { createGrid } from '../src/utils/grid.js';

let root;
let host;
let onCellAction;
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  onCellAction = vi.fn();
  await act(() => root.render(createElement(GridBoard, {
    dictionary, grid: createGrid(), isRunning: false, tool: 'wall', terrainCost: 0,
    onCellAction, onHoverCell: vi.fn(), onLeaveGrid: vi.fn()
  })));
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function cell(row, col) {
  return host.querySelector(`[data-row="${row}"][data-col="${col}"]`);
}

function press(node, key, modifiers = {}) {
  return act(() => {
    node.dispatchEvent(new KeyboardEvent('keydown', {
      key, bubbles: true, cancelable: true, ...modifiers
    }));
  });
}

it('returns by Tab to the last cell reached with the arrow keys', async () => {
  const start = host.querySelector('.cell.start');
  await act(() => start.focus());
  await press(start, 'ArrowRight');
  const next = cell(Number(start.dataset.row), Number(start.dataset.col) + 1);
  expect(document.activeElement).toBe(next);
  expect(next.tabIndex).toBe(0);
  expect(start.tabIndex).toBe(-1);
  expect(host.querySelectorAll('.cell[tabindex="0"]')).toHaveLength(1);
});

it('labels the grid group and its keyboard instructions', () => {
  const grid = host.querySelector('.grid');
  expect(grid.getAttribute('role')).toBe('group');
  expect(grid.getAttribute('aria-label')).toBe(dictionary.grid.title);
  expect(grid.getAttribute('aria-describedby')).toBe('grid-instructions');
  expect(host.querySelector('#grid-instructions').textContent).toBe(dictionary.grid.instructions);
});

it('labels cells with their terrain and one-based coordinates', () => {
  expect(cell(2, 3).getAttribute('aria-label')).toBe('Empty, row 3, column 4');
  expect(cell(8, 7).getAttribute('aria-label')).toBe('Start, row 9, column 8');
});

it('focuses a pointer-selected cell before keyboard navigation', async () => {
  const selected = cell(3, 4);
  const pointerDown = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
  Object.defineProperties(pointerDown, {
    isPrimary: { value: true },
    pointerId: { value: 1 }
  });

  await act(() => selected.dispatchEvent(pointerDown));
  expect(document.activeElement).toBe(selected);
  await press(selected, 'ArrowRight');
  expect(document.activeElement).toBe(cell(3, 5));
});

it('supports row and board boundaries with Home and End', async () => {
  const start = host.querySelector('.cell.start');
  const row = Number(start.dataset.row);
  const last = createGrid().at(-1);
  const lastRow = createGrid().length - 1;
  await act(() => start.focus());
  await press(start, 'End');
  expect(document.activeElement).toBe(cell(row, last.length - 1));
  await press(document.activeElement, 'Home');
  expect(document.activeElement).toBe(cell(row, 0));
  await press(document.activeElement, 'End', { ctrlKey: true });
  expect(document.activeElement).toBe(cell(lastRow, last.length - 1));
  await press(document.activeElement, 'Home', { ctrlKey: true });
  expect(document.activeElement).toBe(cell(0, 0));
});

it('keeps arrow navigation inside the grid at all four edges', async () => {
  const topLeft = cell(0, 0);
  const bottomRight = cell(16, 30);
  await act(() => topLeft.focus());
  for (const key of ['ArrowUp', 'ArrowLeft']) {
    await press(topLeft, key);
    expect(document.activeElement).toBe(topLeft);
  }

  await act(() => bottomRight.focus());
  for (const key of ['ArrowDown', 'ArrowRight']) {
    await press(bottomRight, key);
    expect(document.activeElement).toBe(bottomRight);
  }
});

it('runs one cell action for a synthesized activation and no action for the pointer click', async () => {
  const target = cell(0, 0);
  await act(() => target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })));
  expect(onCellAction).not.toHaveBeenCalled();

  await act(() => target.click());
  expect(onCellAction).toHaveBeenCalledExactlyOnceWith(0, 0, { commitHistory: true });

  onCellAction.mockClear();
  await press(target, 'Enter');
  expect(onCellAction).toHaveBeenCalledExactlyOnceWith(0, 0, { commitHistory: true });
});
